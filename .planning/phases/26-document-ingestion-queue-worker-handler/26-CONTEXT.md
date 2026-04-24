# Phase 26: Document Ingestion Queue + Worker Handler - Context

**Gathered:** 2026-04-24
**Status:** Ready for planning
**Source:** PRD Express Path (ROADMAP.md Phase 26 entry + v1.5 non-negotiables + Phase 25 engine inspection)

<domain>
## Phase Boundary

Build the document ingestion pipeline on top of Phase 25's `ingestDocument()` engine:
1. **New `kb-ingest` BullMQ queue** alongside existing `workflow-executions` queue on the same Redis.
2. **New `kb_documents` table** tracking per-document status (`queued → processing → indexed | failed`), chunk count, error message, and FK cascade from `knowledge_bases`.
3. **Producer function `enqueueIngest()`** — inserts `kb_documents` row + enqueues BullMQ job atomically.
4. **Worker handler** — runs alongside the existing workflow worker in the same process, calls Phase 25's `ingestDocument(params)`, transitions status, publishes progress events to Redis pub/sub `kb:<kbId>:progress` channel (for Phase 27 SSE).
5. **Retry strategy** — up to 3 attempts with exponential backoff on transient failures; terminal failures land as `status='failed'` with human-readable `errorMessage`. **NO BullMQ DLQ** (locked decision).

Phase 27 consumes the Redis progress channel to stream SSE to users. Phase 26 does NOT build the SSE endpoint — only publishes the events.

</domain>

<decisions>
## Implementation Decisions

### Queue + worker (LOCKED — from ROADMAP Success Criteria + v1.5 non-negotiables)
- KB-Q-D1 Queue name: `kb-ingest`. Same Redis instance as `workflow-executions`. Keep them on separate BullMQ queues (not a discriminator on a single queue — cleaner concurrency + observability per v1.5 Roadmap note).
- KB-Q-D2 Worker process stays **single** (`src/workers/execution.worker.ts`) but instantiates **two `Worker` instances** — one for `workflow-executions`, one for `kb-ingest`. Both share the HTTP health server, both share the Redis/DB connection lifecycle. (KB-QUEUE-01)
- KB-Q-D3 No BullMQ DLQ. Failed ingests stay in `kb_documents` with `status='failed'` + `errorMessage`, visible via the API/UI from Phase 27+.
- KB-Q-D4 Retry: `attempts: 3`, `backoff: { type: 'exponential', delay: 2000 }` (BullMQ standard). Terminal failure after 3 attempts → `kb_documents.status='failed'`.

### Schema (LOCKED — from ROADMAP KB-QUEUE-03)
- KB-Q-D5 Table name: `kb_documents`.
- KB-Q-D6 Columns (all required unless noted):
  - `id` — uuid, primary key
  - `kb_id` — uuid, FK to `knowledge_bases(id)` with **ON DELETE CASCADE** (KB-QUEUE success criterion 5)
  - `user_id` — uuid, FK to `users(id)` (or whatever the existing user FK pattern is in this codebase — match existing convention)
  - `source_ref` — text (e.g. filename, URL, or opaque ref)
  - `source_type` — text (e.g. 'pdf', 'docx', 'txt', 'url') — enum is fine but text with check constraint matches existing codebase style
  - `status` — text with CHECK constraint in `('queued', 'processing', 'indexed', 'failed')`
  - `chunk_count` — integer, nullable (populated once `indexed`)
  - `error_message` — text, nullable (populated on `failed`)
  - `created_at` — timestamp with default `now()`
  - `indexed_at` — timestamp, nullable (populated on transition to `indexed`)
- KB-Q-D7 **Migration filename:** **NOT `0008_kb_documents.sql`** as ROADMAP says — `0008_sloppy_morg.sql` is already taken by Phase 31's execution_history summary columns. Use the **next available number** (likely `0009_kb_documents.sql`, planner confirms via `ls drizzle/migrations/`).
- KB-Q-D8 Drizzle schema file: add to `src/lib/db/schema.ts` (or wherever the existing KB tables live — match the `knowledge_bases` pattern from Phase 25). Export a `kbDocuments` pgTable + associated types.

### Producer API (LOCKED)
- KB-Q-D9 `enqueueIngest(params: { kbId: string; userId: string; sourceRef: string; buffer: Buffer; mimeType: string }): Promise<{ jobId: string; documentId: string }>`.
- KB-Q-D10 Inside the producer:
  1. INSERT row into `kb_documents` with `status='queued'` — returns `documentId`.
  2. `queue.add('ingest', { documentId, kbId, userId, sourceRef, buffer, mimeType })` — returns BullMQ `jobId`.
  3. Return both IDs to the caller. (The API route in Phase 27 will use `jobId` for immediate status lookup and `documentId` for the user-visible tracking ID.)
- KB-Q-D11 Buffer handling: BullMQ serializes job data via JSON, so `Buffer` must be base64-encoded before queueing and decoded inside the worker. OR (planner's call): store the buffer in a transient location (e.g. Vercel Blob with `private: true`, TTL short) and pass only the blob URL in the job payload. **Recommendation:** inline base64 for v1.5 — simpler, acceptable for ≤4MB payloads (v1.5 Hobby cap).

### Worker handler (LOCKED)
- KB-Q-D12 Handler signature: `async (job: Job) => void` attached to the `kb-ingest` `Worker`.
- KB-Q-D13 Handler flow:
  1. Parse job.data → `{ documentId, kbId, userId, sourceRef, buffer (base64), mimeType }`
  2. UPDATE `kb_documents SET status='processing'` WHERE id = documentId
  3. Publish `{ type: 'processing', documentId }` to Redis channel `kb:<kbId>:progress`
  4. Decode buffer, call `ingestDocument({ kbId, userId, sourceRef, buffer: Buffer.from(data, 'base64'), mimeType })` (Phase 25's function)
  5. On success: UPDATE `kb_documents SET status='indexed', chunk_count=result.chunksAdded, indexed_at=now()` WHERE id = documentId
  6. Publish `{ type: 'indexed', documentId, chunkCount }` to Redis channel
  7. On throw: let BullMQ retry (up to 3 attempts per KB-Q-D4). On terminal throw (attempt 3 exhausted), BullMQ's `failed` event fires → separate handler UPDATEs `kb_documents SET status='failed', error_message=err.message` + publishes `{ type: 'failed', documentId, error }`.
- KB-Q-D14 Error messages must be **human-readable** (KB-QUEUE-05). Wrap Phase 25's thrown errors into friendly messages (e.g. "Unsupported file type: x-unknown" instead of raw stack).

### Progress event shape (LOCKED — consumed by Phase 27 SSE)
- KB-Q-D15 Redis channel: `kb:<kbId>:progress` (not per-document — UI will filter by documentId client-side).
- KB-Q-D16 Event payload (JSON):
  ```ts
  type KBProgressEvent =
    | { type: 'queued'; documentId: string; sourceRef: string }
    | { type: 'processing'; documentId: string }
    | { type: 'indexed'; documentId: string; chunkCount: number }
    | { type: 'failed'; documentId: string; error: string }
  ```
- KB-Q-D17 Publish via the existing Redis publisher client (already available from Phase 11 execution trace work — reuse, don't re-create).

### Integration with Phase 25 (LOCKED)
- KB-Q-D18 Worker calls `ingestDocument(params)` from `src/lib/knowledge-base/ingest.ts` — signature already fixed in Phase 25:
  ```
  ingestDocument({ kbId, userId, sourceRef, buffer, mimeType }): Promise<{ chunksAdded: number }>
  ```
- KB-Q-D19 Do NOT modify `ingestDocument()` in Phase 26 — it's the Phase 25 engine.

### Out of scope (LOCKED)
- KB-Q-D20 API routes (`/api/knowledge-bases/*`) — Phase 27.
- KB-Q-D21 SSE endpoint for progress — Phase 27.
- KB-Q-D22 Upload handling / multipart parsing — Phase 27.
- KB-Q-D23 Canvas KB node / Settings UI — Phase 28.
- KB-Q-D24 `ENABLE_KNOWLEDGE_BASE` feature flag gating at API/UI layer — Phase 29.
- KB-Q-D25 BullMQ DLQ / separate failure queue.
- KB-Q-D26 URL ingest / Firecrawl integration — Phase 27.

### Claude's Discretion
- Exact Drizzle schema syntax (pgTable definition, types, index choices).
- Whether to include an index on `(kb_id, status)` or `(user_id, created_at)` for future API query patterns. Recommend: at least `kb_id` (already covered by FK) + `(kb_id, status)` composite for likely filter paths.
- Buffer base64 overhead acceptable vs blob transient storage — planner picks given v1.5's 4MB cap.
- Exact retry backoff tuning (2s/4s/8s is fine; can adjust).
- Whether the worker spins up a second `QueueEvents` listener to attach the `failed` handler separately from the `Worker` instance, or uses `Worker.on('failed', ...)`. Either works.
- Integration test shape — Phase 25 has unit tests; Phase 26 needs at least one end-to-end test that runs against a test Redis + test Postgres (or mocks both).

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase 25 engine (must-read)
- `src/lib/knowledge-base/ingest.ts` — `ingestDocument()` signature + behavior; Phase 26 is a thin wrapper around this.
- `src/lib/knowledge-base/embeddings.ts`, `chunker.ts` — referenced only through `ingestDocument()`.
- `.planning/phases/25-embedding-ingestion-engine-alignment/25-05-SUMMARY.md` — final Phase 25 outcomes (check what shipped vs what was deferred).

### Existing worker + queue patterns (must-read)
- `src/workers/execution.worker.ts` — worker entry point; Phase 26 adds a second `Worker` here. Note existing patterns for Redis clients, HTTP health server, graceful shutdown.
- `src/lib/queue/*` or wherever the `workflow-executions` queue is defined — mirror that pattern for `kb-ingest`.
- Redis pub/sub usage in the existing worker (progress events for workflow runs) — reuse the publisher client.

### DB / migrations
- `drizzle/migrations/` — check last migration number; `0008_sloppy_morg.sql` already exists (Phase 31), so Phase 26 uses `0009_*`.
- `src/lib/db/schema.ts` (or wherever schema lives) — existing `knowledge_bases` table is where `kb_documents` FKs to.
- Phase 25's `0007_kb_dim_1024.sql` for reference of the KB schema shape.

### Project conventions
- `./CLAUDE.md` — commit+push after every change; NEVER declare PASS on unit tests alone; schema-push gate will fire (Phase 26 modifies schema files).

### v1.5 Roadmap non-negotiables (already locked in ROADMAP milestone section)
- Separate `kb-ingest` BullMQ queue (not a workflow-executions discriminator).
- No BullMQ DLQ.
- Vercel Hobby 4MB cap — Phase 26 doesn't enforce but `enqueueIngest()` contract assumes Buffer fits.

</canonical_refs>

<specifics>
## Specific Ideas

- Migration file **must be `0009_kb_documents.sql`** (or next after that), not `0008` — ROADMAP is stale on this point.
- `kb:<kbId>:progress` channel name confirmed by ROADMAP — use exactly this.
- Retry attempts: `3`. Backoff: exponential starting at `2000ms`.
- Queue name string: `'kb-ingest'` (hyphen, not underscore — consistency with `workflow-executions`).
- Progress event types (4 values): `queued | processing | indexed | failed`.

</specifics>

<deferred>
## Deferred Ideas

- BullMQ DLQ — explicit out-of-scope, locked.
- URL ingest / Firecrawl — Phase 27.
- SSE endpoint / API routes — Phase 27.
- Canvas + Settings UI — Phase 28.
- Rate limiting / observability / staged rollout — Phase 29.
- Blob-based buffer transport (vs inline base64) — planner may revisit but default is inline.

</deferred>

---

*Phase: 26-document-ingestion-queue-worker-handler*
*Context gathered: 2026-04-24 via PRD Express Path (ROADMAP entry + Phase 25 inspection)*
