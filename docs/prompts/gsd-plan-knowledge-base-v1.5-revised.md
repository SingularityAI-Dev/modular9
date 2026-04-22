/gsd:plan-phase

# MILESTONE: v1.5 — Knowledge Base (Complete the Half-Built Feature)

## Reality Check — What's Already Shipped

Audit of the uploaded codebase revealed the KB system is **partially built**, not greenfield:

| Layer | Status | Evidence |
|---|---|---|
| Schema: `knowledge_bases` table | ✅ SHIPPED | `src/lib/db/schema.ts` — id, userId, workflowId, name, description, chunkCount |
| Schema: `knowledge_chunks` table | ✅ SHIPPED | `vector(1536)` column, `knowledge_chunks_kb_id_idx` index |
| pgvector enabled on Neon | ✅ PRESUMED SHIPPED | Custom `vector(1536)` type imported and used |
| Worker execution branch | ✅ SHIPPED | `execution.worker.ts` handles `pluginId === "knowledge-base"` before specialist fallthrough |
| Retriever function | ✅ SHIPPED | `@/lib/knowledge-base/retriever` — `retrieveKnowledgeContext(userId, query, kbConfig)` + `KBRetrievalConfig` type |
| Plugin ID registered | ✅ SHIPPED | `'knowledge-base'` in `CONNECTOR_IDS` in `packs.ts` |
| Output shape | ✅ SHIPPED | Retrieval emits `{ contextBlock: string }`, becomes downstream node input |
| Canvas node component | ❓ UNKNOWN | Not visible in uploaded files |
| Ingestion pipeline | ❌ MISSING | No `kb-ingest` job branch, no chunker, no embedder |
| API routes | ❌ MISSING | No `/api/knowledge-bases/...` visible |
| Settings UI | ❌ MISSING | No `/settings/knowledge-bases` page visible |
| Templates using KB | ❌ MISSING | Not in `templates/index.ts` |

## Architectural Commitment (locked by existing code)

KB is a **first-class node in the DAG**, not a modifier stack overlay:
- Has its own `pluginId: 'knowledge-base'` with per-node `kbConfig: KBRetrievalConfig`
- Reads `nodeInput` (upstream output) as the retrieval query
- Emits retrieved chunks as `contextBlock` string, becomes input to next node
- Skips LLM entirely — pure vector retrieval, zero token cost

This is simpler than the modifier-block approach. Keep it. Do NOT refactor to modifier-stack in v1.5 — revisit as a v1.7+ enhancement if users want per-specialist context overlays.

## Non-Negotiables (inherited from shipped code)

1. **Embedding dimension = 1536.** Schema column is hardcoded to `vector(1536)`. Only 1536-dim embedding models work. Rules out NVIDIA NV-EmbedQA (1024).
2. **Default embedding provider = OpenAI `text-embedding-3-small`.** Cheapest 1536-dim option in the BYOK stack. `text-embedding-3-large` (3072) explicitly not supported without schema migration.
3. **BYOK via existing `encryptedCredentials` table.** `provider: 'openai'` key already used for chat; reuse for embeddings. No new credential surface.
4. **No new job queue.** Reuse `workflow-executions` BullMQ queue with a job type discriminator, or add a parallel `kb-ingest` queue on the same Redis.

## Four Open Questions (answer before Phase 1)

| # | Question | Recommendation |
|---|---|---|
| 1 | Separate `kb-ingest` queue, or discriminator on existing queue? | **Separate queue.** Cleaner concurrency control and observability. Same Redis, same worker process, new Worker instance. |
| 2 | Where do uploaded file bytes live during ingestion? | **Nowhere.** Stream → extract text in memory → chunk → embed → persist chunks. Discard bytes. No S3/R2 needed. |
| 3 | Schema future-proofing for multi-dim embeddings? | **Defer.** Accept 1536 lock-in for v1.5. Flag migration path (add `dim` column + per-KB lock) as v1.7 candidate. |
| 4 | Chunking strategy? | **Char-based: 2000 chars + 250 overlap.** Token-aware via tiktoken deferred to v1.6 when retrieval quality needs it. |

## Phases

### Phase 1: Embedding + Ingestion Engine

**Goal:** Pure functions that take text, chunk it, embed it, persist it. No HTTP. No UI.

- [ ] `src/lib/knowledge-base/embed.ts`
  - Single function `embed(texts: string[], userId: string): Promise<number[][]>`
  - Provider fixed to OpenAI `text-embedding-3-small` for v1.5 (document why — 1536 lock)
  - Reuses `encryptedCredentials` for userId → OpenAI key (same decrypt path as chat)
  - Batches: 100 texts per API call, retries on 429 with exp backoff
  - Throws `MissingCredentialError` if no OpenAI key (matches existing error pattern)
- [ ] `src/lib/knowledge-base/chunk.ts`
  - `chunkText(text: string, size = 2000, overlap = 250): string[]`
  - Hard char boundaries. Paragraph-aware splitting where cheap (split on `\n\n` first, then chunk).
  - Unit tests: empty string, short text, long text, unicode
- [ ] `src/lib/knowledge-base/extract/`
  - `pdf.ts` — `pdf-parse`
  - `docx.ts` — `mammoth`
  - `markdown.ts` — passthrough
  - `text.ts` — passthrough
  - Each exports `extractText(buffer: Buffer): Promise<string>`; consistent signature
- [ ] `src/lib/knowledge-base/ingest.ts`
  - `ingestDocument({ kbId, userId, sourceRef, buffer, mimeType }): Promise<{ chunkCount }>`
  - Route to correct extractor by mimeType, chunk, embed, INSERT into `knowledge_chunks`, update `knowledge_bases.chunkCount`
  - Transactional: all-or-nothing per doc
- [ ] Update `knowledge_bases` schema: add `documentCount int default 0`, `lastIngestedAt timestamp`
- [ ] Migration `drizzle/migrations/0005_kb_ingest_columns.sql`
- [ ] Unit tests for embed (mocked OpenAI), chunk (pure), extract (fixture files in `tests/fixtures/`)

**Acceptance:** `pnpm test src/lib/knowledge-base` passes. Manual: instantiate in a script, ingest a markdown string, query DB, confirm chunks exist with embeddings.

**Risk:** `pdf-parse` dep is heavy (~5MB). If bundle becomes an issue on Vercel, restrict to worker-only import. Confirm this works with Next.js build.

### Phase 2: Document Ingestion Queue + Worker Handler

**Goal:** Upload a doc via API → job queues → worker ingests asynchronously. No UI yet.

- [ ] New BullMQ queue `kb-ingest` in `src/lib/execution/queue.ts` — parallel to `workflow-executions`
- [ ] `src/lib/knowledge-base/queue.ts` — producer: `enqueueIngest({ kbId, userId, sourceRef, buffer, mimeType })`
- [ ] Extend `src/workers/execution.worker.ts` — add second `Worker` instance bound to `kb-ingest` queue sharing the same Redis connection and HTTP health server
- [ ] Worker handler: calls `ingestDocument`, publishes SSE progress on `kb:<kbId>:progress` channel (reuses Redis pub/sub pattern)
- [ ] Add `kb_documents` table — tracks per-doc status (queued | processing | indexed | failed), chunk count, error message, source type (upload | url)
  - Migration `drizzle/migrations/0006_kb_documents.sql`
  - CASCADE on `knowledge_bases` delete
- [ ] Worker writes row status transitions: queued → processing → indexed | failed
- [ ] Retry on transient failure: max 3 attempts, then mark `failed` with error
- [ ] Dead letter: failed ingests stay in DB with error for UI surfacing — no actual BullMQ DLQ needed

**Acceptance:** UAT via script: enqueue a PDF ingest job, poll `kb_documents.status` until `indexed`, verify `knowledge_bases.chunkCount` matches actual chunk count.

**Risk:** Render free tier worker process memory. `pdf-parse` of a 100-page PDF can spike RAM. Cap upload size at 10MB, document limit.

### Phase 3: REST API (authenticated)

**Goal:** Full CRUD and ingestion via HTTP. API-only — UI comes next.

All routes use `getSessionUserId()` from existing `auth.ts` (NOT a new helper). Reject unauthenticated with 401. Apply `assertNonSentinelUserId()` before any write (OPS-03 guarantee).

- [ ] `GET  /api/knowledge-bases` — list user's KBs with document counts
- [ ] `POST /api/knowledge-bases` — create KB `{ name, description? }`, returns created row
- [ ] `GET  /api/knowledge-bases/[id]` — KB detail + document list
- [ ] `PATCH /api/knowledge-bases/[id]` — rename / update description
- [ ] `DELETE /api/knowledge-bases/[id]` — cascade deletes chunks and documents; confirm-via-query-param or request body to prevent accidental deletes
- [ ] `POST /api/knowledge-bases/[id]/documents` — multipart file upload (max 10MB, mimeType whitelist); enqueues `kb-ingest` job; returns `documentId` and `status: queued`
- [ ] `POST /api/knowledge-bases/[id]/documents/url` — URL ingestion via existing Firecrawl connector; reuses `firecrawl` connector's action pattern
- [ ] `DELETE /api/knowledge-bases/[id]/documents/[docId]` — cascade delete chunks
- [ ] `POST /api/knowledge-bases/[id]/documents/[docId]/reindex` — re-extract + re-embed from original source if URL, or require re-upload if file
- [ ] `GET  /api/knowledge-bases/[id]/documents/[docId]/status` — poll status (fallback to SSE for progress)
- [ ] `GET  /api/knowledge-bases/[id]/events` — SSE stream proxying `kb:<kbId>:progress` from Redis
- [ ] Also expose in **Modular9 MCP** (`packages/modular9-mcp/`): add 2 tools — `list_knowledge_bases`, `get_knowledge_base` — read-only for now, ingestion via UI only in v1.5
- [ ] Add corresponding `/modular9:knowledge-bases` slash command

**Acceptance:** curl through full lifecycle — create KB → upload PDF → poll until indexed → verify chunks exist → retrieve via test call → delete KB → confirm chunks gone.

**Risk:** Vercel request body size limit is 4.5MB by default on Hobby. 10MB cap requires streaming upload via Edge or bumping to Pro. **Decision: cap at 4MB for v1.5**, document the limit, defer larger files to v1.6 streaming upload work.

### Phase 4: Canvas Integration + UI

**Goal:** Users can drag a KB node into a workflow, pick which KB to query, configure topK, and run it.

- [ ] Canvas node component for `knowledge-base` plugin (new file under `src/components/canvas/nodes/` or similar — audit existing structure)
- [ ] Node config panel: KB selector (dropdown sourced from `/api/knowledge-bases`), `topK` number input (default 5), `similarityThreshold` (default 0.7), optional query override field
- [ ] Persist `kbConfig: KBRetrievalConfig` on node data — matches what the worker already reads
- [ ] Settings route: `src/app/settings/knowledge-bases/page.tsx` — list view, create modal, delete button per row
- [ ] Settings route: `src/app/settings/knowledge-bases/[id]/page.tsx` — document list, upload area (drag & drop + file picker), URL input, chunk viewer drawer (read-only, shows top-N chunks with metadata)
- [ ] Status badges via SSE: queued | processing | indexed | failed
- [ ] Empty states everywhere: no KBs, no docs, no chunks, no retrieval results
- [ ] Composer example prompt added to `composer/constants.ts`: "Build me a Q&A workflow that answers from my uploaded PDF"
- [ ] Icon + pack color: `knowledge-base` keeps its existing connector registration; UI treatment matches other connectors (neutral grey badge)

**Acceptance:** End-to-end UAT walkthrough in fresh account. Create KB → upload a markdown file → wait for indexed → drag KB node onto canvas → connect to a Specialist → run workflow → specialist output references content from the uploaded file.

**Risk:** Upload UX during ingestion latency. 1MB markdown ingests in seconds; 4MB PDF can take 30-60s. Must show visible progress via SSE or users assume it's broken.

### Phase 5: Template + Hardening + Launch

**Goal:** One killer template that sells the feature. Documentation. Safety rails. Rollout.

- [ ] New template **"Knowledge Q&A Assistant"**: chat trigger → KB node → Specialist (engineering or marketing, user's pick at load) → output. Demo workflow that answers questions from a single uploaded doc.
- [ ] Add to `src/lib/templates/index.ts` — template count goes from 9 to 10
- [ ] **Second template "Research with Memory"**: chat trigger → firecrawl (URL in) → KB node persists context → specialist synthesises. Shows ingestion + retrieval in one workflow.
- [ ] README: new section "Knowledge Base" with 60s GIF
- [ ] `docs/knowledge-base.md` — full setup guide including OpenAI key requirement for embeddings
- [ ] Rate limits: 20 doc uploads/hour/user, 100 ingests/day/user — protects Neon egress and OpenAI embedding spend
- [ ] Observability: log every retrieve call with `kbId, topK, chunksReturned, durationMs` — helps tune threshold defaults
- [ ] Regression run: load all existing templates, verify no behaviour change (KB branch only fires for `knowledge-base` pluginId)
- [ ] Feature flag `ENABLE_KNOWLEDGE_BASE` gated rollout: enable for own account 48h → enable globally

**Acceptance:** Fresh user can load the Knowledge Q&A template, upload a doc, run, and get a sensible grounded answer without reading any docs.

## Out of Scope (v1.5)

- Multi-dim embedding support (NVIDIA, Anthropic Voyage, Cohere)
- Hybrid search (BM25 + vector)
- Re-ranking (NV-RerankQA, Cohere Rerank)
- Image/audio/video embeddings
- KB sharing between users
- KB versioning
- OCR for scanned PDFs
- Streaming upload > 4MB
- KB as modifier-stack block on specialists (current node approach works — revisit only if users request it)
- Citation highlighting in specialist outputs
- Semantic chunking

All tracked as `v1.6-candidates.md` entries post-milestone.

## Success Metrics

1. **Ingestion:** 10-page PDF indexed in <30s p50, <2min p95
2. **Retrieval:** <200ms p50 for top-5 against a 500-chunk KB
3. **Quality:** 8/10 hand-crafted test queries return relevant chunks in top-3
4. **Zero regression:** all existing templates pass unchanged
5. **BYOK integrity:** OpenAI key used for embeddings matches key used for chat LLM calls (same `encryptedCredentials` row)

## Infrastructure Impact

- **Neon:** +2 tables (`kb_documents`, schema additions to `knowledge_bases`). 1 extra index on `kb_documents(kbId, status)`. Free tier headroom fine.
- **Upstash Redis:** +1 queue (`kb-ingest`). Free tier 10K commands/day — ingestion uses ~10 commands per doc, plenty of headroom.
- **Render worker:** +1 Worker instance on same process. +50-100MB RAM during ingestion due to `pdf-parse` and `mammoth`. Monitor.
- **Vercel:** +1 API tree, +1 settings tree. Negligible bundle impact.
- **OpenAI cost:** `text-embedding-3-small` = $0.02 per 1M tokens. A 10-page PDF (~4K tokens) = $0.00008 to embed. Effectively free.

## Dependencies to Add

```
pdf-parse      // PDF extraction
mammoth        // DOCX extraction
```

No new vector client lib — Drizzle raw SQL handles `vector(1536)` via the existing `customType` pattern already in schema.

## Rollout

1. Feature flag default `false`, flip to `true` for own account first
2. 48h dogfood — ingest all Modular9 docs, test Q&A workflow
3. Open-source commit + GitHub release
4. Flip flag globally
5. Post announcement: Twitter + HN with positioning "Modular9 is now the workflow command center with memory"

## Post-Milestone

- Tag `v1.5.0`
- Archive `.planning/milestones/v1.5-knowledge-base/`
- Update CHANGELOG
- Open v1.6 scoping doc — top candidates: streaming upload >4MB, re-ranking, citation surfacing

## Pre-flight checks before running this plan

1. Confirm `/lib/knowledge-base/retriever.ts` actually exists in the codebase — referenced by the worker, but not present in uploaded knowledge. If missing, Phase 1 must also rebuild it.
2. Confirm pgvector extension is enabled on the Neon prod DB (`SELECT * FROM pg_extension WHERE extname = 'vector';`). If not, Phase 1 adds the `CREATE EXTENSION` step.
3. Check for existing migration files to avoid numbering collision — Phase 2 assumes next available is `0005`.
4. Audit `src/app/settings/` to confirm the scaffold matches what I'm proposing.
5. Confirm the canvas has or does not have a component for connector-style nodes that can be reused for the `knowledge-base` node rendering — avoid duplicating work.

Run these as a quick audit before Phase 1 kicks off.
