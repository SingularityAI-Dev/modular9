# Phase 27: REST API + MCP + Slash Command - Context

**Gathered:** 2026-05-07 (auto mode — recommended defaults selected)
**Status:** Ready for planning
**Source:** ROADMAP.md Phase 27 + REQUIREMENTS KB-API-01..14 + Phase 26 CONTEXT + codebase scout

<domain>
## Phase Boundary

Expose every Knowledge Base operation as an authenticated HTTP API and surface a read-only view through the Modular9 MCP server and a Claude Code slash command. Concretely this phase ships:

1. **Full CRUD on `/api/knowledge-bases`** — list, create, read (with embedded documents), patch, cascade-delete with explicit `?confirm=true`.
2. **Document operations** under `/api/knowledge-bases/[id]/documents` — multipart file upload (≤4MB, mime whitelist) that calls `enqueueIngest()` from Phase 26, URL ingest via Firecrawl, per-document status poll, per-document delete (cascades chunks), reindex (URL-only).
3. **SSE progress stream** at `/api/knowledge-bases/[id]/events` — proxies the `kb:<kbId>:progress` channel from Phase 26 using the same dual-path (Vercel Upstash polling / self-host ioredis subscribe) pattern as `/api/executions/[runId]/stream`.
4. **Modular9 MCP read-only tools** — `list_knowledge_bases`, `get_knowledge_base` registered in `packages/modular9-mcp/src/tools/`.
5. **`/modular9:knowledge-bases` slash command** under `.claude/commands/modular9/`.
6. **Schema follow-up** — add `document_id` FK to `knowledge_chunks` (and propagate through `ingestDocument()` + the Phase 26 worker) so per-document delete cleanly cascades chunks. Required by KB-API-08; not delivered by Phase 25/26.

Out of scope: any UI work (Phase 28), rate limiting / staged rollout / templates / feature flag gating (Phase 29), modifications to `ingestDocument()` beyond the new `documentId` parameter, BullMQ DLQ, streaming uploads >4MB.

</domain>

<decisions>
## Implementation Decisions

### Route base path + migration of existing stubs
- **D-01:** Canonical base path is **plural** `/api/knowledge-bases` per REQUIREMENTS KB-API-01..11. The existing singular `/api/knowledge-base/*` routes (`route.ts`, `[id]/route.ts`, `ingest/route.ts`) are **rewritten** under the plural path; old singular files are deleted in this phase. No callers in production yet (Phase 26 just shipped queue plumbing).
- **D-02:** Final route layout under `src/app/api/knowledge-bases/`:
  - `route.ts` — `GET` (list with `documentCount` + `chunkCount`) + `POST` (create)
  - `[id]/route.ts` — `GET` (KB + embedded `documents[]` ordered `created_at DESC`) + `PATCH` (rename / description) + `DELETE` (requires `?confirm=true`)
  - `[id]/documents/route.ts` — `POST` multipart upload (≤4MB, mime whitelist) → `enqueueIngest()` → `{ documentId, status: "queued" }`
  - `[id]/documents/url/route.ts` — `POST` `{ url }` → Firecrawl fetch → `enqueueIngest()` with markdown buffer
  - `[id]/documents/[docId]/route.ts` — `DELETE` (cascades chunks via new FK)
  - `[id]/documents/[docId]/status/route.ts` — `GET` `{ status, chunkCount, errorMessage, indexedAt }`
  - `[id]/documents/[docId]/reindex/route.ts` — `POST` (URL only; file source returns 400 with "re-upload required")
  - `[id]/events/route.ts` — `GET` SSE stream proxying `kb:<kbId>:progress`
- **D-03:** Every route file declares `export const runtime = "nodejs"` and `export const dynamic = "force-dynamic"`. SSE route also sets `maxDuration = 300`.

### Chunk → document linkage (NEW schema work)
- **D-04:** `knowledge_chunks` gets a new column `document_id uuid REFERENCES kb_documents(id) ON DELETE CASCADE`. **Nullable** for backwards compatibility with any chunks that pre-date Phase 26 (none in prod, but defensive). New migration: `0010_chunks_document_fk.sql` (next number after Phase 26's `0009_kb_documents.sql`).
- **D-05:** `ingestDocument()` signature extended to accept optional `documentId: string`. When provided, every inserted chunk row carries `document_id = documentId`. Phase 26's worker is updated to pass `documentId` from the job payload. This is the **only** sanctioned modification to the Phase 25 engine in this phase.
- **D-06:** Per-document delete uses the new FK cascade — `DELETE FROM kb_documents WHERE id = $1` removes chunks via cascade. No metadata-string matching.

### Auth + sentinel rejection (locked)
- **D-07:** All routes use `resolveAuthenticatedUserId(request)` from `src/lib/api-key-auth.ts` — dual-auth (Bearer API key OR NextAuth session). Returns 401 with `{ error: "Unauthorized" }` for unauthenticated requests; sentinel userId is rejected inside the helper before any DB write. **Correction (2026-05-09 UAT):** D-07 originally specified `resolveSessionUserId()` (session-only), which silently returned 401 to every Bearer request and broke the MCP tools + `/modular9:knowledge-bases` slash command (Plan 27-09) at deploy time. The 27-08 matrix tests passed for the wrong reason (both helpers return 401 on no-auth). Fixed across all 8 route files and pinned by a structural regression guard in `auth-matrix.test.ts` that asserts no KB route imports `resolveSessionUserId`. Phase 24.1 pattern is: `resolveAuthenticatedUserId` for headless routes (workflows, executions, KB), `resolveSessionUserId` for `/api/api-keys` issuance only (T-21-05).
- **D-08:** IDOR check on every `[id]` and `[docId]` operation: `WHERE kb.user_id = $userId` (and document `user_id = $userId` for doc-scoped routes). 404 if not found OR not owned — never leak existence via 403 vs 404 distinction.

### Multipart upload (KB-API-06)
- **D-09:** Use Next.js native `request.formData()` (Node runtime). Reject before reading body if `Content-Length` header > 4 * 1024 * 1024 with **413 Payload Too Large** and message `"File exceeds 4MB upload limit (Vercel Hobby cap)"`. Belt-and-suspenders: also check `file.size` after `formData()` parse.
- **D-10:** Mime-type whitelist (rejected with 415 otherwise):
  - `application/pdf`
  - `application/vnd.openxmlformats-officedocument.wordprocessingml.document` (docx)
  - `text/markdown`
  - `text/plain`
  Detected from `file.type`; if absent, fall back to extension on `file.name` (`.pdf`, `.docx`, `.md`, `.txt`).
- **D-11:** Form field names: `file` (required) + `sourceRef` (optional, defaults to `file.name`). Buffer is converted to base64 inside `enqueueIngest()` per Phase 26 KB-Q-D11.

### URL ingest (KB-API-07)
- **D-12:** `POST /api/knowledge-bases/[id]/documents/url` accepts `{ url: string, sourceRef?: string }`. Server-side flow:
  1. Resolve user's Firecrawl credential via the existing connector pattern (`src/lib/execution/connector-executor.ts`).
  2. Call Firecrawl `/scrape` with format=markdown.
  3. Convert markdown to UTF-8 Buffer.
  4. Call `enqueueIngest({ kbId, userId, sourceRef: sourceRef ?? url, buffer, mimeType: "text/markdown", sourceType: "url" })`.
  5. Return `{ documentId, status: "queued" }`.
- **D-13:** Firecrawl call is **synchronous** in the route (not queued separately). v1.5 acceptable — Vercel maxDuration 300s easily covers single-page scrape.
- **D-14:** If Firecrawl returns no content or errors, route returns 502 with the upstream error message; no `kb_documents` row is created (route checks before calling `enqueueIngest()`).

### Reindex (KB-API-09)
- **D-15:** `POST /api/knowledge-bases/[id]/documents/[docId]/reindex` flow:
  - If `source_type === "url"`: re-fetch via Firecrawl, **delete existing chunks for `documentId`** (uses new FK cascade by deleting+recreating row, OR explicit `DELETE FROM knowledge_chunks WHERE document_id = $1` then update status), set `kb_documents.status = "queued"` + null out `chunkCount/errorMessage/indexedAt`, re-enqueue with same `documentId`.
  - If `source_type === "pdf|docx|md|txt"`: 400 `{ error: "Reindex requires re-upload for file sources" }`.
- **D-16:** Reindex preserves `documentId` so SSE consumers see the same `documentId` flip back to `queued → processing → indexed`.

### KB delete cascade (KB-API-05)
- **D-17:** `DELETE /api/knowledge-bases/[id]?confirm=true` required; without `confirm=true` return 400 `{ error: "Pass ?confirm=true to confirm cascade delete" }`. Cascade chain: KB row delete → `kb_documents` rows cascade (existing FK) → `knowledge_chunks` rows cascade (existing FK on `kb_id` AND new FK on `document_id`). Verify zero orphans via Success Criterion 1 in ROADMAP.
- **D-18:** Document delete (`DELETE [id]/documents/[docId]`) does **not** require a confirm param — it's a single-document operation, less destructive.

### SSE endpoint (KB-API-11)
- **D-19:** `GET /api/knowledge-bases/[id]/events` mirrors `/api/executions/[runId]/stream` dual-path:
  - **Vercel (Hobby production):** Polls Upstash Redis List `kb:<kbId>:events` via `LRANGE` every 500ms. Worker must `RPUSH` events to this list with TTL ~10min in addition to the existing `PUBLISH` from Phase 26.
  - **Self-host (Render worker, dev):** ioredis `SUBSCRIBE` on `kb:<kbId>:progress` channel.
- **D-20:** **Worker-side patch** (in this phase, in the Phase 26 worker file): wherever Phase 26 publishes a `KBProgressEvent` to `kb:<kbId>:progress`, also `RPUSH` the JSON to `kb:<kbId>:events` with `EXPIRE 600`. This is a small additive change to `src/workers/execution.worker.ts` (or wherever Phase 26 placed the publisher) — call it out as a Phase 27 follow-up to Phase 26's KB-Q-D17.
- **D-21:** SSE message format: standard `data: <json>\n\n` lines. Event id assigned via list LPOS (Vercel) or in-process counter (self-host). Client may resume via `Last-Event-ID` header or `?lastEventId=N`.
- **D-22:** Stream auto-closes after a terminal event (`indexed` or `failed`) and at the 10-minute safety timeout. IDOR check on KB ownership before subscribing.

### Status endpoint (KB-API-10)
- **D-23:** `GET /api/knowledge-bases/[id]/documents/[docId]/status` returns `{ documentId, status, chunkCount, errorMessage, indexedAt, createdAt }` from the `kb_documents` row. 404 if not owned.

### MCP tools (KB-API-13)
- **D-24:** Add two files under `packages/modular9-mcp/src/tools/`:
  - `list-knowledge-bases.ts` — registers `modular9_list_knowledge_bases`, calls `apiFetch('/api/knowledge-bases')`, returns the `bases` array. `readOnlyHint: true`. No input schema.
  - `get-knowledge-base.ts` — registers `modular9_get_knowledge_base`, calls `apiFetch('/api/knowledge-bases/{id}')`, returns the KB + documents. Input schema: `{ id: z.string().uuid() }`.
- **D-25:** Wire both into `tools/index.ts` next to the existing 8 tools. Tool naming convention: `modular9_<verb>_<resource>` (matches existing `modular9_list_workflows`, etc.).
- **D-26:** Auth: existing `apiFetch` already attaches `MODULAR9_API_KEY` — no new auth code needed. Errors bubble up with the existing pattern.

### Slash command (KB-API-14)
- **D-27:** Add `.claude/commands/modular9/knowledge-bases.md`. Command name resolves to `/modular9:knowledge-bases`. Body:
  - Step 1: Call `modular9_list_knowledge_bases` (no args).
  - Step 2: Render markdown table with columns **Name**, **ID**, **Documents**, **Updated** (relative date).
  - Step 3: If empty, suggest "Create one at Settings → Knowledge Bases (coming in Phase 28) or via `POST /api/knowledge-bases`".
  - Auth-failure message identical to existing slash commands.

### Error responses (uniform shape)
- **D-28:** All routes return `{ error: string }` JSON on non-2xx. Status codes:
  - 400 — bad input (missing fields, invalid mime, missing `confirm=true`, file-source reindex)
  - 401 — unauthenticated
  - 404 — not found OR not owned (no distinction)
  - 413 — upload exceeds 4MB
  - 415 — mime not whitelisted
  - 500 — server error (logged with route prefix)
  - 502 — Firecrawl/upstream failure
- **D-29:** Server-side logging uses the existing `console.error("[api/knowledge-bases/...] <op> error:", err)` prefix style for grep-ability.

### Cross-module contract bugs caught by UAT (post-mortem)
- **D-30 (Post-UAT 2026-05-10):** Three Phase 27 routes shipped with cross-module contract assumptions that isolation-mocked unit tests did not catch. UAT surfaced all three; recording the pattern so the lesson is durable.

  **Instance 1 — D-07 auth helper miss (already corrected above):** Routes used `resolveSessionUserId` (session-only) when `resolveAuthenticatedUserId` (session + Bearer) was needed. 27-08 matrix tests passed because both helpers return 401 to no-auth — the *negative* test case did not distinguish them. Caught by UAT Test 1 deploy run. Pinned by structural regression guard in `auth-matrix.test.ts`.

  **Instance 2 — chunker char budget (commit `0b2bc3e`):** Phase 25 chunker assumed 4 chars/token (English-prose average); Firecrawl markdown with code/URLs tokenized denser, NIM 400'd Test 2c with "Input length 704 exceeds maximum allowed token size 512". Phase 25 unit tests asserted character-split behavior in isolation — never exercised the embedding API boundary. Fixed by `CHUNK_SIZE_CHARS` 2048→1400 + embed-side truncation guard. Proper fix (HF tokenizer) deferred — see SEED-001.

  **Instance 3 — `source_type` taxonomy mismatch (this commit):** Phase 25 `enqueueIngest` derives `source_type` from MIME (`pdf`/`md`/`txt`/`docx`); Phase 27 reindex route checks `source_type === "url"`. URL-ingested docs got `source_type = "md"`, reindex rejected all of them. The `kb-ingest.test.ts` MIME-derivation test actively LOCKED IN the bug — it was a fossil of the Phase 25 design before reindex existed. The `url-ingest.test.ts` mocked `enqueueIngest` so the schema-write contract was never exercised end-to-end. Bonus bug: URL ingest also stored user-supplied `body.sourceRef` label instead of the actual URL, breaking reindex's re-fetch (reindex needs `doc.sourceRef` to call Firecrawl). Both fixed: URL ingest now passes `sourceType: "url"` explicitly, and `sourceRef` is always the real URL.

  **Common pattern:** each module's unit tests passed in isolation. Each module's contract with its neighbors was wrong. Every isolation-mocked unit test confirmed the bug rather than catching it.

  **Lesson — adopt one or both for v1.5+:**
  - **Contract-pin tests:** for every "downstream consumer reads field X from row Y", write at least one test that exercises the upstream producer through the real schema-write path and asserts the consumer's contract holds. E.g. "kb-ingest happy path produces a doc reindex will accept".
  - **Thin integration tests against test DB:** stand up a Postgres container in CI and run a small set of cross-module flows against the real schema. Slower than mock tests but catches exactly this bug class.

  Filed as v1.5 backlog: introduce thin integration test layer for KB pipeline (one happy-path roundtrip per route × consumer pair).

### Claude's Discretion
- Exact Drizzle/SQL phrasing for the `0010_chunks_document_fk.sql` migration (planner picks between `ALTER TABLE ... ADD COLUMN` with default-null vs a `CREATE TABLE ... AS SELECT` rebuild — `ALTER` is fine since the prod table is empty).
- SSE keepalive interval (15s vs 30s heartbeat comment lines) — match `/api/executions/[runId]/stream` convention, whatever it currently uses.
- Whether to include `documentCount` in `GET /api/knowledge-bases` via a SQL aggregate or by reading the existing `knowledgeBases.documentCount` column (the schema has the column from Phase 25; planner verifies it's actually maintained).
- Whether to expose a separate `GET /api/knowledge-bases/[id]/documents` listing route in addition to embedding documents in the `[id]` GET — recommend NOT for v1.5 (one route, one shape).
- Test layout: `__tests__` colocated vs `src/__tests__` — match the existing convention in Phase 26's plans.
- Slash-command markdown table column ordering (e.g., add `Updated` column or skip).

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase 26 (queue + worker — must-read for upload/SSE wiring)
- `.planning/phases/26-document-ingestion-queue-worker-handler/26-CONTEXT.md` — KB-Q-D1..D26 locked decisions, especially KB-Q-D9 (`enqueueIngest()` signature), KB-Q-D15..D17 (Redis channel + event shape), KB-Q-D17 (publisher reuse).
- `.planning/phases/26-document-ingestion-queue-worker-handler/26-VERIFICATION.md` + `26-UAT-RESULTS.md` — what shipped vs deferred.
- `src/lib/queue/kb-ingest.ts` — `enqueueIngest()` implementation; Phase 27 calls this from upload + URL routes.
- `src/workers/execution.worker.ts` — second `Worker` instance for `kb-ingest`; Phase 27 patches the publisher to also RPUSH for Upstash polling.

### Phase 25 engine
- `src/lib/knowledge-base/ingest.ts` — `ingestDocument()`. Phase 27 extends signature with optional `documentId`.
- `.planning/phases/25-embedding-ingestion-engine-alignment/25-05-SUMMARY.md` — final Phase 25 outcomes.

### Auth (Phase 24.1 — must-read for every route)
- `src/lib/api-key-auth.ts` — `resolveSessionUserId()`, sentinel rejection. Pattern used by every API route.
- `.planning/phases/24.1-fix-api-route-auth-enforcement/` (if exists) — auth hardening rationale.

### SSE pattern (must-read for KB-API-11)
- `src/app/api/executions/[runId]/stream/route.ts` — dual-path SSE (Vercel Upstash polling + self-host ioredis subscribe). KB events route MUST follow this pattern verbatim.
- `src/app/api/executions/[runId]/events/route.ts` — replay-after-N pattern (used as fallback if needed).

### Existing KB API stubs being replaced
- `src/app/api/knowledge-base/route.ts` — singular path, deleted in this phase.
- `src/app/api/knowledge-base/[id]/route.ts` — singular path, deleted; PATCH + confirm gate added in plural rewrite.
- `src/app/api/knowledge-base/ingest/route.ts` — synchronous embed-in-route flow; replaced by queue-based `[id]/documents/route.ts`.

### Schema
- `src/lib/db/schema.ts` lines 179-194 — `knowledgeChunks` (gets new `document_id` column).
- `src/lib/db/schema.ts` lines 199-221 — `kbDocuments` (Phase 26 table; Phase 27 reads/writes it).
- `drizzle/migrations/0009_kb_documents.sql` — Phase 26 migration; Phase 27 ships `0010_chunks_document_fk.sql`.

### MCP server
- `packages/modular9-mcp/src/tools/index.ts` — registration pattern for new tools.
- `packages/modular9-mcp/src/tools/list-plugins.ts` — minimal example of a `readOnlyHint` tool calling `apiFetch()`.
- `packages/modular9-mcp/src/tools/api-client.ts` — `apiFetch()` helper.
- `packages/modular9-mcp/src/server.ts` — server entrypoint; `registerAllTools()` is called here.

### Slash commands
- `.claude/commands/modular9/list.md`, `templates.md`, `packs.md`, `load.md`, `run.md` — existing slash command shape (steps + auth-failure copy).

### Firecrawl pattern (URL ingest)
- `src/lib/execution/connector-executor.ts` — connector resolution pattern (credential lookup + provider call).
- `src/lib/templates/index.ts` — Firecrawl referenced in templates; mine for the exact request shape.

### Project conventions
- `./CLAUDE.md` — commit+push after every change; NEVER declare PASS on unit tests alone (must run curl against deployed app per ROADMAP success criterion 1).
- ROADMAP.md Phase 27 entry — Success Criteria 1-5 are the verifiable bar.

### Roadmap entry
- `.planning/ROADMAP.md` lines 239-249 — Phase 27 goal, depends-on, requirements, success criteria.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `resolveSessionUserId()` in `src/lib/api-key-auth.ts` — drop-in auth + sentinel rejection.
- `enqueueIngest()` from Phase 26 — handles `kb_documents` row insert + BullMQ enqueue atomically.
- `apiFetch()` in `packages/modular9-mcp/src/tools/api-client.ts` — already wires `MODULAR9_API_KEY`.
- `executions/[runId]/stream` SSE handler — copy/adapt the dual-path pattern verbatim (don't reinvent).
- Existing slash command markdown skeletons under `.claude/commands/modular9/`.
- Firecrawl connector pattern in `connector-executor.ts` for URL→markdown.

### Established Patterns
- Route file conventions: `runtime = "nodejs"`, `dynamic = "force-dynamic"` at top of every API route.
- Error response shape: `{ error: string }` JSON with HTTP status.
- IDOR check: every `[id]` route checks `userId` ownership BEFORE returning row.
- Server logging: `console.error("[api/<path>] <op> error:", err)` prefix.
- MCP tool naming: `modular9_<verb>_<resource>`, `readOnlyHint: true` for read tools.
- Slash command shape: numbered steps, MCP tool call, formatted output, auth-failure copy at bottom.

### Integration Points
- Phase 26 worker publisher → Phase 27 SSE endpoint: extend the publisher with `RPUSH` alongside `PUBLISH`. Touchpoint is small (≤10 lines in the worker file).
- Phase 25 `ingestDocument()` → Phase 27: add optional `documentId` parameter, persist on chunks.
- `knowledgeBases.documentCount` column already exists from Phase 25 schema — verify it's maintained by Phase 26 worker (if not, this phase fixes it as part of the ingest extension).
- MCP tool `list_knowledge_bases` calls plural API path — both ship in this phase, no chicken-and-egg.

</code_context>

<specifics>
## Specific Ideas

- Mirror the SSE endpoint **exactly** on `/api/executions/[runId]/stream` — same dual-path detection, same `lastEventId` handling, same `maxDuration = 300`, same heartbeat interval. The SSE route is a known-good template; "follow this file" is the explicit guidance.
- Migration filename **must** be `0010_chunks_document_fk.sql` — Phase 26 uses 0009, Phase 31 uses 0008 (already shipped earlier per Phase 26 KB-Q-D7 note). Planner verifies via `ls drizzle/migrations/`.
- Mime whitelist literal strings (use these exact values): `application/pdf`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document`, `text/markdown`, `text/plain`.
- The 4MB cap is `4 * 1024 * 1024 = 4_194_304` bytes — declare a single `MAX_UPLOAD_BYTES` constant and reuse.
- Tool names: `modular9_list_knowledge_bases`, `modular9_get_knowledge_base` (snake_case, plural resource).
- Slash command file path: `.claude/commands/modular9/knowledge-bases.md` (kebab-case, plural).
- Confirm parameter style: `?confirm=true` (string compared to literal "true"), not `?confirm=1` — REQUIREMENTS uses "explicit confirm parameter" wording.
- Per-document delete URL: `/api/knowledge-bases/[id]/documents/[docId]` (nested under KB for IDOR clarity).

</specifics>

<deferred>
## Deferred Ideas

- Streaming uploads >4MB / chunked direct-to-blob upload — v1.6 (deferred by ROADMAP non-negotiable).
- Rate limiting (20 uploads/hr, 100 ingests/day) — Phase 29 (KB-LAUNCH-03).
- Templates referencing the KB node — Phase 29 (KB-LAUNCH-01, 02).
- Settings UI / canvas KB node — Phase 28.
- `ENABLE_KNOWLEDGE_BASE` feature flag gating at API layer — Phase 29 (KB-LAUNCH-06).
- BullMQ DLQ — locked out by Phase 26 KB-Q-D3.
- Separate `/api/knowledge-bases/[id]/documents` listing route — collapsed into the `[id]` GET response for v1.5; revisit if UI needs pagination.
- MCP write tools (create KB, upload via MCP) — read-only is the v1.5 scope (KB-API-13 explicit).
- Alternative Firecrawl-async / queued-URL ingest — synchronous fetch in route is fine at v1.5 traffic; revisit if scrapes time out.

</deferred>

---

*Phase: 27-rest-api-mcp-slash-command*
*Context gathered: 2026-05-07 (auto mode — recommended defaults)*
