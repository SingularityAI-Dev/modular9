---
phase: 26-document-ingestion-queue-worker-handler
status: passed
score: 4/4 programmatic + 1 manual deferred
ran: 2026-05-07T05:32:00Z
driver: .planning/phases/26-document-ingestion-queue-worker-handler/uat/run-uat.mjs
worker_env:
  KB_UAT_TRANSIENT_MODE: "true"
  KB_INGEST_QUEUE_NAME: kb-ingest-uat
---

# Phase 26 UAT Results

End-to-end runtime UAT against the deployed kb-ingest pipeline (Neon prod DB +
Upstash Redis + local UAT worker isolated to `kb-ingest-uat` queue). Closes
the human-verification gate from `26-VERIFICATION.md`.

## Summary

| # | Test | Result | Duration | Evidence |
|---|------|--------|----------|----------|
| 1 | Happy path (real PDF → indexed) | PASS | 17.9s | `uat/01-happy-path.json` |
| 2 | Transient retry (1× hook-throw → success) | PASS | 16.3s | `uat/02-transient-retry.json` |
| 3 | Terminal failure (corrupt PDF → UnrecoverableError) | PASS | 10.0s | `uat/03-terminal-failure.json` |
| 4 | FK CASCADE (DELETE knowledge_bases → kb_documents removed) | PASS | <1s | `uat/04-fk-cascade.json` |
| 5 | SIGTERM graceful drain | DEFERRED (manual) | — | `uat/05-graceful-drain.md` |

**Programmatic: 4/4 PASS.** Test 5 deferred per user — non-blocking, will run ad-hoc.

## Test 1: Happy path

Real `tests/fixtures/kb/plain.pdf` → `enqueueIngest()` → worker → status=indexed.

| Field | Value |
|-------|-------|
| `finalRow.status` | `indexed` |
| `finalRow.chunkCount` | 1 |
| `finalRow.indexedAt` | 2026-05-07T05:30:24.394Z (populated) |
| Events on `kb:<kbId>:progress` | `queued` → `processing` → `indexed` |
| `eventWait.waitedMs` | 0 (event captured before pollDocument terminated) |

Proves: producer atomic INSERT-then-enqueue, worker drives full lifecycle, Redis pub/sub delivers all 3 progress events to a subscribing client.

## Test 2: Transient retry

`enqueueIngest()` with sentinel sourceRef `__UAT_FORCE_TRANSIENT_FAIL__-*`.
Worker UAT hook throws transient `NIM API error 429` on attempt 0; attempt 1
falls through to real ingest and succeeds.

| Field | Value |
|-------|-------|
| `finalRow.status` | `indexed` |
| `finalRow.chunkCount` | 1 |
| Backoff observed | ~2s exponential (BullMQ `attempts: 3, backoff: { type: "exponential", delay: 2000 }`) |
| Final state stable | yes (driver stability poll detected mid-retry transient `failed` flip and continued polling) |

Proves: BullMQ retry budget fires correctly on transient errors; exponential backoff applied; eventual success when transient condition clears; `kb_documents` row converges to correct terminal state despite intermediate `failed` flip from `kbIngestWorker.on('failed')` listener firing per-attempt.

## Test 3: Terminal failure

`enqueueIngest()` with `tests/fixtures/kb/corrupt.pdf` (random bytes claiming
`application/pdf`). Phase 25 extractor throws `DocumentExtractionError` →
worker classifies as terminal → throws `UnrecoverableError` → BullMQ skips
remaining retry budget → failed listener writes humanized error.

| Field | Value |
|-------|-------|
| `finalRow.status` | `failed` |
| `finalRow.errorMessage` | `Could not extract text from document: Failed to extract text from application/pdf: Invalid PDF structure.` |
| Error humanized | yes (no stack frames, no raw `Error: ` prefix) |
| `processing` events | 1 (single attempt — proves no retry budget consumed) |

Proves: terminal-error classifier correctly identifies extraction failures; `UnrecoverableError` short-circuits retries; user-facing error message comes from `humanizeIngestError`, not raw exception.

## Test 4: FK CASCADE

Seeded a fresh `knowledge_bases` row with one `kb_documents` child, then
`DELETE FROM knowledge_bases WHERE id=…`.

| Field | Value |
|-------|-------|
| `kb_documents` rows before DELETE | 1 |
| `kb_documents` rows after DELETE | 0 |

Proves: schema-level FK CASCADE wired correctly via Drizzle `references(() => knowledgeBases.id, { onDelete: "cascade" })` and the manual SQL `REFERENCES "knowledge_bases"("id") ON DELETE cascade` in `0009_kb_documents.sql`.

## Test 5: SIGTERM graceful drain (DEFERRED — manual)

Cannot be safely automated by the driver — kills the running worker. Documented
shell steps emitted at `uat/05-graceful-drain.md`. User will run ad-hoc; not
blocking phase completion.

Expected log signatures (per `execution.worker.ts:1247-1255`):
```
[worker] Received SIGTERM — shutting down gracefully
[worker] Worker closed gracefully
```
Plus the analogous `kbIngestWorker.close()` at L1254.

## Driver evolution (this session)

Five iterative fixes were required to make the UAT deterministic against
Neon prod + Upstash + an always-warm Render production worker. All driver-side
or test-only — production code semantics unchanged.

| Commit | Issue | Fix |
|--------|-------|-----|
| `a982984` | Test 1 lost `indexed` event behind a 500ms tail-flush race | `await sub.subscribe(...)` + event-driven terminal wait |
| `0dc11ae` | Render production worker stole UAT jobs from `kb-ingest` queue | `KB_INGEST_QUEUE_NAME` env var SSOT — UAT uses `kb-ingest-uat` |
| `5571b48` | NIM real-rate-limit contaminated 2-retry hook on success leg | Hook fires once (`attemptsMade < 1`); 5s inter-test cooldown |
| `61f2be7` | Worker `failed` listener fires on every attempt → transient `status=failed` flip fooled pollDocument | Stability poll: `failed` requires 3s of unchanged status; `indexed` immediately terminal |
| `293c1b8` | Test 3 elapsed-time threshold became unreliable after stability poll added 3s | Replaced `elapsedMs<10000` heuristic with semantic check: count `processing` events (1 = single attempt) |

## Hook isolation guarantees (production safety review)

The UAT-only worker hook at `src/workers/execution.worker.ts:1049-1057`
activates only when **all three** conditions hold:

1. `process.env.KB_UAT_TRANSIENT_MODE === "true"` — env var must be set on the
   worker process at boot
2. `sourceRef.includes("__UAT_FORCE_TRANSIENT_FAIL__")` — sentinel string in
   the document source reference
3. `job.attemptsMade < 1` — only fires on the first attempt

Render production worker has none of these env vars set, and prod
`enqueueIngest()` callers will not inject the sentinel into `sourceRef`. The
hook is dead code in prod.

## Backlog follow-up

- **Phase 999.4** (already filed in ROADMAP.md): BullMQ + Upstash worker
  connection stability — `drainDelay: 60s` vs BullMQ default 5s causes
  long-lived blocking commands correlated with `connect ETIMEDOUT` /
  `read ETIMEDOUT` and 28s job-pickup delays. Operational hardening, not
  blocking Phase 26 functionality.
