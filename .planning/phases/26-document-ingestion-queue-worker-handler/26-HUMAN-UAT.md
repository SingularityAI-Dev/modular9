---
status: resolved
phase: 26-document-ingestion-queue-worker-handler
source: [26-VERIFICATION.md]
started: 2026-05-06T19:30:00Z
updated: 2026-05-06T19:30:00Z
---

## Current Test

[awaiting human testing — see "How to run" below]

## How to run

The UAT uses an isolated queue name (`kb-ingest-uat`) so the always-warm Render
production worker (which consumes `kb-ingest`) doesn't race the local UAT worker
for sentinel jobs. Both the UAT worker AND the driver must point at the same
queue name via `KB_INGEST_QUEUE_NAME`.

```bash
# Terminal A: local UAT worker — consumes kb-ingest-uat with the transient retry hook active
KB_UAT_TRANSIENT_MODE=true KB_INGEST_QUEUE_NAME=kb-ingest-uat pnpm worker:dev

# Terminal B: run the driver (the npm script presets KB_INGEST_QUEUE_NAME=kb-ingest-uat)
pnpm uat:phase-26
```

Render production worker stays on `kb-ingest` — undisturbed by UAT runs.

Driver writes `01-happy-path.json` … `04-fk-cascade.json` + `05-graceful-drain.md` next to itself. Test 5 is manual (SIGTERM the worker per the emitted doc).

Optional env knobs:
- `UAT_USER_ID` — pin to a specific user (default: first user with NVIDIA credential)
- `UAT_KB_ID` — reuse an existing KB (default: creates fresh `UAT-Phase26-<ts>` KB per run)
- `UAT_TIMEOUT_MS` — terminal-state poll timeout (default 60000)
- `UAT_SKIP_TEST_2=true` — skip transient retry (use if worker not booted with the hook)

## Tests

### 1. End-to-end happy path: real PDF → queued/processing/indexed lifecycle + Redis events
expected: kb_documents row transitions queued → processing → indexed; `redis-cli SUBSCRIBE kb:<kbId>:progress` prints queued, processing, indexed JSON in order; chunk_count populated; indexed_at populated
result: PASS — see 26-UAT-RESULTS.md

### 2. Transient failure retry budget (3 attempts, exponential backoff, no DLQ)
expected: BullMQ retries up to 3 attempts with 2s/4s/8s exponential backoff; final attempt either lands at indexed or status=failed with humanized error_message; no DLQ entries
result: PASS — see 26-UAT-RESULTS.md

### 3. Terminal failure single-attempt fail (UnrecoverableError + humanized errorMessage)
expected: kb_documents.status=failed after exactly 1 attempt; error_message contains humanized text (e.g. "NVIDIA API key missing — add one under Settings → Credentials..."); 'failed' event published to kb:<kbId>:progress
result: PASS — see 26-UAT-RESULTS.md

### 4. FK CASCADE runtime exercise (DELETE knowledge_bases → kb_documents removal)
expected: DELETE FROM knowledge_bases WHERE id=X cascades to remove all kb_documents WHERE kb_id=X (and their downstream knowledge_chunks via Phase 25 cascade)
result: PASS — see 26-UAT-RESULTS.md

### 5. Worker boot + SIGTERM graceful drain on both queues
expected: `pnpm worker:dev` starts both Worker instances; HTTP health endpoint returns 200; both workers register on Redis; SIGTERM drains both queues
result: deferred-manual — user will run ad-hoc per uat/05-graceful-drain.md (non-blocking, both Worker instances + shutdown handler verified at code level in 26-VERIFICATION.md)

## Summary

total: 5
passed: 4
issues: 0
pending: 0
skipped: 0
blocked: 0
deferred-manual: 1 (Test 5 SIGTERM drain)

## Gaps
