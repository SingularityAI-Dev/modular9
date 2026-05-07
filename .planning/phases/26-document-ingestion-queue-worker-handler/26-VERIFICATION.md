---
phase: 26-document-ingestion-queue-worker-handler
verified: 2026-05-06T19:28:00Z
status: passed
score: 5/5 must-haves verified (programmatic) + 4/4 runtime UAT passed (1 SIGTERM step deferred manual, non-blocking)
uat_results: 26-UAT-RESULTS.md
human_approval: 2026-05-07 (user approved after 4/4 programmatic UAT pass)
overrides_applied: 0
human_verification:
  - test: "Enqueue a real PDF and observe full lifecycle in deployed env"
    expected: "kb_documents row transitions queued → processing → indexed; redis-cli SUBSCRIBE kb:<kbId>:progress prints queued, processing, indexed JSON in order; chunk_count populated; indexed_at populated"
    why_human: "Requires running worker process + Redis + PDF fixture + manual psql/redis-cli observation; cannot be reproduced in unit tests. CLAUDE.md verification protocol mandates curl/runtime check before PASS."
  - test: "Trigger transient failure (NIM 429) and verify retry budget"
    expected: "BullMQ retries up to 3 attempts with 2s/4s/8s exponential backoff; final attempt either lands at indexed or status=failed with humanized error_message; no DLQ entries"
    why_human: "Requires forcing a 429 from upstream NIM API or simulating via mock; runtime-only behavior."
  - test: "Trigger terminal failure (corrupt PDF or missing credential) and verify single-attempt fail"
    expected: "kb_documents.status=failed after exactly 1 attempt; error_message contains humanized text (e.g. 'NVIDIA API key missing — add one under Settings → Credentials...'); 'failed' event published to kb:<kbId>:progress"
    why_human: "Requires invoking ingestDocument() with a corrupt fixture or unset credential; runtime-only."
  - test: "Verify FK CASCADE on knowledge_bases delete"
    expected: "DELETE FROM knowledge_bases WHERE id=X cascades to remove all kb_documents WHERE kb_id=X (and their downstream knowledge_chunks via Phase 25 cascade)"
    why_human: "Requires real Postgres with seeded kb + kb_documents rows; the FK is verified via pg_constraint output in 26-01-SUMMARY but the runtime cascade has not been exercised end-to-end."
  - test: "Worker process boots and serves /healthz on port PORT"
    expected: "pnpm worker:dev starts both Worker instances; HTTP health endpoint returns 200; both workers register on Redis; SIGTERM drains both queues"
    why_human: "Requires running the worker locally with valid REDIS_URL; runtime-only verification of shared HTTP health server + shutdown drain."
---

# Phase 26: Document Ingestion Queue + Worker + Handler Verification Report

**Phase Goal:** A document enqueued via a producer function moves through `queued → processing → indexed | failed` in `kb_documents`, with progress events published to Redis pub/sub so downstream SSE consumers (Phase 27) can stream status to users. The `kb-ingest` queue runs alongside `workflow-executions` on the same Redis and shares the worker process, with transient-failure retries but no BullMQ DLQ.

**Verified:** 2026-05-06T19:28:00Z
**Status:** human_needed
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths (from ROADMAP Success Criteria)

| # | Truth (ROADMAP SC) | Status | Evidence |
|---|--------------------|--------|----------|
| 1 | `kb-ingest` BullMQ queue on same Redis as `workflow-executions`, worker process starts two Worker instances sharing HTTP health server (KB-QUEUE-01) | VERIFIED | `src/lib/queue/kb-ingest.ts:78` `new Queue<KBIngestJobData>("kb-ingest", ...)` with `parseRedisConnection()` mirroring `getExecutionQueue`. `src/workers/execution.worker.ts` has 2 Worker instances (grep `new Worker` count=2); kbIngestWorker uses `getRedisConnectionConfig()` shared with main worker; HTTP server unchanged so both workers share PORT 3001. |
| 2 | Migration creates `kb_documents` table with id, kbId (FK cascade), userId, sourceRef, sourceType, status, chunkCount, errorMessage, createdAt, indexedAt (KB-QUEUE-03) | VERIFIED | `drizzle/migrations/0009_kb_documents.sql` lines 1-18: 10 columns, FK CASCADE to knowledge_bases + users, CHECK constraint enforcing 4 status values, 2 composite indexes. Note: filename is `0009_*` not `0008_*` (slot 0008 was taken by `0008_sloppy_morg.sql` from Phase 25); roadmap text non-blocking deviation. Applied to Neon prod 2026-05-06 (per 26-01-SUMMARY human-verified). |
| 3 | `enqueueIngest()` INSERTs kb_documents row with status=queued, enqueues BullMQ job, returns jobId; worker transitions to processing then indexed/failed with progress events on kb:<kbId>:progress (KB-QUEUE-02, KB-QUEUE-04) | VERIFIED | `src/lib/queue/kb-ingest.ts:131-187` enqueueIngest INSERTs row first then `getIngestQueue().add('ingest', ...)`, returns `{jobId, documentId}`. Worker handler at `execution.worker.ts:1006-1094` UPDATEs status=processing → calls ingestDocument → status=indexed on success. publishKBProgress at lines 948-963 publishes via `createRedisClient().publish(kbProgressChannel(kbId), JSON.stringify(event))`. All 4 event types (queued/processing/indexed/failed) emitted. |
| 4 | Failing ingest retries up to 3 times exp backoff, lands at status=failed with human-readable errorMessage; no BullMQ DLQ (KB-QUEUE-05) | VERIFIED | Queue defaults `attempts: 3, backoff: { type: 'exponential', delay: 2000 }` (kb-ingest.ts:81-83). `kbIngestWorker.on('failed')` at execution.worker.ts:1108-1136 UPDATE kb_documents.status='failed' + errorMessage=humanizeIngestError(err); 'failed' event published. UnrecoverableError on terminal classes skips retry budget. No QueueEvents / DLQ wiring (grep QueueEvents count=0). |
| 5 | Deleting a knowledge_bases row cascades to delete all associated kb_documents rows | VERIFIED (schema) / NEEDS HUMAN (runtime) | Schema-level cascade verified in `0009_kb_documents.sql:15` `REFERENCES "public"."knowledge_bases"("id") ON DELETE cascade` and `src/lib/db/schema.ts:205` `references(() => knowledgeBases.id, { onDelete: "cascade" })`. 26-01-SUMMARY confirms pg_constraint shows ON DELETE CASCADE on prod. Runtime cascade behavior not exercised end-to-end. |

**Score:** 5/5 truths programmatically verified. SC #5 runtime cascade routed to human verification.

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `src/lib/db/schema.ts` | kbDocuments pgTable export with FKs + indexes | VERIFIED | Lines 199-221: 10 columns, references(knowledgeBases.id, cascade), references(users.id, cascade), 2 composite indexes |
| `drizzle/migrations/0009_kb_documents.sql` | CREATE TABLE + CHECK + 2 FK CASCADE + 2 indexes | VERIFIED | All 18 lines present; CHECK enforces 4 status values |
| `drizzle/migrations/meta/_journal.json` | idx 9 entry tagged 0009_kb_documents | VERIFIED | Lines 69, 72: `"idx": 9`, `"tag": "0009_kb_documents"` |
| `src/types/kb-ingest.ts` | KBIngestJobData + KBProgressEvent + kbProgressChannel + MAX_INGEST_BUFFER_BYTES | VERIFIED | Lines 13-56: all 4 exports present, no runtime imports (pure type file) |
| `src/lib/queue/kb-ingest.ts` | getIngestQueue + enqueueIngest with size guard | VERIFIED | Lines 76-91 (queue singleton), 131-187 (producer with size guard at 137-143, INSERT-then-add ordering, base64 encoding) |
| `src/workers/execution.worker.ts` | kbIngestWorker + handler + listeners + shutdown extension | VERIFIED | Line 1006: `const kbIngestWorker = new Worker<KBIngestJobData>("kb-ingest", ...)`; line 1086 concurrency:3; lines 1096-1136 listeners; line 1239 `await kbIngestWorker.close()` in shutdown |
| `src/lib/knowledge-base/ingest.ts` | NOT MODIFIED (Phase 25 boundary, KB-Q-D19) | VERIFIED | git log shows last touch was Phase 25 commits 2454980 + 1b6414b; no Phase 26 commits modify this file |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|----|--------|---------|
| `enqueueIngest()` | `db.insert(kbDocuments)` | drizzle INSERT returning id | WIRED | kb-ingest.ts:149-158 |
| `enqueueIngest()` | `getIngestQueue().add('ingest', ...)` | BullMQ producer add | WIRED | kb-ingest.ts:170-178 |
| `getIngestQueue()` | `kb-ingest` queue on Redis | `new Queue<KBIngestJobData>('kb-ingest', ...)` | WIRED | kb-ingest.ts:78 |
| `kb_documents.kb_id` | `knowledge_bases.id` | FK ON DELETE CASCADE | WIRED | schema.ts:205, migration line 15 |
| `kb_documents.user_id` | `users.id` | FK ON DELETE CASCADE | WIRED | schema.ts:208, migration line 16 |
| kbIngestWorker handler | `ingestDocument()` | direct call (no ingest.ts modification) | WIRED | execution.worker.ts:44 import; line 1056 call |
| kbIngestWorker handler | Redis channel `kb:<kbId>:progress` | `createRedisClient().publish(kbProgressChannel(kbId), ...)` | WIRED | execution.worker.ts:946-963 publishKBProgress; called at 1041, 1049, 1078, 1135 |
| `kbIngestWorker.on('failed')` | `db.update(kbDocuments)` | SET status='failed', errorMessage | WIRED | execution.worker.ts:1124-1127 |
| `shutdown()` | `kbIngestWorker.close()` | sequential await alongside worker.close | WIRED | execution.worker.ts:1238-1239 |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|---------------|--------|--------------------|---------|
| `enqueueIngest()` | `documentId` | `db.insert(kbDocuments).values(...).returning({id})` | Real DB INSERT (drizzle) | FLOWING |
| `enqueueIngest()` | `jobId` | `getIngestQueue().add('ingest', payload).id` | Real BullMQ enqueue | FLOWING |
| kbIngestWorker handler | `result.chunksAdded` | `ingestDocument({...})` (Phase 25 engine) | Real extract → chunk → embed → INSERT pipeline | FLOWING |
| `publishKBProgress()` | publish channel/payload | `pub.publish(kbProgressChannel(kbId), JSON.stringify(event))` | Real ioredis publish | FLOWING |

No HOLLOW/STATIC props — all data sources are real DB/Redis/extraction calls.

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Producer unit tests pass | `pnpm test src/__tests__/queue/kb-ingest.test.ts --run` | 5/5 tests passed in 6ms | PASS |
| Module exports correct symbols | grep producer/types files | All exports verified (getIngestQueue, enqueueIngest, KBIngestJobData, MAX_INGEST_BUFFER_BYTES, kbProgressChannel) | PASS |
| Worker has 2 Worker instances | `grep -c "new Worker" src/workers/execution.worker.ts` | 2 | PASS |
| No QueueEvents anti-pattern | `grep QueueEvents` | 0 | PASS |
| Shutdown awaits both workers | `grep "await.*\.close" shutdown block` | Lines 1238-1239 sequential | PASS |
| Worker boots and processes job | requires running worker + Redis + sample upload | not exercised | SKIP — routed to human |

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|-------------|-------------|--------|----------|
| KB-QUEUE-01 | 26-02, 26-03 | New BullMQ queue `kb-ingest` alongside `workflow-executions` on same Redis; new Worker sharing process + HTTP health server | SATISFIED | Queue defined in kb-ingest.ts:78; second Worker in execution.worker.ts:1006; shared parseRedisConnection / getRedisConnectionConfig; HTTP health server unchanged |
| KB-QUEUE-02 | 26-02 | Producer `enqueueIngest({...}) → jobId` queues a single-document ingest job | SATISFIED | enqueueIngest exported from kb-ingest.ts:131; returns `{jobId, documentId}`; 5 unit tests cover happy path + edge cases |
| KB-QUEUE-03 | 26-01 | Migration creates kb_documents table with required columns + FK cascades | SATISFIED | 0009_kb_documents.sql + schema.ts kbDocuments export; applied to Neon prod 2026-05-06. Filename deviation (0009 vs roadmap-stated 0008) is non-blocking — schema requirements met. |
| KB-QUEUE-04 | 26-03 | Worker handler transitions document status (queued→processing→indexed\|failed) and publishes progress events on kb:<kbId>:progress | SATISFIED | Handler at execution.worker.ts:1006-1094 UPDATEs status; publishKBProgress publishes 4 event types on Redis pub/sub channel. Runtime end-to-end NEEDS HUMAN. |
| KB-QUEUE-05 | 26-03 | Worker retries transient failures up to 3 times exp backoff; persistent failures mark status=failed with errorMessage; no DLQ | SATISFIED | attempts:3 + exponential backoff in queue config; UnrecoverableError on terminal errors skips retries; on('failed') writes errorMessage; no QueueEvents / DLQ. Runtime retry behavior NEEDS HUMAN. |

All 5 declared requirements satisfied programmatically. No orphaned requirement IDs.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| (none) | — | — | — | — |

Scanned `src/lib/queue/kb-ingest.ts`, `src/types/kb-ingest.ts`, `src/workers/execution.worker.ts` (Phase 26 additions only). No TODO/FIXME/placeholder/stub patterns. The intentional "queued row left at status=queued if queue.add fails after DB insert" is documented and surfaces to operators via Phase 28 settings UI — not a stub.

### Human Verification Required

1. **End-to-end happy path**
   - Test: Call `enqueueIngest({...})` (or POST to Phase 27 route once available) with a real PDF buffer
   - Expected: `kb_documents` row transitions queued → processing → indexed; `redis-cli SUBSCRIBE kb:<kbId>:progress` prints all 4 event JSON in order; chunk_count populated; indexed_at populated
   - Why human: Requires running worker process + Redis + PDF fixture + manual psql/redis-cli observation. CLAUDE.md verification protocol mandates this before phase PASS.

2. **Transient failure retry budget**
   - Test: Force NIM 429 (or simulate via env override)
   - Expected: BullMQ retries 3 attempts with 2s/4s/8s backoff; either succeeds eventually or marks status=failed with humanized errorMessage. No DLQ entries.
   - Why human: Requires upstream rate-limit simulation / mock at runtime.

3. **Terminal failure single-attempt fail**
   - Test: Submit corrupt PDF or invoke with missing NVIDIA credential
   - Expected: kb_documents.status=failed after exactly 1 attempt (UnrecoverableError); errorMessage matches humanizeIngestError table (e.g. "NVIDIA API key missing — add one under Settings → Credentials..."); 'failed' event published.
   - Why human: Requires real fixture + credential manipulation; runtime-only.

4. **FK CASCADE runtime exercise**
   - Test: Seed kb + N kb_documents rows; DELETE FROM knowledge_bases WHERE id=...
   - Expected: All matching kb_documents rows removed; downstream knowledge_chunks also removed via Phase 25 cascade.
   - Why human: Schema-level cascade verified, but runtime exercise has not been performed.

5. **Worker boot + graceful shutdown drain**
   - Test: `pnpm worker:dev`; observe both Worker instances start; SIGTERM and observe in-flight jobs drain on both queues
   - Expected: Both workers register on Redis; HTTP health endpoint returns 200; SIGTERM completes when both .close() resolve.
   - Why human: Runtime-only; requires local REDIS_URL.

### Gaps Summary

No programmatic gaps. All 5 success criteria, 5 requirements (KB-QUEUE-01..05), 7 artifacts, 9 key links, and 4 data-flow traces verified. The Phase 25 boundary (`src/lib/knowledge-base/ingest.ts` unchanged) is preserved per KB-Q-D19. Anti-pattern scan clean. 5/5 unit tests green.

The status is **human_needed** rather than passed because Phase 26 is a runtime pipeline (queue + worker + Redis pub/sub + DB transitions) that has not been exercised end-to-end on the deployed worker. CLAUDE.md verification protocol explicitly forbids declaring PASS based on green unit tests alone — runtime curl/psql/redis-cli checks are required against a live worker before promoting this phase.

The schema and code are correctly wired and would be expected to function on first runtime exercise. The human verification list above is the closure path.

---

*Verified: 2026-05-06T19:28:00Z*
*Verifier: Claude (gsd-verifier)*
