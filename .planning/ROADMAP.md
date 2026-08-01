# Roadmap: Modular9

> **ARCHIVE — do not plan from this file.** This is the historical GSD phase
> roadmap, kept for provenance. Canonical current state is `STATUS.md` at the
> repo root; the current forward plan is
> `docs/STATUS-AND-ROADMAP-2026-08-01.md`. Both milestones this file still
> shows as open have shipped: v1.5 Knowledge Base (pgvector + HNSW retrieval,
> ingestion queue, KB nodes, `kb-qa-verify` template) and v1.6 Workflow Summary
> (the `summary`, `summary_generated_at`, and `summary_tokens` columns on
> `execution_history`, written post-run by `summarizeRun`). Verify with:
> `grep -n "summaryGeneratedAt" src/lib/db/schema.ts` and
> `ls drizzle/migrations | grep -i kb`.

## Milestones

- ✅ **v1.0 Core Platform** — Phases 1-6 (shipped 2026-03-01)
- ✅ **M2 AI Orchestration & UI** — Phase 7 + ad-hoc (shipped 2026-03-31)
- ✅ **v1.1 Logic-MD Reasoning Middleware** — Phases 8-11 (shipped 2026-04-03)
- ✅ **v1.2 CLI Extension — Developer Experience** — Phases 12-16 (shipped 2026-04-04)
- ✅ **v1.3 MCP Server** — Phases 17, 18, 19, 21 (shipped 2026-04-14; Phase 20 deferred to v1.5)
- ✅ **v1.4 Connector Hardening** — Phases 22-24, 24.1 (shipped 2026-04-17)
- ✅ **v1.5 Knowledge Base** — Phases 25-29 + parallel Phase 30 (shipped 2026-07)
- ✅ **v1.6 Workflow Summary** — Phase 31 (shipped 2026-07)

## Phases

<details>
<summary>✅ v1.0 Core Platform (Phases 1-6) — SHIPPED 2026-03-01</summary>

- [x] **Phase 1: Foundation** — Auth, encrypted BYOK storage, data layer
- [x] **Phase 2: Canvas, Plugin System, Workflow Manager**
- [x] **Phase 3: Execution Engine, LLM Gateway, Triggers**
- [x] **Phase 4: AI Look-Ahead System**
- [x] **Phase 5: Docker Self-Host Packaging**
- [x] **Phase 6: Launch Hardening and Validation**

</details>

<details>
<summary>✅ M2 AI Orchestration & UI (Phase 7 + ad-hoc) — SHIPPED 2026-03-31</summary>

- [x] **Phase 7: AI Orchestration** — AI chat workflow building, NIM routing, visual trigger nodes
- [x] Post-M1 ad-hoc: 120+ plugins across 11 packs, Knowledge Base RAG, Composer, 20 connectors, 17 templates

</details>

<details>
<summary>✅ v1.1 Logic-MD Reasoning Middleware (Phases 8-11) — SHIPPED 2026-04-03</summary>

- [x] **Phase 8: Plugin SDK + Middleware Engine Core**
- [x] **Phase 9: Contract Validation + Quality Gates + Circuit Breaker**
- [x] **Phase 10: Visual LOGIC.md Editor**
- [x] **Phase 11: Execution Trace (SSE)**

</details>

<details>
<summary>✅ v1.2 CLI Extension (Phases 12-16) — SHIPPED 2026-04-04</summary>

- [x] **Phase 12: Package Scaffold + Validate/Lint Commands**
- [x] **Phase 13: Compile, Format, Init + 12 Templates**
- [x] **Phase 14: Test Command (DAG Simulation)**
- [x] **Phase 15: Watch Mode + Semantic Diff**
- [x] **Phase 16: Shell Completion + Packaging**

</details>

<details>
<summary>✅ v1.3 MCP Server (Phases 17-19, 21) — SHIPPED 2026-04-14</summary>

- [x] **Phase 17: @logic-md/mcp Scaffold + Server Skeleton** (2026-04-04)
- [x] **Phase 18: Path Security + Read-Only Tools + Resources** (2026-04-04)
- [x] **Phase 19: Compile Pipeline + Init Tool** (2026-04-05)
- [ ] **Phase 20: @logic-md/mcp npm publish** — DEFERRED to v1.5 (now Phase 30 parallel track, PUB-01..04)
- [x] **Phase 21: Modular9 MCP + Claude Code Plugin** (2026-04-14)

**Known gap:** Phase 20 npm publish pending. `@logic-md/mcp` works locally but is not on npm. Absorbed into v1.5 as parallel Phase 30.

</details>

<details>
<summary>✅ v1.4 Connector Hardening (Phases 22-24, 24.1) — SHIPPED 2026-04-17</summary>

- [x] **Phase 22: Operational Foundation** — Apply migration 0004 to prod, reap orphan running rows, eliminate sentinel userId (2026-04-15)
- [x] **Phase 23: Connector Fixes + Carryover Verification** — StoryForge auth, error attribution, clean-room MCP build, UI regression re-verification (2026-04-16)
- [x] **Phase 24: Live Verification (Human UAT)** — Close Phase 21 HUMAN-UAT items against live prod (2026-04-17)
- [x] **Phase 24.1: Fix API Route Auth Enforcement** (inserted) — Shared auth helpers, 14 route files patched, live prod verification (2026-04-17)

</details>

### v1.5 Knowledge Base (Phases 25-29 + Phase 30 parallel)

**Milestone Goal:** Complete the half-built KB feature so users can upload documents, persist them as vector-searchable memory, and use KB nodes on canvas to ground specialist outputs in their own content. The retriever, worker branch, and `knowledge_bases` schema already exist — this milestone builds the ingestion pipeline, API, UI, and launch hardening on top.

**Non-negotiables (locked before planning):**
- Schema migrates `vector(1536)` → `vector(1024)` (`0007_kb_dim_1024.sql`) — wipes existing rows, acceptable because no real ingests yet
- NVIDIA NIM `nv-embedqa-e5-v5` stays as the embedder (1024-dim) — no OpenAI rewrite
- Existing chunker (`chunkText()` @ 2048 chars, 200 overlap) stays as single source of truth
- Vercel Hobby 4MB upload cap; streaming >4MB deferred to v1.6
- Feature flag `ENABLE_KNOWLEDGE_BASE` staged rollout: own account → 48h dogfood → global flip

**Execution order:** 25 → 26 → 27 → 28 → 29 (strict linear dependency). Phase 30 (npm publish of `@logic-md/mcp`) runs in parallel — not a dependency of any v1.5 core phase, not blocking v1.5 closure.

- [x] **Phase 25: Embedding + Ingestion Engine Alignment** — Migrate schema to 1024-dim, align embedder/chunker/extractors, transactional `ingestDocument()` with unit tests (completed 2026-04-19)
- [x] **Phase 26: Document Ingestion Queue + Worker Handler** — New `kb-ingest` BullMQ queue, `kb_documents` table with status tracking, worker handler, SSE progress channel (completed 2026-05-06)
- [x] **Phase 27: REST API + MCP + Slash Command** — Full CRUD on `/api/knowledge-bases`, multipart upload (4MB cap), URL ingest via Firecrawl, status + SSE endpoints, MCP read-only tools, slash command (completed 2026-05-13)
- [x] **Phase 28: Canvas Integration + Settings UI** — KB canvas node component, `/settings/knowledge-bases/` pages, node config panel, SSE status badges (completed 2026-05-11)
- [ ] **Phase 29: Template + Hardening + Launch** — Two templates, rate limits, observability, feature flag staged rollout, docs
- [ ] **Phase 30 (parallel): @logic-md/mcp npm publish** — Carryover from v1.3 Phase 20; publish to npm with bin entry + Claude Desktop/Cursor/Windsurf config examples

### v1.6 Workflow Summary (Phase 31)

**Milestone Goal:** After every workflow run completes, users see a plain-English summary of what the workflow did and what it produced at the top of the Output tab. Always present when generation succeeds, zero per-workflow config, non-blocking on failure.

**Non-negotiables (locked before planning):**
- Summarizer model: `meta/llama-3.3-70b-instruct` via NVIDIA NIM — exported as `DEFAULT_SUMMARIZER_MODEL` constant in `src/lib/execution/default-model.ts` (NOT hardcoded elsewhere, NOT nemotron)
- Max tokens: 400 on summarizer call; truncate each node output to 4000 chars
- Summary generation is non-blocking — if it fails, workflow still shows as `complete` (status value is `"complete"` in this codebase, not `"completed"`), UI hides the card silently
- Do NOT overwrite `execution_history.summary` on re-run (executions are immutable once terminal)
- BYOK credential path — user's NVIDIA key, not server-side

**Elicitation answers (2026-04-22):**
- Inputs: all nodes (truncated to 4000 chars each)
- Length: 3-5 sentences
- Placement: top card, hidden when NULL
- Failure UX: silent (log server-side, hide card)

- [ ] **Phase 31: Workflow-Level Summary** — Migration 0008 (nullable `summary`, `summary_generated_at`, `summary_tokens` on `execution_history`) + worker summarizer + API payload + Output tab top card + E2E verification

## Phase Details

### Phase 22: Operational Foundation
**Goal**: Production database and execution_history are in a known-good state — the deferred migration is applied, stuck runs get reaped, and sentinel userIds stop leaking into new rows.
**Depends on**: Phase 21 (v1.3 shipped the migration file but never applied it)
**Requirements**: OPS-01, OPS-02, OPS-03
**Success Criteria** (what must be TRUE):
  1. `api_keys` table with `api_keys_hashed_key_idx` exists in production Postgres (OPS-01) — verifiable via `\d api_keys` in prod psql or a one-shot diagnostic route
  2. A reaper job transitions `execution_history` rows stuck in `running` past a configurable staleness threshold into `failed` with `reason: stale` — no manual SQL required to unblock (OPS-02)
  3. New `execution_history` and `workflows` rows written after this phase never contain `userId = 00000000-0000-0000-0000-000000000000` — root cause is patched at the insert site, not masked downstream (OPS-03)
  4. The sentinel-userId diagnosis is captured as a short writeup in the phase summary so the fix is auditable
**Plans**: 3 plans
- [x] 22-01-PLAN.md — Apply migration 0004 to production Postgres (OPS-01, autonomous:false)
- [x] 22-02-PLAN.md — Stale-run reaper: migration 0005 + /api/cron/reap-stale + vercel cron (OPS-02)
- [x] 22-03-PLAN.md — Harden getSessionUserId + fix three insert sites + diagnosis writeup (OPS-03)
**Autonomous**: Partial — OPS-01 (applying migration to prod) requires human execution against production Postgres. OPS-02 and OPS-03 are autonomous code/diagnostic work.

### Phase 23: Connector Fixes + Carryover Verification
**Goal**: The known connector bugs are fixed, error attribution points at the right node, and the carryover UI/build verifications from v1.3 pass against the current codebase.
**Depends on**: Phase 22 (error-attribution work is easier to verify once reaper and sentinel userId are clean; UAT-04 clean-room build does not strictly depend on Phase 22 but is grouped for milestone coherence)
**Requirements**: CONN-01, CONN-02, UAT-04, UI-01, UI-02
**Success Criteria** (what must be TRUE):
  1. A test StoryForge connector invocation with a valid API key returns 2xx — the credential is read from the correct source and sent in the correct header (CONN-01)
  2. When a connector node fails (auth, network, 5xx), `execution_history.failedNodeId` (or equivalent attribution field) points at the connector node, not the specialist that fed into it — verified with a deliberately broken connector run (CONN-02)
  3. A fresh clone of `packages/modular9-mcp/` runs `npm install && npm run build` cleanly and produces `dist/index.js` with a shebang and 8 `modular9_*` tool registrations (UAT-04)
  4. A node whose `selectedModel` is absent from `VALID_MODEL_VALUES` falls back to the user default on mount without manual intervention — verified in current codebase state (UI-01)
  5. Opening a node settings panel hides the composer bar; deselecting restores it — no regression (UI-02)
**Plans**: 3 plans
- [x] 23-01-PLAN.md — StoryForge connector auth diagnosis + fix (CONN-01)
- [x] 23-02-PLAN.md — Error attribution: migration 0006 + failed_node_id in both executors (CONN-02)
- [x] 23-03-PLAN.md — Clean-room MCP build + orphan model auto-clear + composer bar verification (UAT-04, UI-01, UI-02)
**Autonomous**: Yes — all items are code-level fixes or developer-machine verifications; no prod access required.
**UI hint**: yes

### Phase 24: Live Verification (Human UAT)
**Goal**: The three Phase 21 HUMAN-UAT items that require live prod and a real API key are closed end-to-end — the MCP-to-prod round trip, the settings UI flow, and dual-auth regression all pass against the deployed environment.
**Depends on**: Phase 22 (OPS-01 must be applied — UAT-01/02/03 all require the `api_keys` table to exist in prod) and Phase 23 (if Phase 23 shifts auth-related code, UAT-03 validates it still works)
**Requirements**: UAT-01, UAT-02, UAT-03
**Success Criteria** (what must be TRUE):
  1. From a fresh Claude Code session, `/modular9:list` returns a real workflow list from the deployed `MODULAR9_BASE_URL` authenticated by a real API key — no mocks, no local overrides (UAT-01)
  2. `/settings/api-keys` UI flow is verified end-to-end on the deployed app: sign in → create key → one-time plaintext display → copy → refresh (key no longer shown plaintext) → revoke (UAT-02)
  3. Dual-auth regression is verified on `/api/workflows`, `/api/executions`, `/api/plugins` — session cookie works, Bearer token works, they do not break each other, invalid Bearer fails closed on strict routes (UAT-03)
  4. Each verification is recorded with a timestamp and the verifier's observations in `.planning/phases/24-.../24-HUMAN-UAT.md` (or equivalent) so the evidence outlives the session
**Plans**: 1 plan
Plans:
- [x] 24-01-PLAN.md — Human UAT: MCP round trip (UAT-01), API keys UI flow (UAT-02), dual-auth regression (UAT-03)
**Autonomous**: No — all three require a live browser session, a real deployed app, and a real API key. Planner should structure this as a HUMAN-UAT document, not an executor-runnable plan.
**UI hint**: yes

### Phase 24.1: Fix API Route Auth Enforcement (INSERTED)
**Goal**: All API routes under `src/app/api/` reject unauthenticated and invalid-Bearer requests in production, returning HTTP 401. The `/api/workflows` route's missing `UnauthenticatedError` catch is fixed, all routes are audited for the same gap, and the auth pattern is consolidated into shared helpers.
**Depends on:** Phase 24 (UAT failures discovered the bug)
**Requirements**: D-01 through D-09 (captured in CONTEXT.md — inserted phase, no formal requirement IDs)
**Success Criteria** (what must be TRUE):
  1. Shared `resolveAuthenticatedUserId()` and `resolveSessionUserId()` helpers exist in `src/lib/api-key-auth.ts`
  2. All auth-required routes use the shared helpers — no inline `resolveApiKeyUserId ?? getSessionUserId` without try/catch remains
  3. `/api/workflows` returns 401 for unauthenticated requests on Vercel prod
  4. `/api/plugins` returns 401 for invalid Bearer on Vercel prod, 200 for no-auth (public)
  5. `/api/connectors/test` is auth-gated (was completely unprotected)
  6. Human verifier confirms UAT-03 checks pass on live deployment
**Plans**: 3 plans
Plans:
- [x] 24.1-01-PLAN.md — Diagnose deployment status + create shared auth helpers (D-01..D-07)
- [x] 24.1-02-PLAN.md — Apply shared helpers to all 14 buggy route files (D-04, D-05, D-07, D-08)
- [x] 24.1-03-PLAN.md — Deploy to Vercel prod + human verification checkpoint (D-09)
**Autonomous**: Partial — Plans 01 and 02 are autonomous; Plan 03 has a human-verify checkpoint.

### Phase 25: Embedding + Ingestion Engine Alignment
**Goal**: The ingestion engine is a set of pure, tested functions that take a document buffer, extract text, chunk it, embed via NVIDIA NIM into 1024-dim vectors, and persist transactionally. The 1536→1024 schema mismatch is resolved, `knowledge_bases` tracks document and ingest timestamps, and every primitive is unit-tested against fixtures. No HTTP, no UI, no queue — just the core engine.
**Depends on**: Nothing (first v1.5 phase)
**Requirements**: KB-INGEST-01, KB-INGEST-02, KB-INGEST-03, KB-INGEST-04, KB-INGEST-05, KB-INGEST-06, KB-INGEST-07
**Success Criteria** (what must be TRUE):
  1. Migration `0007_kb_dim_1024.sql` is applied and `knowledge_chunks.embedding` is `vector(1024)` in the target DB — verifiable via `\d knowledge_chunks` showing the new dimension and zero rows remaining (KB-INGEST-01)
  2. `knowledge_bases` table shows `documentCount int default 0` and `lastIngestedAt timestamp` columns in the schema (KB-INGEST-02)
  3. Calling `embed([text], userId)` with a valid NVIDIA key returns a `number[][]` where each inner array has exactly 1024 elements; calling it without a NVIDIA key throws `MissingCredentialError` — verified by integration test (KB-INGEST-03)
  4. `ingestDocument({kbId, userId, sourceRef, buffer, mimeType})` called on a fixture PDF, DOCX, MD, and TXT each produces chunks persisted with 1024-dim embeddings and increments `chunkCount` + `documentCount` + `lastIngestedAt`; failures roll back the whole transaction (KB-INGEST-06, KB-INGEST-05)
  5. `pnpm test src/lib/knowledge-base` passes — covers embed (mocked NIM), chunk (pure), and each extractor against `tests/fixtures/` — and the existing `chunkText()` implementation is unchanged (KB-INGEST-07, KB-INGEST-04)
**Plans**: 6 plans
Plans:
- [x] 25-01-PLAN.md — Schema vector(1024) + migration 0007 + counter columns (KB-INGEST-01, KB-INGEST-02, autonomous:false)
- [x] 25-02-PLAN.md — Install pdf-parse/mammoth + rewrite embed()/embedQuery() + retriever refactor + embed test (KB-INGEST-03)
- [x] 25-03-PLAN.md — Chunker regression guard (KB-INGEST-04, no production code edits)
- [x] 25-04-PLAN.md — Extractors (pdf/docx/md/txt) + fixtures + chunker shim + extract tests (KB-INGEST-05)
- [x] 25-05-PLAN.md — ingestDocument composer + integration tests (KB-INGEST-06, T-25-03 IDOR)
- [x] 25-06-PLAN.md — Phase gate: full test suite green + shim integrity + SUMMARY (KB-INGEST-07)

### Phase 25.1: Hotfix — Redis Command Burn Rate (INSERTED)

**Goal:** Cut Upstash Redis command burn ~99% so the suspended Render worker can be safely unsuspended after the Tuesday quota reset. Five config-only layers on `src/workers/execution.worker.ts` plus one additive line on the cancel API route — no architectural changes, no functional regression. Known remaining burn sources (inline-executor.ts, stream/route.ts) are documented, not fixed.
**Requirements**: TBD — inserted hotfix; CONTEXT.md acceptance criteria (5 Layers + Tasks A/B/C) act as the requirement set. See `.planning/phases/25.1-hotfix-redis-command-burn-rate/25.1-CONTEXT.md`.
**Depends on:** Phase 25
**Success Criteria** (what must be TRUE):
  1. BullMQ Worker options include `stalledInterval: 300000`, `maxStalledCount: 1`, `drainDelay: 60` (SECONDS, not ms), `lockDuration: 120000` — `concurrency: 5` unchanged (Layer 1)
  2. Both `getRedisConnectionConfig()` and `createRedisClient()` include `enableOfflineQueue: false` + `retryStrategy` exponential-backoff capped at 60s (Layer 2 — grep shows 4 matches each)
  3. Cancel polling is gone (`setInterval(…, 2000)` and inline `cancelCheckClient.get()` both removed); replaced with pub/sub — worker `subscribe`s on run start and `unsubscribe`s in finally; cancel route adds `redis.publish` alongside existing `redis.set` (Layer 3)
  4. `grep -rn "QueueEvents" src/` returns zero matches (Layer 4 verification)
  5. Heartbeat interval is 60_000 ms (was 30_000); dev-only Redis command counter present and guarded by `process.env.NODE_ENV !== 'production'` (Layer 5 + Task B)
  6. Regression test at `src/__tests__/workers/execution.worker.redis-budget.test.ts` asserts <100 Redis commands in 60s idle against Docker Redis on port 6380 (Task C)
  7. `src/lib/execution/inline-executor.ts` and `src/app/api/executions/[runId]/stream/route.ts` are untouched (scope fence); KNOWN-BURN-SOURCES.md documents why
  8. Human approval gate captured in Plan 04 SUMMARY before any merge to main or Render unsuspend
**Plans:** 4/4 plans complete

Plans:
- [x] 25.1-01-PLAN.md — Worker config hardening: Layers 1, 2, 5 + Task B dev counter (wave 1)
- [x] 25.1-02-PLAN.md — Cancel polling → pub/sub migration, worker side (Layer 3 half 1, wave 2, depends on 25.1-01)
- [x] 25.1-03-PLAN.md — Cancel route adds `redis.publish` alongside existing `redis.set` (Layer 3 half 2, wave 1 — parallel with 25.1-01)
- [x] 25.1-04-PLAN.md — Regression test (Task C), Layer 4 + Task A verification, KNOWN-BURN-SOURCES.md doc, human approval gate (wave 3, depends on 25.1-01, 25.1-02, 25.1-03)

### Phase 26: Document Ingestion Queue + Worker Handler
**Goal**: A document enqueued via a producer function moves through `queued → processing → indexed | failed` in `kb_documents`, with progress events published to Redis pub/sub so downstream SSE consumers (added in Phase 27) can stream status to users. The `kb-ingest` queue runs alongside `workflow-executions` on the same Redis and shares the worker process, with transient-failure retries but no BullMQ DLQ.
**Depends on**: Phase 25 (the worker handler calls `ingestDocument()` from the engine built in Phase 25)
**Requirements**: KB-QUEUE-01, KB-QUEUE-02, KB-QUEUE-03, KB-QUEUE-04, KB-QUEUE-05
**Success Criteria** (what must be TRUE):
  1. A `kb-ingest` BullMQ queue exists on the same Redis as `workflow-executions`, and the worker process starts two `Worker` instances (one per queue) sharing the HTTP health server (KB-QUEUE-01)
  2. Migration `0008_kb_documents.sql` creates `kb_documents` with id, kbId (FK cascade), userId, sourceRef, sourceType, status (queued|processing|indexed|failed), chunkCount, errorMessage, createdAt, indexedAt — verifiable in prod schema (KB-QUEUE-03)
  3. Calling `enqueueIngest({kbId, userId, sourceRef, buffer, mimeType})` inserts a `kb_documents` row with `status=queued`, enqueues a BullMQ job, and returns `jobId`; the worker transitions the row to `processing` then `indexed` (or `failed`) with progress events published to `kb:<kbId>:progress` Redis channel (KB-QUEUE-02, KB-QUEUE-04)
  4. A deliberately failing ingest (e.g., malformed PDF buffer) retries up to 3 times with exponential backoff, then the `kb_documents` row lands at `status=failed` with a human-readable `errorMessage` — verified via integration test; no BullMQ DLQ is created (KB-QUEUE-05)
  5. Deleting a `knowledge_bases` row cascades to delete all associated `kb_documents` rows (FK CASCADE verified)
**Plans**: TBD

### Phase 27: REST API + MCP + Slash Command
**Goal**: Every KB operation — list, create, read, update, delete, file upload, URL ingest, document delete, reindex, status poll, SSE progress — is available via authenticated HTTP. Multipart uploads cap at 4MB (Vercel Hobby limit, documented). Read-only KB visibility is also exposed via the Modular9 MCP server and a new `/modular9:knowledge-bases` slash command. All routes use the shared auth helpers from Phase 24.1 and reject the sentinel userId.
**Depends on**: Phase 26 (the upload endpoint calls `enqueueIngest()` from the Phase 26 queue; the SSE endpoint proxies the `kb:<kbId>:progress` channel)
**Requirements**: KB-API-01, KB-API-02, KB-API-03, KB-API-04, KB-API-05, KB-API-06, KB-API-07, KB-API-08, KB-API-09, KB-API-10, KB-API-11, KB-API-12, KB-API-13, KB-API-14
**Success Criteria** (what must be TRUE):
  1. A user can complete a full KB lifecycle via `curl` against the deployed app: `POST /api/knowledge-bases` to create, `POST /api/knowledge-bases/[id]/documents` to upload a PDF (returns `{documentId, status: "queued"}`), `GET /api/knowledge-bases/[id]/documents/[docId]/status` to poll until `indexed`, `GET /api/knowledge-bases/[id]/events` (SSE) to stream progress, `DELETE /api/knowledge-bases/[id]?confirm=true` to cascade-delete — every step returns 2xx and the cascade leaves zero orphan chunks (KB-API-01..06, KB-API-08, KB-API-10, KB-API-11)
  2. URL ingest via `POST /api/knowledge-bases/[id]/documents/url` using the existing Firecrawl connector pattern produces an indexed document; calling `/reindex` on a URL source re-fetches and re-embeds without requiring re-upload (KB-API-07, KB-API-09)
  3. Every KB API route returns 401 for unauthenticated requests and rejects the sentinel userId before any write, using `resolveSessionUserId()` from the Phase 24.1 shared helpers (KB-API-12) — verified with a prod smoke test
  4. The Modular9 MCP server registers `list_knowledge_bases` and `get_knowledge_base` read-only tools discoverable via MCP `tools/list`, and `/modular9:knowledge-bases` slash command in Claude Code returns the caller's knowledge bases from the deployed app (KB-API-13, KB-API-14)
  5. Uploads larger than 4MB are rejected with a clear error message citing the Vercel Hobby body limit, and mime types outside the whitelist (pdf/docx/md/txt) are rejected before enqueueing (KB-API-06)
**Plans:** 11/11 plans complete

Plans:
- [x] 27-01-PLAN.md — Wave 0 test scaffolding (helpers + 13 skeleton test files)
- [x] 27-02-PLAN.md — Schema + ingest signature + migration 0010 [BLOCKING db push]
- [x] 27-03-PLAN.md — Worker patches: RPUSH-alongside-PUBLISH + documentId pass-through
- [x] 27-04-PLAN.md — KB CRUD routes (list/create/detail/patch/delete) + delete singular stubs
- [x] 27-05-PLAN.md — Document file upload + URL ingest routes (Firecrawl + SSRF guard)
- [x] 27-06-PLAN.md — Per-document delete/status/reindex routes
- [x] 27-07-PLAN.md — SSE events route mirroring executions stream pattern
- [x] 27-08-PLAN.md — Auth matrix parametrized across 11 routes (KB-API-12)
- [x] 27-09-PLAN.md — MCP read-only tools + /modular9:knowledge-bases slash command
- [x] 27-10-PLAN.md — UAT [BLOCKING manual] curl/psql/redis-cli evidence capture
- [x] 27-11-PLAN.md — Gap closure: EVIDENCE_1_6 psql proof + dialog endpoint fix (completed 2026-05-13)

### Phase 28: Canvas Integration + Settings UI
**Goal**: Users can manage knowledge bases end-to-end through the UI — create/rename/delete KBs, upload files (drag-drop or picker), ingest URLs, watch live status badges update via SSE, inspect chunks, and drop a KB node onto the canvas wired to a specialist. All UI pages are bootstrapped fresh under `src/app/settings/knowledge-bases/`; the canvas node persists `kbConfig` matching the shape the worker already reads, so no worker changes ship in this phase.
**Depends on**: Phase 27 (every page and component consumes the REST API + SSE endpoints built in Phase 27)
**Requirements**: KB-UI-01, KB-UI-02, KB-UI-03, KB-UI-04, KB-UI-05, KB-UI-06, KB-UI-07, KB-UI-08
**Success Criteria** (what must be TRUE):
  1. A user navigating to `/settings/knowledge-bases` sees their KBs with counts, can create one via modal, and can delete one via a per-row button; navigating to `/settings/knowledge-bases/[id]` shows the document list, an upload area (drag-drop + file picker), a URL input, and a read-only chunk viewer drawer (KB-UI-04, KB-UI-05)
  2. Dragging a `knowledge-base` plugin onto the canvas renders the dedicated KB node component with the connector-style neutral grey badge; the node config panel exposes a KB dropdown (sourced from `/api/knowledge-bases`), `topK` (default 5), `similarityThreshold` (default 0.7), and an optional query-override field; selections persist as `kbConfig: KBRetrievalConfig` on node data (KB-UI-01, KB-UI-02, KB-UI-03)
  3. During an active ingest, the document status badge transitions from `queued` → `processing` → `indexed` (or `failed`) in real time via SSE without a manual refresh (KB-UI-06)
  4. Empty states render correctly for: no KBs on the list page, no documents on the detail page, no chunks in the viewer, no retrieval results when the node is run against an empty KB (KB-UI-07)
  5. The Composer surfaces a new example prompt "Build me a Q&A workflow that answers from my uploaded PDF" (KB-UI-08)
**Plans**: TBD
**UI hint**: yes

### Phase 28.1: SSE Polling Efficiency + Worker Quota Cleanup (INSERTED)

**Status:** Complete (closed 2026-05-13)

**Goal:** Cut Upstash Redis command burn ~95% by ending the structural LRANGE leak from the two SSE polling loops (KB events + executions stream) and the worker heartbeat HSET. Today: LRANGE is climbing at ~14K/hr (~9.4M/month projected) against a 500K/day free-tier cap with the Render worker offline — proving the leak is on the Next.js SSE routes, not the BullMQ worker (already neutralised in Phase 25.1). Two routes get tiered idle backoff (500ms → 2s → 10s → 30s) plus a KB short-circuit when no documents are queued/processing; the worker drops its Redis heartbeat in favour of an HTTP-only liveness check. Promotes BACKLOG Phase 999.6 (Upstash burn) and 999.7 (stale UAT KB cleanup). Out of scope: paid Upstash upgrade, ioredis connection-pool refactor, further BullMQ tuning.
**Requirements**: TBD — inserted hotfix; CONTEXT.md acceptance criteria (Tasks T1–T5) act as the requirement set. See `.planning/phases/28.1-sse-polling-efficiency-worker-quota-cleanup/28.1-CONTEXT.md`.
**Depends on:** Phase 27 (SSE routes shipped) + Phase 28 (KB detail UI consumes the SSE endpoint)
**Success Criteria** (what must be TRUE):
  1. Both SSE routes use tiered `setTimeout`-driven polling instead of `setInterval(POLL_INTERVAL_MS=500)` — schedule: 500ms while events flow → 2s after 5s idle → 10s after 30s idle → 30s after 2min idle (T1)
  2. Both routes preserve existing semantics: `Last-Event-ID` resume replay, terminal-event auto-close (`workflow:complete`/`workflow:failed`/`kb:complete`), 10-minute safety timeout (T1)
  3. `src/app/api/knowledge-bases/[id]/events/route.ts` short-circuits after the IDOR ownership check: if zero `kb_documents` rows match `kbId` AND `status IN ('queued','processing')`, replay any historical list events once via a single `LRANGE`, emit them, then `cleanup()` and close the stream (T2)
  4. `src/workers/execution.worker.ts` no longer creates `heartbeatClient` and no longer writes `modular9:worker:heartbeat`; `HEARTBEAT_KEY`, `heartbeatClient`, and `heartbeatTimer` are removed. `GET /health` returns 200 from HTTP responsiveness alone (process liveness ≡ HTTP responsiveness), and `process.env.NODE_ENV !== 'production'` Redis command counter is migrated off `heartbeatClient` (or removed) (T3)
  5. The 10 production `knowledge_bases` rows with name matching `UAT-Phase26-%` and their cascaded `kb_documents` / chunks are deleted from the prod DB; pre/post `SELECT count(*)` evidence captured in SUMMARY (T4)
  6. Post-deploy verification on prod (T5): Upstash dashboard LRANGE rate drops from ~14K/hr to <1K/hr after opening a KB detail page idle for 5 min; a real ingest still transitions `queued → processing → indexed` badges via SSE; closing & reopening a tab mid-ingest still resumes via `Last-Event-ID` and the badge catches up
  7. Zero functional regression: every existing test passes; no changes to inline-executor.ts or to BullMQ worker config tuned in Phase 25.1
**Plans:** 5/5 plans complete (28.1-04 superseded by 28.1-05)

Plans:
- [x] 28.1-01-PLAN.md — T1 tiered setTimeout backoff in both SSE routes (executions stream + KB events) + test extension (wave 1, autonomous)
- [x] 28.1-02-PLAN.md — T2 KB SSE short-circuit on zero active docs (wave 2, depends on 28.1-01)
- [x] 28.1-03-PLAN.md — T3 worker heartbeat removal + Next.js /api/health rewrite (wave 1, autonomous, parallel with 28.1-01)
- [x] 28.1-04-PLAN.md — T4 + T5 reframed — SQL script delivery; cleanup executed in Plan 28.1-05
- [x] 28.1-05-PLAN.md — T1 execute prod SQL cleanup + T2 SSE retry: 60000 directive + T3 finalize docs (wave 4, autonomous, gap closure)

### Phase 29: Template + Hardening + Launch
**Goal**: The KB feature ships behind a staged feature flag with two discoverable templates that sell the capability, documented rate limits that protect Neon + NIM spend, retrieval observability for tuning, a regression check confirming existing templates are untouched, and a setup guide. Rollout sequence is own-account → 48h dogfood → global flip.
**Depends on**: Phase 28 (templates reference the KB canvas node and settings UI shipped in Phase 28)
**Requirements**: KB-LAUNCH-01, KB-LAUNCH-02, KB-LAUNCH-03, KB-LAUNCH-04, KB-LAUNCH-05, KB-LAUNCH-06, KB-LAUNCH-07
**Success Criteria** (what must be TRUE):
  1. A fresh user can load the "Knowledge Q&A Assistant" template, upload a document, run the workflow, and receive a grounded answer citing content from the uploaded file without reading any docs; the "Research with Memory" template (chat → Firecrawl → KB → Specialist) completes end-to-end (KB-LAUNCH-01, KB-LAUNCH-02)
  2. A user exceeding 20 uploads in a rolling hour or 100 ingests in a rolling day is rejected with HTTP 429 and a clear rate-limit message; counters are per-user (KB-LAUNCH-03)
  3. Every `retrieveKnowledgeContext()` call writes a log line with `kbId, topK, chunksReturned, durationMs` — verifiable in the worker logs and usable for threshold tuning (KB-LAUNCH-04)
  4. A regression run of every pre-existing template completes unchanged — the KB branch in `execution.worker.ts` fires only when `pluginId === "knowledge-base"`, confirmed by log inspection and per-template UAT (KB-LAUNCH-05)
  5. With `ENABLE_KNOWLEDGE_BASE=false`, the `/settings/knowledge-bases` pages return 404, the `/api/knowledge-bases*` routes return 404, and the `knowledge-base` plugin is hidden from the sidebar; flipping the flag to `true` surfaces the full experience — staged rollout sequence (own account → 48h dogfood → global) is documented in `docs/knowledge-base.md` with the README "Knowledge Base" section published (KB-LAUNCH-06, KB-LAUNCH-07)
**Plans**: 7 plans

Plans:
- [x] 29-01-PLAN.md — Feature-flag helper (`isKnowledgeBaseEnabled()`) + worker/inline-executor gates (KB-LAUNCH-06, D-16/D-18/D-19, wave 1)
- [x] 29-02-PLAN.md — Observability log (`event:"kb.retrieve"`) inside `retrieveKnowledgeContext()` (KB-LAUNCH-04, D-20..D-23, wave 1)
- [x] 29-03-PLAN.md — Rate-limit helper + upload/url-ingest route enforcement (KB-LAUNCH-03, D-09..D-15, wave 1)
- [x] 29-04-PLAN.md — Feature-flag enforcement on 9 API routes + 2 RSC pages + 3 plugin consumers + 2 MCP tools (KB-LAUNCH-06, D-17.1..D-17.6, wave 2, depends on 29-01)
- [x] 29-05-PLAN.md — Two new templates (Q&A Assistant, Research with Memory) + `knowledgeBaseNode()` helper + `getEnabledTemplates()` filter + KB node empty-state banner (KB-LAUNCH-01/02, D-17.4 templates filter, D-01..D-08, wave 2, depends on 29-01)
- [x] 29-06-PLAN.md — `docs/knowledge-base.md` setup guide + README "Knowledge Base (RAG)" expansion (KB-LAUNCH-07, D-29/D-30, wave 3, depends on 29-03/04/05)
- [ ] 29-07-PLAN.md — `29-ROLLOUT-RUNBOOK.md` + `29-UAT.md` evidence ledger + human-verify checkpoint for staged rollout (KB-LAUNCH-03/04/05/06, D-24..D-28, wave 3, autonomous:false, depends on all)
**Autonomous**: Partial — Plans 01–06 are autonomous code/doc work; Plan 07 includes the human-verify checkpoint that captures the staged-rollout EVIDENCE_1..EVIDENCE_6 against deployed prod.

### Phase 31: Workflow-Level Summary (v1.6)
**Goal**: After every workflow DAG reaches `complete`, a 3-5 sentence plain-English summary is generated from all node outputs and persisted to `execution_history.summary`. The Output tab in the Execution Monitor renders it as a top card (hidden when NULL). Summary generation is non-blocking — failures leave `summary=NULL`, workflow status stays `complete`, UI hides the card silently.
**Depends on**: Nothing (v1.6 standalone; unrelated to v1.5 KB work)
**Requirements**: WFS-01, WFS-02, WFS-03, WFS-04, WFS-05 (captured in CONTEXT.md as locked decisions — this phase uses PRD-style requirements from the user's spec)
**Success Criteria** (what must be TRUE):
  1. Migration `0008_execution_summary.sql` adds `summary text`, `summary_generated_at timestamp`, `summary_tokens integer` columns (all nullable) to `execution_history` — verifiable via `\d execution_history` (WFS-01)
  2. `DEFAULT_SUMMARIZER_MODEL = "meta/llama-3.3-70b-instruct"` is exported from `src/lib/execution/default-model.ts` and imported by the worker — no hardcoded model strings elsewhere (WFS-02)
  3. After any workflow DAG flips to `complete`, the worker collects ALL node outputs from `node_logs` (truncated to 4000 chars each), calls NVIDIA summarizer with max_tokens=400 and 3-5 sentence system prompt, writes `summary`, `summary_generated_at`, `summary_tokens` to `execution_history`, and emits a `workflow:summary` SSE event — verified against a real workflow run (WFS-03)
  4. Summary generation failure (LLM error, missing credential, timeout) does NOT fail the workflow: status stays `complete`, error is logged server-side, `summary` remains NULL, and no `workflow:summary` SSE event is emitted (WFS-04)
  5. The Execution Monitor Output tab renders a "Workflow Summary" card at the TOP (before any node output card) when `summary` is non-NULL; when NULL, the card is completely absent (no "No summary available" placeholder). Card uses subtle accent border matching existing card style (WFS-05)
  6. E2E verification on existing "Cathy — Medical Communications" workflow against the deployed app: trigger a run → poll `/api/executions/[runId]` until `status="complete"` → confirm `summary` populated → confirm top card visible in browser
**Plans**: TBD (target: 4 plans)

Plans:
- [ ] 31-01-PLAN.md — Migration 0008 + `DEFAULT_SUMMARIZER_MODEL` constant export (WFS-01, WFS-02)
- [ ] 31-02-PLAN.md — Worker summarizer (collection + LLM call + DB write + SSE emit + failure path) (WFS-03, WFS-04)
- [ ] 31-03-PLAN.md — API payload + Execution Monitor top card (WFS-05)
- [ ] 31-04-PLAN.md — E2E verification on deployed app (Cathy workflow round-trip)

**Autonomous**: Partial — Plans 01-03 are autonomous code work; Plan 04 requires a deployed env + real workflow run (user triggers + verifies).
**UI hint**: yes

### Phase 30: @logic-md/mcp npm Publish (PARALLEL TRACK)
**Goal**: `@logic-md/mcp` is installable as a first-class npm package, invokable via `npx @logic-md/mcp`, with documented setup examples for the three target MCP hosts (Claude Desktop, Cursor, Windsurf). This is the deferred Phase 20 from v1.3; it carries no runtime dependency on v1.5 core work, runs in parallel, and does NOT block v1.5 closure.
**Depends on**: Nothing (parallel to Phases 25-29)
**Requirements**: PUB-01, PUB-02, PUB-03, PUB-04
**Success Criteria** (what must be TRUE):
  1. `npm view @logic-md/mcp` returns a published version with a `bin` entry, and `npx @logic-md/mcp` launches the MCP server successfully against a test LOGIC.md file in a clean directory outside the monorepo (PUB-01)
  2. `packages/logic-md-mcp/README.md` contains a copy-pasteable Claude Desktop `mcpServers` config example that a user can drop into `claude_desktop_config.json` and have it work on first launch (PUB-02)
  3. `packages/logic-md-mcp/README.md` contains a copy-pasteable Cursor config example using `npx @logic-md/mcp` (PUB-03)
  4. `packages/logic-md-mcp/README.md` contains a copy-pasteable Windsurf config example using `npx @logic-md/mcp` (PUB-04)
**Plans**: TBD
**Parallel**: Yes — runs in parallel with any of Phases 25-29; not a dependency of any v1.5 core phase. May be executed at any point during the milestone.

### Phase 32: Design-Systems Skill Pack (awesome-design-md + Stitch SDK)
**Goal**: Add 31 DESIGN.md skills (sourced from VoltAgent/awesome-design-md, MIT) plus a Stitch AI SDK skill to the custom skill modifier stack at `src/lib/custom-skills.ts`. Skills are stackable on design/frontend/media/UI/UX specialists across WebDevPack, MediaPack, CreatorPack, and design-adjacent plugins. Applicability is programmatic via a keyword-matching helper so new design-adjacent plugins auto-qualify. Picker UI groups new skills under "Design Systems" and "Google Stitch" category headers.
**Depends on**: Nothing (v1.6 standalone; no runtime dependency on v1.5 KB work or Phase 31)
**Requirements**: DSP-01, DSP-02, DSP-03, DSP-04, DSP-05, DSP-06 (to be captured in CONTEXT.md during /gsd-plan-phase)
**Success Criteria** (what must be TRUE):
  1. A user can add a "Stripe DESIGN.md" skill (or any of the 31) to a Frontend Developer node and the node produces Stripe-styled output — the skill's modifier text is injected into the prompt stack at execution time (DSP-01)
  2. Multiple DESIGN.md skills can be stacked on the same node (e.g. "Stripe colors + Linear layout") and each appears in the composed prompt in user-defined order (DSP-02)
  3. The Stitch AI SDK skill, when stacked on a specialist upstream of the Stitch connector, measurably improves the spec/prompt quality handed to Stitch — verifiable by a before/after prompt diff showing Stitch-idiomatic structure (DSP-03)
  4. A new plugin added to a design-adjacent pack (id or label containing "design", "ui", "ux", "visual", "frontend", "media", "thumbnail", "web") automatically qualifies for these skills via a helper like `getDesignRelatedPluginIds()` — no manual pluginIds edit required (DSP-04)
  5. MIT attribution is preserved: `src/lib/plugins/skills/design-md/README.md` (or equivalent) contains source attribution + license text per the upstream repo (DSP-05)
  6. The custom skill picker groups new entries under "Design Systems" and "Google Stitch" category headers; existing ungrouped skills still render correctly (DSP-06)
**Plans**: TBD (target: 3-4 plans — fetch script + skill registry entries + pluginIds helper + picker UI grouping; can be broken finer during planning)
**Parallel**: Yes — no dependency on Phases 25-31; may run in parallel.
**UI hint**: yes

### Phase 32.1: Server-Only DESIGN_MD Strings (bundle-size follow-up)
**Goal**: Move the 534 KB of `DESIGN_MD` modifier prompt strings out of the client bundle by introducing a server-only export path, without modifying `src/lib/execution/agent-runner.ts` (preserves DSP-D3 boundary from Phase 32). Current state: `src/lib/custom-skills.ts` is imported by `'use client'` components (`custom-skill-selector.tsx`, `specialist-node.tsx`) for metadata (id, label, description, category, pluginIds), which drags the full `modifierPrompt` bodies into the client bundle.
**Depends on**: Phase 32 (this phase adopted the bundle-size carveout the user explicitly deferred to 32.1)
**Requirements**: DSP-BUN-01, DSP-BUN-02, DSP-BUN-03 (to be captured in CONTEXT.md during /gsd-plan-phase)
**Success Criteria** (what must be TRUE):
  1. Production client bundle delta attributable to Phase 32 design-md/Stitch skills is ≤ 50 KB (verifiable via `pnpm build` output comparison pre/post Phase 32.1) — DSP-BUN-01
  2. `custom-skills.ts` (or a new `custom-skills-metadata.ts`) exports the skill *metadata* (id/label/description/category/pluginIds) without ever importing `DESIGN_MD` content — client bundle contains metadata only (DSP-BUN-02)
  3. `modifierPrompt` content is resolved at execution time via a separate server-only module (e.g. `custom-skills.server.ts` or `getModifierPrompt(skillId)` server action) that runs inside the worker / server route, never bundled for the client. `src/lib/execution/agent-runner.ts` is NOT modified (DSP-D3 boundary preserved) (DSP-BUN-03)
**Plans**: 2 plans
Plans:
- [x] 32.1-01-PLAN.md — Install server-only + create custom-skills.server.ts + strip modifierPrompt from client registry + update agent-runner.ts import (DSP-BUN-02, DSP-BUN-03, autonomous:false — includes DSP-BUN-D5 human-verify checkpoint for agent-runner.ts one-line change)
- [x] 32.1-02-PLAN.md — Bundle delta verification (pnpm build ≤ 50 KB gate) + localhost UAT runtime equivalence for Stripe/Linear/Stitch stacks (DSP-BUN-01, DSP-BUN-03, autonomous:false)
**Parallel**: Possible (no runtime dep on other v1.6 phases) but should land before Phase 32 design-md skills see broad user-facing rollout to avoid perf regression.
**UI hint**: no (no visible UI changes)

### Phase 33: Composer Catalog & Skill-Aware DAG Generation (INSERTED)
**Goal**: Fix Composer (workflow builder LLM in `src/actions/agent.ts`) so it produces correct specialist nodes with skill stacks. Currently the LLM receives only plugin.json skill slugs, never the 80+ custom skills (incl. all 32 Phase 32 design-md skills); the node output schema lacks `activeCustomSkills`; and the system prompt has no plugin-selection heuristics. Result: prompts like "Build a hero section for a fintech landing page" produce a single Artifacts Builder node with no skills, instead of Frontend Developer + Stripe/Linear DESIGN.md skills stacked. Pre-existing architectural gap exposed by Phase 32 — flagship use case (design-md skills for UI) is currently unsupported by Composer. Reference: `.planning/debug/composer-wrong-workflow-generation.md`.
**Depends on**: Phase 32 (custom skills exist), Phase 32.1 (server-only metadata path stable)
**Requirements**: COMP-CAT-01..04 (to be captured in CONTEXT.md during /gsd-plan-phase)
**Success Criteria** (what must be TRUE):
  1. Composer system prompt dynamically includes the full custom-skills catalog (id, label, description, applicable plugin ids) at request time — no hardcoded snapshot (COMP-CAT-01)
  2. Node output schema in the Composer prompt includes `activeCustomSkills: string[]` so the LLM can express skill stacks the canvas can render (COMP-CAT-02)
  3. Composer system prompt includes principle-based plugin-selection heuristics (e.g. UI/component/landing-page work → frontend specialists; brand-styled UI → stack `design-md-{brand}`) — not a brittle keyword-to-plugin lookup table (COMP-CAT-03)
  4. `compressedNodes()` in `src/components/canvas/agent-chat-input.tsx` preserves `activeCustomSkills` so refinement mode can see and modify existing skill stacks (COMP-CAT-04)
  5. UAT: All 3 fintech/blog/youtube sample prompts produce semantically correct workflows AND a baseline regression prompt still produces the same correct workflow it did before this phase
**Plans**: 3 plans

Plans:
- [x] 33-01-PLAN.md — Server-side: catalog injection + schema extension + selection heuristics + CompressedNode interface + observability log (`src/actions/agent.ts`) — COMP-CAT-01, COMP-CAT-02 (server half), COMP-CAT-03
- [x] 33-02-PLAN.md — Client-side: compressedNodes preserves activeCustomSkills + sanitization defaults (`src/components/canvas/agent-chat-input.tsx`) — COMP-CAT-02 (client half), COMP-CAT-04
- [x] 33-03-PLAN.md — UAT: 3 sample prompts + 1 baseline regression captured verbatim from live Composer + human verdict (autonomous:false)
**Parallel**: No — blocks user-facing Composer flow; should land before any further v1.5 phase execution per user priority ("highest priority before any new phase work")
**UI hint**: no — Composer LLM behavior change only; no visible UI/component changes

## Progress

**Execution Order:**
Phases 25 → 26 → 27 → 28 → 29 execute in strict linear order. Phase 30 (parallel) may run at any time; it is not a dependency of any v1.5 core phase and does not block v1.5 closure.

| Phase | Milestone | Plans | Status | Completed |
|-------|-----------|-------|--------|-----------|
| 1-6 | v1.0 | 31/31 | Complete | 2026-02-26 -> 2026-03-01 |
| 7 | M2 | 1/1 | Complete | 2026-03-04 |
| 8-11 | v1.1 | 9/9 | Complete | 2026-04-02 -> 2026-04-03 |
| 12-16 | v1.2 | 13/13 | Complete | 2026-04-03 -> 2026-04-04 |
| 17 | v1.3 | 2/2 | Complete | 2026-04-04 |
| 18 | v1.3 | 3/3 | Complete | 2026-04-04 |
| 19 | v1.3 | 3/3 | Complete | 2026-04-05 |
| 20 | v1.3 | 0/0 | Absorbed into v1.5 Phase 30 | -- |
| 21 | v1.3 | 5/5 | Complete | 2026-04-14 |
| 22 | v1.4 | 3/3 | Complete | 2026-04-16 |
| 23 | v1.4 | 3/3 | Complete | 2026-04-16 |
| 24 | v1.4 | 1/1 | Complete | 2026-04-17 |
| 24.1 | v1.4 | 3/3 | Complete | 2026-04-17 |
| 25 | v1.5 | 6/6 | Complete   | 2026-04-19 |
| 26 | v1.5 | 3/3 | Complete    | 2026-05-07 |
| 27 | v1.5 | 11/11 | Complete    | 2026-05-13 |
| 28 | v1.5 | 6/6 | Complete   | 2026-05-11 |
| 29 | v1.5 | 6/7 | In Progress|  |
| 30 (parallel) | v1.5 | 0/TBD | Not started | -- |
| 31 | v1.6 | 0/4 | Planned | -- |
| 32 | v1.6 | 4/4 | Complete    | 2026-04-24 |
| 32.1 | v1.6 | 2/2 | Complete    | 2026-04-24 |
| 33 | v1.6 | 3/3 | Complete    | 2026-05-05 |

---

## Backlog

Backlog items live outside the active phase sequence (999.x numbering). Promote with `/gsd:review-backlog` when ready.

### Phase 999.1: Composer escalation hint on conversational replies (BACKLOG)
**Goal:** When the Composer responds conversationally to a one-shot prompt (e.g. "Translate this paragraph to French" with no paragraph attached), append an escalation hint — "Want me to build a workflow for this?" — so users have an explicit on-ramp from chat-style replies into DAG creation. Surfaced by Phase 33 UAT prompt #4 (`.planning/phases/33-composer-catalog-skill-aware-dag/UAT-RESULTS.md` "Open items" #1).
**Requirements:** TBD
**Plans:** 6/7 plans executed

Plans:
- [ ] TBD (promote with /gsd:review-backlog when ready)

### Phase 999.2: "AI response formatting error." prefix on conversational replies (BACKLOG)
**Goal:** Cosmetic fit-and-finish. When the Composer LLM returns an intentional conversational reply (no `changes` object), the response wrapper prepends "AI response formatting error." which reads as a bug even though the reply itself is correct. Adjust response normalization in `src/actions/agent.ts` to distinguish "intentional conversation, no DAG" from "schema parse failure" and only emit the error label in the latter case. Surfaced by Phase 33 UAT prompt #4 (`.planning/phases/33-composer-catalog-skill-aware-dag/UAT-RESULTS.md` "Open items" #2).
**Requirements:** TBD
**Plans:** 0 plans

Plans:
- [ ] TBD (promote with /gsd:review-backlog when ready)

### Phase 999.3: Sync awesome-design-md repo to upstream 70+ entries (BACKLOG)
**Goal:** Phase 32 shipped 31 design-md custom skills; the upstream getdesign.md / awesome-design-md repo has grown to 70+ entries including new fintech (Revolut, Coinbase, Mastercard), automotive (BMW, Tesla, Ferrari), and retail (Airbnb, Shopify, Spotify) brands the Composer cannot currently stack. Build a refresh script + `pnpm refresh:design-md` task that pulls the upstream repo, regenerates `design-md-*` entries in CUSTOM_SKILLS, and produces a diff for human review before commit. Bonus: track Composer system-prompt size growth (currently 70873 bytes per D-11) and trigger category-summarized injection (already noted as deferred in 33-CONTEXT.md "Smarter token budgeting") if token pressure appears.
**Requirements:** TBD
**Plans:** 0 plans

Plans:
- [ ] TBD (promote with /gsd:review-backlog when ready)

### Phase 999.4: BullMQ + Upstash worker connection stability (BACKLOG)
**Goal:** Phase 26 UAT surfaced ETIMEDOUT and stall behavior under heavy retry traffic against Upstash Redis. The kb-ingest + workflow-executions Worker config currently uses `drainDelay: 60` (60s — vs BullMQ default of 5s) which forces unusually long-lived BLPOP-style blocking commands. On Upstash, these long blocks are correlated with `connect ETIMEDOUT` / `read ETIMEDOUT` errors and 28-second job pickup delays. Symptoms observed during Phase 26 Test 3: handler entered, set status=processing, then never completed terminal failure handling — kb_documents row stuck at `processing` until BullMQ stalled-job recovery (5 min). Investigation/fix candidates: lower `drainDelay` to 5–10s (matches BullMQ default), add `enableOfflineQueue: false` to BullMQ Redis connection, set ioredis `pingInterval` keepalive, and verify Upstash idle-timeout policy. Validate with extended UAT cycles. Not blocking — Phase 26 functionality is correct, this is operational hardening.
**Requirements:** TBD
**Plans:** 0 plans

Plans:
- [ ] TBD (promote with /gsd:review-backlog when ready)

### Phase 999.5: KB doc-count discrepancy between list card and detail page (BACKLOG)
**Goal:** Phase 28 UAT (2026-05-11) surfaced a counting divergence: the KB card on `/settings/knowledge-bases` shows e.g. "3 docs · 21 chunks" but the corresponding `/settings/knowledge-bases/[id]` page shows "Documents (1)" with 7 chunks. Likely cause: the list helper (`src/lib/knowledge-base/list.ts`) counts all rows including `status=failed` docs, while the detail helper (`src/lib/knowledge-base/detail.ts`) filters them out (or vice versa). Either way the two queries must agree on what "counts as a document". Investigation: read both helpers, identify the filter divergence, choose the correct invariant (probably: card and detail both show non-failed docs by default, with a `?include_failed=true` opt-in). Cross-phase issue — Phase 27 owns list, Phase 28 owns detail.
**Requirements:** TBD
**Plans:** 0 plans

Plans:
- [ ] TBD (promote with /gsd:review-backlog when ready)

### Phase 999.6: Intermittent 503s on RSC prefetches in production (BACKLOG → PROMOTED to 28.1)
**Status:** Re-scoped and promoted into Phase 28.1 on 2026-05-13 — Upstash dashboard pinned the root cause as LRANGE burn from the two SSE polling loops, not Render service capacity. RSC 503s are a downstream symptom of the same quota exhaustion.
**Requirements:** TBD
**Plans:** 0 plans

Plans:
- [x] Promoted to Phase 28.1 (T1 tiered backoff + T2 KB short-circuit + T3 heartbeat drop)

### Phase 999.7: Clean up stale UAT-Phase26-* KBs from production DB (BACKLOG → PROMOTED to 28.1)
**Status:** Promoted into Phase 28.1 on 2026-05-13 as task T4 — bundled with the SSE quota fix to shrink RSC payload + LIST query surface in the same deploy.
**Requirements:** TBD
**Plans:** 0 plans

Plans:
- [x] Promoted to Phase 28.1 (T4 UAT-Phase26-* cleanup)

---
*Last updated: 2026-05-13 — Phase 28.1 inserted (SSE polling efficiency + worker quota cleanup). Promotes backlog 999.6 + 999.7 after Upstash dashboard pinned LRANGE in SSE routes as the structural source of command-burn.*
