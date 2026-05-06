---
phase: 26-document-ingestion-queue-worker-handler
plan: 03
subsystem: knowledge-base / queue-worker
tags: [bullmq, worker, kb-ingest, ingestDocument, idempotency, UnrecoverableError, redis-pubsub, drizzle]

# Dependency graph
requires:
  - phase: 26-01
    provides: kbDocuments + knowledgeChunks Drizzle schema + 0009 migration applied
  - phase: 26-02
    provides: KBIngestJobData/KBProgressEvent/kbProgressChannel + getIngestQueue + enqueueIngest producer
  - phase: 25
    provides: ingestDocument({kbId,userId,sourceRef,buffer,mimeType}) → {chunksAdded} (UNCHANGED — KB-Q-D19 boundary)
provides:
  - kbIngestWorker BullMQ Worker bound to "kb-ingest" queue (concurrency 3)
  - kbIngestWorker.on('failed') terminal-failure handler that updates kb_documents + publishes Redis event
  - publishKBProgress() / humanizeIngestError() / isTerminalIngestError() helpers
  - shutdown() extended to close both workers
  - 'queued' Redis event published worker-side (deferred from producer per Plan 26-02 handoff)
affects:
  - 27 SSE endpoint subscribes to kb:<kbId>:progress and consumes processing/indexed/failed events
  - 28 Settings UI surfaces kb_documents rows with errorMessage on failed status

# Tech tracking
tech-stack:
  added: []  # bullmq, drizzle-orm, ioredis already present
  patterns:
    - "Second BullMQ Worker in same process — module-scope instance alongside main worker, sharing HTTP health server + Redis connection config"
    - "UnrecoverableError pattern for terminal classification — skip remaining retry budget when error is not retryable"
    - "Pre-delete chunks on retry to guard ingestDocument() non-idempotency without modifying the Phase 25 engine"
    - "Per-call short-lived Redis pub client for KB progress (avoids reusing heartbeat-only long-lived client)"

key-files:
  created: []
  modified:
    - src/workers/execution.worker.ts

key-decisions:
  - "queued event published worker-side at attempt 0 (not from enqueueIngest) — keeps ioredis out of the Next.js serverless API layer per Plan 26-02 handoff + RESEARCH Open Question #3"
  - "Idempotency guard implemented as pre-DELETE on knowledge_chunks WHERE knowledgeBaseId=kbId AND metadata->>'source'=sourceRef when job.attemptsMade > 0 — does NOT modify ingestDocument() (KB-Q-D19 boundary)"
  - "Terminal vs transient classification: MissingCredentialError, CredentialDecryptionError, DocumentExtractionError, IDOR Error('Knowledge base not found or not owned by user') -> UnrecoverableError; everything else (NIM 429, DB connectivity) rethrown as-is"
  - "Counter drift on crash-recovery cycles is an explicit accepted tradeoff: pre-delete clears chunks but does NOT decrement knowledge_bases.chunkCount/documentCount. An audit endpoint (deferred to v1.6) will reconcile."
  - "kbIngestWorker concurrency = 3 (vs 5 for workflow-executions) due to pdf-parse/mammoth memory pressure on Render free tier — RESEARCH Q#4"
  - "publishKBProgress catches publish errors silently — DB is the source of truth; pub/sub is convenience for Phase 27 SSE. A failed publish must NOT kill the ingest."
  - "Per-call createRedisClient() for pub publishing (not heartbeatClient) — heartbeatClient is heartbeat-only by design"

patterns-established:
  - "Single-process multi-Worker architecture: extend shutdown() to await BOTH workers' close() so SIGTERM drains in-flight jobs from both queues"

requirements-completed:
  - KB-QUEUE-01
  - KB-QUEUE-04
  - KB-QUEUE-05

# Metrics
duration: ~10min
completed: 2026-05-06
status: complete
---

# Phase 26 Plan 03: kb-ingest Worker Handler Summary

**One-liner:** kbIngestWorker added to execution.worker.ts (concurrency 3, attempts=3, UnrecoverableError on terminal errors, pre-delete chunks on retry, queued/processing/indexed/failed Redis events on kb:<kbId>:progress, shutdown() awaits both workers). Phase 25 ingestDocument() unchanged (KB-Q-D19 boundary preserved).

## Insertion Point in execution.worker.ts

| Region | Old line range | New line range | Description |
|--------|----------------|----------------|-------------|
| Imports | L24-44 | L24-48 | Added `UnrecoverableError` to bullmq import; added `sql` to drizzle-orm import; added `kbDocuments, knowledgeChunks` from schema; new imports for `MissingCredentialError, CredentialDecryptionError`, `ingestDocument`, `DocumentExtractionError`, and `kbProgressChannel + KBIngestJobData + KBProgressEvent` |
| kb-ingest block (helpers + Worker + listeners) | — | inserted at L932-L1130 | Appended AFTER `worker.on("failed", ...)` block and BEFORE the `// Worker heartbeat` section. ~199 lines added. |
| shutdown() | L1031 | inserted L1238 (`await kbIngestWorker.close()`) | New line added immediately after `await worker.close()` |

Total file delta: **+211 / -3 lines** (verified via `git diff --stat`).

## Tasks

| # | Name | Status | Commit |
|---|------|--------|--------|
| 1 | Add kbIngestWorker to execution.worker.ts (handler + listeners + shutdown) | Done | dc66878 |

## Verification

### grep checks (all pass)

```
new Worker count: 2          (main worker + kbIngestWorker)
OK: UnrecoverableError       (terminal classification)
OK: attemptsMade > 0         (idempotency guard)
OK: await kbIngestWorker.close()   (shutdown hook)
OK: kbProgressChannel        (Redis channel helper used)
OK: ingestDocument           (Phase 25 engine called)
OK: concurrency: 3           (vs 5 on main worker — RESEARCH Q#4)
OK: humanizeIngestError      (user-facing error wrapping per KB-Q-D14)
OK: isTerminalIngestError    (classification fn)
OK: kbIngestWorker.on("failed"   (DB+pub failure handler)
QueueEvents count: 0         (anti-pattern absent)
ingest.ts unchanged: 0       (KB-Q-D19 boundary preserved)
```

### TypeScript

`npx tsc --noEmit` exits with only pre-existing errors in `src/__tests__/security/*.test.ts` (test-runner globals like `it`/`expect`) — same set documented in 26-01 and 26-02 SUMMARYs as unrelated to this plan. Filtering for execution.worker.ts / kb-ingest / kbDocuments / knowledgeChunks / UnrecoverableError yields zero new errors.

### git diff src/lib/knowledge-base/ingest.ts

Empty — Phase 25 engine UNCHANGED (KB-Q-D19 boundary preserved).

### must_haves.truths satisfaction

| # | Truth | Evidence |
|---|-------|----------|
| 1 | Worker process instantiates a second Worker named kbIngestWorker for queue 'kb-ingest' | `const kbIngestWorker = new Worker<KBIngestJobData>("kb-ingest", ...)` |
| 2 | kbIngestWorker.close() awaited inside shutdown() alongside worker.close() | `await worker.close(); await kbIngestWorker.close()` (sequential lines in shutdown) |
| 3 | Both workers share the HTTP health server on port PORT (default 3001) | httpServer + heartbeat block unchanged; both Worker instances live in same process |
| 4 | Handler publishes 'queued' → 'processing' → 'indexed' events to kb:<kbId>:progress | `if (job.attemptsMade === 0) publishKBProgress(...{type:'queued'...})` then `publishKBProgress(...{type:'processing'...})` then `publishKBProgress(...{type:'indexed'...})` |
| 5 | UPDATE kb_documents.status='processing' before ingestDocument(); 'indexed' + chunk_count + indexed_at on success | Pre-call `db.update(kbDocuments).set({status:'processing'})`; post-call `db.update(kbDocuments).set({status:'indexed', chunkCount, indexedAt})` |
| 6 | kbIngestWorker.on('failed') updates kb_documents.status='failed' + errorMessage and publishes 'failed' event | `db.update(kbDocuments).set({status:'failed', errorMessage: humanMessage})` + `publishKBProgress(kbId, {type:'failed', documentId, error: humanMessage})` |
| 7 | Terminal errors re-thrown as UnrecoverableError to skip retries | `if (isTerminalIngestError(err)) throw new UnrecoverableError(humanizeIngestError(err))` |
| 8 | Transient errors rethrow as-is to consume BullMQ retry budget (attempts=3) | `throw err` in the else branch (no UnrecoverableError wrapping) |
| 9 | On retry pre-deletes chunks for (kbId, sourceRef) | `if (job.attemptsMade > 0) db.delete(knowledgeChunks).where(and(eq(knowledgeChunks.knowledgeBaseId, kbId), sql\`${knowledgeChunks.metadata}->>'source' = ${sourceRef}\`))` |
| 10 | kbIngestWorker.concurrency = 3 | `concurrency: 3` in Worker options |

All 10 truths satisfied.

## Design Decision: 'queued' Event Published Worker-Side (Attempt 0)

Per Plan 26-02 handoff and RESEARCH Open Question #3, the producer (`enqueueIngest()`) does NOT publish the `queued` event because that would require introducing an `ioredis` client into the Next.js serverless API layer (extra connection per cold start, latency on the upload path).

The worker handler instead publishes `queued` as the FIRST action after the idempotency guard, gated on `job.attemptsMade === 0`:

```ts
if (job.attemptsMade === 0) {
  await publishKBProgress(kbId, { type: "queued", documentId, sourceRef })
}
```

The slight delay (~ms between `enqueueIngest` returning and the worker picking up the job) is acceptable because the API response already returns `documentId` and `kb_documents.status='queued'` is already in the DB. Phase 27 SSE clients see the queued event whenever the worker first picks up the job; missed-event late-joiners can read DB status as a fallback.

## Idempotency Guard Implementation + Tradeoff

`ingestDocument()` performs a blind `INSERT INTO knowledge_chunks` plus additive counter increments (`chunkCount + N`, `documentCount + 1`) inside its transaction — no `ON CONFLICT` clause. If attempt N's tx commits but the worker crashes before the `kb_documents.status='indexed'` UPDATE, attempt N+1 would double-insert.

**Mitigation (Plan 26-03):** When `job.attemptsMade > 0`, pre-DELETE all `knowledge_chunks` rows where `(knowledgeBaseId = kbId AND metadata->>'source' = sourceRef)` BEFORE calling `ingestDocument()` again. On attempt 0 this is a no-op (nothing to delete).

```ts
if (job.attemptsMade > 0) {
  await db
    .delete(knowledgeChunks)
    .where(
      and(
        eq(knowledgeChunks.knowledgeBaseId, kbId),
        sql`${knowledgeChunks.metadata}->>'source' = ${sourceRef}`,
      ),
    )
}
```

**Known tradeoff — counter drift over crash-recovery cycles:** This pre-delete clears chunks but does NOT decrement `knowledge_bases.chunkCount` / `documentCount`. If attempt 0's tx committed before the crash, counters were incremented; on attempt 1 success, counters increment again. After M crash-recovery cycles, `chunkCount` and `documentCount` are inflated by `(M-1) * trueCount`. Avoiding this would require modifying `ingestDocument()` to wrap chunk inserts in an idempotent upsert + conditional counter increment, which is the Phase 25 boundary (KB-Q-D19). Accepted as a tradeoff. An audit/reconcile endpoint is deferred to v1.6.

## Terminal Error Classification Table

| Error class / pattern | Classification | Rationale | Behavior |
|----------------------|----------------|-----------|----------|
| `MissingCredentialError` | Terminal | User has no NVIDIA API key — retrying won't help; user must add a key in Settings | Wrap as `UnrecoverableError`; BullMQ moves to failed in 1 attempt |
| `CredentialDecryptionError` | Terminal | Server `ENCRYPTION_KEY` rotated; existing ciphertext is dead — user must re-save key | Same as above |
| `DocumentExtractionError` | Terminal | File is corrupt or unsupported MIME — no amount of retrying will produce extractable text | Same as above |
| `Error` with message `"not found or not owned by user"` | Terminal | IDOR check failed — kbId/userId mismatch is a permissions problem, not a transient one | Same as above |
| `Error` with message containing `"NIM API error 429"` | Transient | NVIDIA rate limit — retry with exponential backoff is exactly the right response | Rethrow as-is; BullMQ retries up to 3 attempts with 2s/4s/8s exponential backoff |
| Any other `Error` (DB connectivity, network) | Transient | Default: assume retryable | Rethrow as-is |

The `humanizeIngestError()` function maps these to user-facing strings stored in `kb_documents.error_message` (T-26-03-02 mitigation — no raw stack traces).

## humanizeIngestError() — User-Facing Error Mapping

| Input error | Stored error_message |
|-------------|---------------------|
| MissingCredentialError | "NVIDIA API key missing — add one under Settings → Credentials to enable document ingestion." |
| CredentialDecryptionError | "Credential decryption failed — the server encryption key may have rotated. Re-save your NVIDIA API key." |
| DocumentExtractionError | `"Could not extract text from document: <err.message>"` (preserves the extractor's contextual mime/cause) |
| Error containing "not found or not owned by user" | "Knowledge base no longer exists or is not owned by you." |
| Error containing "NIM API error 429" | "NVIDIA rate limit exceeded — retrying automatically." |
| Other Error | Falls through to `err.message` (already user-facing in most flows) |
| Non-Error throw | "Unknown ingest error" |

## Concurrency Choice

| Worker | Queue | concurrency | Rationale |
|--------|-------|-------------|-----------|
| worker (existing) | workflow-executions | 5 | LLM calls are I/O-bound — high concurrency is safe |
| kbIngestWorker (new) | kb-ingest | **3** | `ingestDocument()` loads pdf-parse + mammoth (memory-intensive Node libs) and makes NIM embed calls with potentially large payloads. Render free tier has 512MB RAM; 3 concurrent ingests with 4MB+ files in flight is the upper bound before OOM risk. Per RESEARCH Open Question #4. |

Both Workers share `getRedisConnectionConfig()`, the HTTP health server on `PORT`, the heartbeat client, the keepalive timer, and the graceful-shutdown path.

## Threat Surface Scan

All threats from PLAN's `<threat_model>` mitigated:

| Threat ID | Status | Mitigation |
|-----------|--------|-----------|
| T-26-03-01 (Tampering — duplicate chunks on retry) | Mitigated | `if (job.attemptsMade > 0) db.delete(knowledgeChunks)` pre-delete guard |
| T-26-03-02 (Information Disclosure — raw stack traces in error_message) | Mitigated | `humanizeIngestError()` wraps known errors with safe user-facing strings |
| T-26-03-03 (DoS — terminal errors waste retry budget) | Mitigated | `isTerminalIngestError()` + `UnrecoverableError` |
| T-26-03-04 (DoS — concurrent ingests OOM Render free tier) | Mitigated | `concurrency: 3` |
| T-26-03-05 (Tampering — SQL injection via sourceRef) | Mitigated | Drizzle `sql\`${knowledgeChunks.metadata}->>'source' = ${sourceRef}\`` parameterizes the value |
| T-26-03-06 (DoS — shutdown hangs on SIGTERM) | Mitigated | `shutdown()` awaits BOTH `worker.close()` AND `kbIngestWorker.close()` |
| T-26-03-07 (Repudiation — failed ingests with no audit trail) | Mitigated | `kbIngestWorker.on('failed')` writes `errorMessage` to DB + publishes Redis event + `console.error` includes attempt count |

No new threat flags raised.

## Deviations from Plan

### Auto-fixed Issues

None. Plan executed exactly as written. The plan's Edit 1 noted potential de-duplication of `eq`, `and`, `sql` from drizzle-orm — verified the existing import at L27 was `import { eq, and, isNull } from "drizzle-orm"`, so I added only `sql` (not `eq`/`and`). No re-imports.

### Bootstrap Hook Notice

A `vercel-plugin` PreToolUse hook fired on the `drizzle-orm` import line during Edit 1, suggesting Vercel/Next.js bootstrap docs. This was a pattern false-positive — the file is a long-lived BullMQ worker (not a Next.js bootstrap), `drizzle-orm` was already used elsewhere in the file (L27), and `bullmq` `UnrecoverableError` was verified in `node_modules/bullmq/dist/cjs/classes/errors/unrecoverable-error.js` before use. Continued without invoking the bootstrap skill — not applicable to a file extension on an existing module.

## Authentication Gates

None.

## Issues Encountered

- Worktree did not have `node_modules` installed — ran `pnpm install --prefer-offline` once (12s, 2026-05-06). Standard parallel-worktree setup, not a project issue.
- `pnpm typecheck` script does not exist in this repo — used `npx tsc --noEmit` instead (same approach as 26-02 SUMMARY).
- Pre-existing test-runner global type errors in `src/__tests__/security/*.test.ts` (already documented in 26-01 + 26-02 SUMMARYs) — unrelated, not introduced by this plan.

## Known Stubs

None. Worker is fully wired:
- Imports resolve to real symbols
- ingestDocument() is called with real params
- Redis publishes use real createRedisClient()
- DB updates use real Drizzle UPDATEs
- shutdown() awaits real Worker.close()

## User Setup Required

None. The kb-ingest queue and worker share the same `REDIS_URL` and Postgres `DATABASE_URL` already configured for the workflow-executions queue.

## Next Phase Readiness

- **Phase 27 (REST API + SSE)** is unblocked: it can subscribe to `kb:<kbId>:progress` and consume the four event variants (`queued`, `processing`, `indexed`, `failed`).
- **Phase 28 (Settings UI)** is unblocked: `kb_documents` rows now transition through their full lifecycle, including a populated `error_message` on failed ingests.
- **End-to-end manual UAT** is now possible:
  1. Call `enqueueIngest({...})` from a test route or REPL with a real PDF.
  2. Watch worker logs: should see `[kb-worker]` lines for processing → indexed.
  3. Verify `kb_documents` row transitions: `SELECT id, status, chunk_count, indexed_at, error_message FROM kb_documents ORDER BY created_at DESC LIMIT 5;`
  4. Verify Redis events: `redis-cli SUBSCRIBE kb:<kbId>:progress` should print `queued`, `processing`, `indexed` JSON in order.
  5. Trigger a failure: invalid mime type → expect `kb_documents.status='failed'` after exactly 1 attempt (UnrecoverableError) with humanized message.

## Self-Check

- [x] FOUND: src/workers/execution.worker.ts (modified, +211/-3)
- [x] FOUND: commit dc66878 (Task 1)
- [x] grep `new Worker` count = 2
- [x] grep `UnrecoverableError` present
- [x] grep `attemptsMade > 0` present
- [x] grep `await kbIngestWorker.close()` present
- [x] grep `kbProgressChannel` present
- [x] grep `ingestDocument` present
- [x] grep `concurrency: 3` present
- [x] grep `humanizeIngestError` present
- [x] grep `isTerminalIngestError` present
- [x] grep `kbIngestWorker.on("failed"` present
- [x] grep `QueueEvents` count = 0
- [x] `git diff src/lib/knowledge-base/ingest.ts` empty (KB-Q-D19 preserved)
- [x] `npx tsc --noEmit | grep execution.worker|kb-ingest|UnrecoverableError|kbDocuments|knowledgeChunks` empty (no new TS errors on this plan's surface)

## Self-Check: PASSED

---

*Phase: 26-document-ingestion-queue-worker-handler*
*Plan: 03 — kb-ingest worker handler + retry/terminal-failure wiring + Redis pub/sub*
*Completed: 2026-05-06*
