# Requirements: Modular9 v1.5 Knowledge Base

**Defined:** 2026-04-19
**Milestone:** v1.5 Knowledge Base
**Core Value:** Users can build sophisticated multi-agent AI workflows by wiring together specialist nodes on a visual canvas — each node is a complete AI agent with domain skills, commands, and tool connections — without touching code.

## v1.5 Requirements

Requirements for the Knowledge Base milestone. Each maps to roadmap phases.

### Ingest Engine (KB-INGEST)

- [ ] **KB-INGEST-01**: Migration `0007_kb_dim_1024.sql` alters `knowledge_chunks.embedding` from `vector(1536)` to `vector(1024)` and wipes all existing rows (acceptable — no real ingests yet)
- [ ] **KB-INGEST-02**: Migration adds `documentCount int default 0` and `lastIngestedAt timestamp` columns to `knowledge_bases`
- [ ] **KB-INGEST-03**: `embed(texts[], userId) → number[][]` produces 1024-dim vectors via NVIDIA NIM `nv-embedqa-e5-v5`, batched (50 per call), with exponential backoff retry on 429; throws `MissingCredentialError` if no NVIDIA key
- [ ] **KB-INGEST-04**: Existing chunker (`chunkText()` @ 2048 chars, 200 overlap, paragraph-aware) remains the single source of truth — no rewrite
- [ ] **KB-INGEST-05**: Text extractors exist with `extractText(buffer: Buffer) → Promise<string>` signature for PDF (`pdf-parse`), DOCX (`mammoth`), markdown (passthrough), text (passthrough)
- [ ] **KB-INGEST-06**: `ingestDocument({kbId, userId, sourceRef, buffer, mimeType})` routes to the correct extractor by mime type, chunks, embeds, persists chunks, and updates `chunkCount` + `documentCount` + `lastIngestedAt` — transactional (all-or-nothing per doc)
- [ ] **KB-INGEST-07**: Unit tests cover embed (mocked NIM), chunk (pure), and each extractor against a fixture file in `tests/fixtures/`

### Queue + Worker (KB-QUEUE)

- [ ] **KB-QUEUE-01**: New BullMQ queue `kb-ingest` sits alongside `workflow-executions` on the same Redis; new `Worker` instance sharing the worker process and HTTP health server
- [ ] **KB-QUEUE-02**: Producer `enqueueIngest({kbId, userId, sourceRef, buffer, mimeType}) → jobId` queues a single-document ingest job
- [ ] **KB-QUEUE-03**: Migration `0008_kb_documents.sql` creates `kb_documents` table tracking `id`, `kbId` (FK cascade), `userId`, `sourceRef`, `sourceType` (upload|url), `status` (queued|processing|indexed|failed), `chunkCount`, `errorMessage`, `createdAt`, `indexedAt`
- [ ] **KB-QUEUE-04**: Worker handler transitions document status (queued → processing → indexed | failed) and publishes progress events on `kb:<kbId>:progress` Redis pub/sub channel
- [ ] **KB-QUEUE-05**: Worker retries transient failures up to 3 times with exponential backoff; persistent failures mark `kb_documents.status = failed` with the error message (no BullMQ DLQ)

### REST API (KB-API)

- [ ] **KB-API-01**: User can list their own knowledge bases via `GET /api/knowledge-bases` (returns KBs with `documentCount` and `chunkCount`)
- [ ] **KB-API-02**: User can create a knowledge base via `POST /api/knowledge-bases` with `{name, description?}`
- [ ] **KB-API-03**: User can fetch a knowledge base's detail and document list via `GET /api/knowledge-bases/[id]`
- [ ] **KB-API-04**: User can rename or update description via `PATCH /api/knowledge-bases/[id]`
- [ ] **KB-API-05**: User can delete a knowledge base via `DELETE /api/knowledge-bases/[id]` with an explicit confirm parameter; cascade deletes all chunks and documents
- [ ] **KB-API-06**: User can upload a file (multipart, max 4MB, mime-type whitelist: pdf/docx/md/txt) via `POST /api/knowledge-bases/[id]/documents` — enqueues `kb-ingest` job, returns `{documentId, status: "queued"}`
- [ ] **KB-API-07**: User can ingest a URL via `POST /api/knowledge-bases/[id]/documents/url` using the existing Firecrawl connector pattern
- [ ] **KB-API-08**: User can delete a document via `DELETE /api/knowledge-bases/[id]/documents/[docId]` — cascade deletes its chunks
- [ ] **KB-API-09**: User can reindex a document via `POST /api/knowledge-bases/[id]/documents/[docId]/reindex` (URL sources re-fetch + re-embed; file sources require re-upload)
- [ ] **KB-API-10**: User can poll document status via `GET /api/knowledge-bases/[id]/documents/[docId]/status`
- [ ] **KB-API-11**: User can subscribe to ingest progress via `GET /api/knowledge-bases/[id]/events` (SSE proxying `kb:<kbId>:progress` from Redis)
- [ ] **KB-API-12**: All knowledge-base API routes use `resolveSessionUserId()` (OPS-03 pattern); unauthenticated requests return 401; sentinel userId is rejected before any write
- [ ] **KB-API-13**: Modular9 MCP server exposes read-only tools `list_knowledge_bases` and `get_knowledge_base`
- [ ] **KB-API-14**: New `/modular9:knowledge-bases` Claude Code slash command lists the caller's knowledge bases

### Canvas + Settings UI (KB-UI)

- [ ] **KB-UI-01**: Canvas renders a dedicated KB node component for `pluginId: 'knowledge-base'` with the existing connector-style visual treatment (neutral grey badge)
- [ ] **KB-UI-02**: KB node config panel exposes KB selector (dropdown sourced from `/api/knowledge-bases`), `topK` (default 5), `similarityThreshold` (default 0.7), and an optional query-override field
- [ ] **KB-UI-03**: Node data persists `kbConfig: KBRetrievalConfig` matching the shape the worker reads; the worker accepts a new optional `queryOverride` field (additive, backwards-compatible — undefined behaves identically to pre-Phase-28)
- [ ] **KB-UI-04**: `/settings/knowledge-bases` page lists user's KBs with a create-modal and per-row delete button
- [ ] **KB-UI-05**: `/settings/knowledge-bases/[id]` page shows the document list, an upload area (drag-drop + file picker), a URL input, and a read-only chunk viewer drawer (top-N chunks with metadata)
- [ ] **KB-UI-06**: Status badges (queued | processing | indexed | failed) update live via SSE
- [ ] **KB-UI-07**: Empty states render for: no KBs, no documents, no chunks, no retrieval results
- [ ] **KB-UI-08**: Composer gains the example prompt "Build me a Q&A workflow that answers from my uploaded PDF"

### Launch + Hardening (KB-LAUNCH)

- [ ] **KB-LAUNCH-01**: New template "Knowledge Q&A Assistant" (chat trigger → KB node → Specialist) registered in `src/lib/templates/index.ts`
- [ ] **KB-LAUNCH-02**: New template "Research with Memory" (chat trigger → Firecrawl → KB node → Specialist) registered in `src/lib/templates/index.ts`
- [ ] **KB-LAUNCH-03**: Rate limits enforced: 20 document uploads/hour/user and 100 ingests/day/user
- [ ] **KB-LAUNCH-04**: Every `retrieveKnowledgeContext()` call logs `kbId, topK, chunksReturned, durationMs` for retrieval-quality tuning
- [ ] **KB-LAUNCH-05**: Regression check — all pre-existing templates execute unchanged; the KB branch in `execution.worker.ts` fires only for `pluginId === "knowledge-base"`
- [ ] **KB-LAUNCH-06**: Feature flag `ENABLE_KNOWLEDGE_BASE` gates the full KB surface (API routes, settings UI, canvas node) with staged rollout (own account → 48h dogfood → global flip)
- [ ] **KB-LAUNCH-07**: `docs/knowledge-base.md` setup guide and README "Knowledge Base" section published

### Parallel Track: NPM Publish (PUB)

Phase 20 carryover from v1.3 — runs in parallel, not blocking v1.5 closure.

- [ ] **PUB-01**: `@logic-md/mcp` publishes to npm with `bin` entry so `npx @logic-md/mcp` works end-to-end
- [ ] **PUB-02**: Claude Desktop config example documented in `packages/logic-md-mcp/README.md`
- [ ] **PUB-03**: Cursor config example documented
- [ ] **PUB-04**: Windsurf config example documented

## v2 Requirements

Deferred to future releases. Tracked but not in current roadmap.

### Knowledge Base — v1.6 candidates

- **KB-V16-01**: Multi-dimension embedding support (OpenAI 1536, Voyage, Cohere) with per-KB `dim` column and provider lock
- **KB-V16-02**: Hybrid search (BM25 + vector) for higher recall
- **KB-V16-03**: Re-ranking (NV-RerankQA, Cohere Rerank) as a post-retrieval step
- **KB-V16-04**: Streaming upload > 4MB (moves off Vercel Hobby body cap)
- **KB-V16-05**: Token-aware chunking via tiktoken when retrieval quality demands it
- **KB-V16-06**: Citation highlighting in specialist outputs

### Knowledge Base — v2 candidates

- **KB-V2-01**: OCR for scanned PDFs
- **KB-V2-02**: KB sharing between users
- **KB-V2-03**: KB versioning / snapshots
- **KB-V2-04**: Image / audio / video embeddings
- **KB-V2-05**: KB as modifier-stack overlay on specialists (revisit only if users request it)

## Out of Scope

Explicitly excluded. Documented to prevent scope creep.

| Feature | Reason |
|---------|--------|
| OpenAI embedder rewrite | Reversed from original plan — schema moves to 1024 instead to match existing NVIDIA NIM embedder; avoids unnecessary BYOK surface and dependency churn |
| OCR for scanned PDFs | Out of scope for v1.5 — users can pre-OCR outside the platform; adds heavy dep + ambiguous quality floor |
| Community plugin marketplace | Defer until platform has traction |
| Real-time collaboration | v2 |
| Billing / subscription | Pre-revenue stage |

## Traceability

Each v1.5 requirement maps to exactly one phase. Parallel-track requirements are not on the critical path.

| Requirement | Phase | Status |
|-------------|-------|--------|
| KB-INGEST-01 | Phase 25 | Pending |
| KB-INGEST-02 | Phase 25 | Pending |
| KB-INGEST-03 | Phase 25 | Pending |
| KB-INGEST-04 | Phase 25 | Pending |
| KB-INGEST-05 | Phase 25 | Pending |
| KB-INGEST-06 | Phase 25 | Pending |
| KB-INGEST-07 | Phase 25 | Pending |
| KB-QUEUE-01 | Phase 26 | Pending |
| KB-QUEUE-02 | Phase 26 | Pending |
| KB-QUEUE-03 | Phase 26 | Pending |
| KB-QUEUE-04 | Phase 26 | Pending |
| KB-QUEUE-05 | Phase 26 | Pending |
| KB-API-01 | Phase 27 | Pending |
| KB-API-02 | Phase 27 | Pending |
| KB-API-03 | Phase 27 | Pending |
| KB-API-04 | Phase 27 | Pending |
| KB-API-05 | Phase 27 | Pending |
| KB-API-06 | Phase 27 | Pending |
| KB-API-07 | Phase 27 | Pending |
| KB-API-08 | Phase 27 | Pending |
| KB-API-09 | Phase 27 | Pending |
| KB-API-10 | Phase 27 | Pending |
| KB-API-11 | Phase 27 | Pending |
| KB-API-12 | Phase 27 | Pending |
| KB-API-13 | Phase 27 | Pending |
| KB-API-14 | Phase 27 | Pending |
| KB-UI-01 | Phase 28 | Pending |
| KB-UI-02 | Phase 28 | Pending |
| KB-UI-03 | Phase 28 | Pending |
| KB-UI-04 | Phase 28 | Pending |
| KB-UI-05 | Phase 28 | Pending |
| KB-UI-06 | Phase 28 | Pending |
| KB-UI-07 | Phase 28 | Pending |
| KB-UI-08 | Phase 28 | Pending |
| KB-LAUNCH-01 | Phase 29 | Pending |
| KB-LAUNCH-02 | Phase 29 | Pending |
| KB-LAUNCH-03 | Phase 29 | Pending |
| KB-LAUNCH-04 | Phase 29 | Pending |
| KB-LAUNCH-05 | Phase 29 | Pending |
| KB-LAUNCH-06 | Phase 29 | Pending |
| KB-LAUNCH-07 | Phase 29 | Pending |
| PUB-01 | Phase 30 (parallel) | Pending |
| PUB-02 | Phase 30 (parallel) | Pending |
| PUB-03 | Phase 30 (parallel) | Pending |
| PUB-04 | Phase 30 (parallel) | Pending |

**Coverage:**
- v1.5 core requirements: 41 total (KB-INGEST: 7, KB-QUEUE: 5, KB-API: 14, KB-UI: 8, KB-LAUNCH: 7)
- Parallel track: 4 (PUB-01..04)
- Mapped to phases: 45/45 ✓
- Unmapped: 0 ✓

---
*Requirements defined: 2026-04-19*
*Last updated: 2026-04-19 after v1.5 roadmap created — traceability populated*
