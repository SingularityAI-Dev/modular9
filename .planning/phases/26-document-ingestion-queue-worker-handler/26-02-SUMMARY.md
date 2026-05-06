---
phase: 26-document-ingestion-queue-worker-handler
plan: 02
subsystem: knowledge-base / queue-producer
tags: [bullmq, queue, kb-ingest, drizzle, base64, upstash, vitest, tdd]

# Dependency graph
requires:
  - phase: 26-01
    provides: kbDocuments pgTable + 0009_kb_documents.sql migration applied (local + Neon prod)
provides:
  - KBIngestJobData + KBProgressEvent shared type contracts
  - kbProgressChannel(kbId) helper
  - MAX_INGEST_BUFFER_BYTES = 700_000 size constant
  - getIngestQueue() lazy singleton (BullMQ Queue named 'kb-ingest')
  - enqueueIngest({kbId, userId, sourceRef, buffer, mimeType}) producer
affects:
  - 26-03 worker handler (consumes 'kb-ingest' queue, decodes base64 buffer, imports KBIngestJobData)
  - 27 REST API (imports enqueueIngest from API route, surfaces 413 on size-guard error)
  - 28 settings UI (will surface kb_documents.status='queued' rows that have no backing job for re-enqueue)

# Tech tracking
tech-stack:
  added: []  # bullmq, drizzle-orm, vitest already installed
  patterns:
    - "Lazy-singleton BullMQ Queue with parseRedisConnection() URL parser (mirror of getExecutionQueue)"
    - "Producer pattern: size-guard → INSERT (returning id) → queue.add (base64 buffer) → return {jobId, documentId}"
    - "Inline base64 buffer transport over BullMQ (vs Buffer JSON byte-array default)"
    - "vi.hoisted() for shared mock fns when vi.mock() factory references them"

key-files:
  created:
    - src/types/kb-ingest.ts
    - src/lib/queue/kb-ingest.ts
    - src/__tests__/queue/kb-ingest.test.ts
  modified: []

key-decisions:
  - "queued Redis event NOT published from enqueueIngest() — deferred to worker handler at job start (per RESEARCH Open Question #3 recommendation: keeps ioredis out of the Next.js serverless API layer)."
  - "Size-guard threshold = 700_000 raw bytes (~933KB base64), enforced via shared MAX_INGEST_BUFFER_BYTES constant in src/types/kb-ingest.ts. Single source of truth so worker can re-validate without drift."
  - "Size guard runs BEFORE db.insert — no orphan kb_documents row on oversized upload."
  - "Buffer transport = inline base64 (KB-Q-D11). Buffer.toString('base64') in producer; Buffer.from(str, 'base64') in worker (Plan 26-03)."
  - "INSERT first, queue.add second. If queue.add fails after insert succeeds, the row stays at status='queued' for operator visibility — Phase 28 settings UI can surface and re-enqueue. NOT wrapped in a tx (queue.add is not transactional with Postgres anyway)."
  - "sourceType derivation table: pdf|md|txt|docx for known mimes, raw mimeType fallback (ingestDocument() handles unknown via DocumentExtractionError)."
  - "vi.hoisted() used in test file to declare mock fns shared with vi.mock() factory (vi.mock factories are hoisted above const declarations)."

patterns-established:
  - "Type-only file at src/types/X.ts as SSOT for cross-layer contracts (pure types, no runtime imports — safe to import from client components)."
  - "BullMQ producer: lazy singleton + URL-parsed Redis config + on('error') logger (cloned from src/lib/execution/queue.ts)."

requirements-completed:
  - KB-QUEUE-01
  - KB-QUEUE-02

# Metrics
duration: 8min
completed: 2026-05-06
---

# Phase 26 Plan 02: kb-ingest Queue Producer Summary

**`getIngestQueue()` lazy singleton (BullMQ 'kb-ingest', attempts=3 exponential 2000ms) + `enqueueIngest()` producer that size-guards at 700_000 bytes, INSERTs `kb_documents` (status='queued'), enqueues a job with base64-encoded buffer, and returns `{jobId, documentId}`. 5/5 unit tests green.**

## Performance

- **Duration:** ~8 min
- **Started:** 2026-05-06T17:07Z (approx — load context + read files)
- **Completed:** 2026-05-06T17:15:47Z
- **Tasks:** 2/2
- **Files created:** 3
- **Files modified:** 0

## Accomplishments

- **Shared type contracts** at `src/types/kb-ingest.ts` — `KBIngestJobData` (7 fields, buffer as base64 string), `KBProgressEvent` (4-variant discriminated union), `kbProgressChannel(kbId)` helper, `MAX_INGEST_BUFFER_BYTES = 700_000` constant. Pure type file (no `bullmq` runtime import) so it can be safely imported from client code in later phases.
- **Lazy-singleton queue** at `src/lib/queue/kb-ingest.ts::getIngestQueue()` — mirrors `getExecutionQueue()` exactly. Queue name `kb-ingest`, `attempts: 3`, `backoff: { type: 'exponential', delay: 2000 }`, `removeOnComplete: 100`, `removeOnFail: 50`. URL-parsed Redis connection (TLS-aware, Upstash-friendly `family: 0`).
- **Producer `enqueueIngest()`** — size-guard FIRST, then INSERT `kb_documents (status='queued')`, then `queue.add('ingest', { ...base64 buffer })`, returns `{jobId, documentId}`. Defensive checks for missing IDs from either side. `sourceType` derived from MIME (pdf/md/txt/docx + raw fallback).
- **5/5 unit tests green** covering happy path, size guard, sourceType derivation table, raw mime fallback, db.insert error propagation.

## Task Commits

Each task committed atomically with `--no-verify` (parallel-executor convention):

1. **Task 1: Create KBIngestJobData + KBProgressEvent type contracts** — `14fb861` (feat)
2. **Task 2 RED: Add failing tests for enqueueIngest** — `5842238` (test)
3. **Task 2 GREEN: Add kb-ingest queue singleton + enqueueIngest producer with size guard** — `03810b6` (feat)

## Files Created/Modified

- `src/types/kb-ingest.ts` — SSOT for cross-layer types: `KBIngestJobData`, `KBProgressEvent`, `kbProgressChannel`, `MAX_INGEST_BUFFER_BYTES`.
- `src/lib/queue/kb-ingest.ts` — `getIngestQueue()` lazy singleton + `enqueueIngest()` producer + `deriveSourceType()` helper.
- `src/__tests__/queue/kb-ingest.test.ts` — 5 unit tests (vitest), bullmq + db mocked via `vi.hoisted()`.

## must_haves Verification

All 7 truths from PLAN frontmatter satisfied (grep + test evidence):

| # | Truth | Evidence |
|---|-------|----------|
| 1 | `getIngestQueue()` returns lazy-singleton BullMQ Queue named `kb-ingest` | `let _ingestQueue: Queue<KBIngestJobData> \| null = null` + `new Queue<KBIngestJobData>("kb-ingest", ...)` (lines 73, 79 of kb-ingest.ts) |
| 2 | defaultJobOptions: attempts=3, exponential backoff delay=2000ms | `attempts: 3, backoff: { type: "exponential", delay: 2000 }` (lines 81-83) |
| 3 | INSERT first, enqueue second; row left at queued on enqueue failure | `db.insert(kbDocuments)... queue.add('ingest', ...)` ordering (lines 152-160 then 170-180); inline comment documents operator-visibility tradeoff |
| 4 | Returns `{jobId, documentId}` — both populated | `return { jobId, documentId }` (line 186); defensive guards on both throw if missing (lines 162, 184) |
| 5 | Rejects buffers > 700_000 bytes with clear error | `if (buffer.length > MAX_INGEST_BUFFER_BYTES) throw new Error("File too large for inline queue transport: ...Upstash...")` (lines 137-143). Test: `kb-ingest.test.ts` "rejects buffers over MAX_INGEST_BUFFER_BYTES" |
| 6 | Buffer is base64-encoded in payload | `buffer: buffer.toString("base64")` (line 176). Test asserts `buffer: Buffer.from("hello").toString("base64")` matches `aGVsbG8=` |
| 7 | KBIngestJobData exported from src/types/kb-ingest.ts | `export interface KBIngestJobData` (line 13 of kb-ingest.ts). Imported by both producer (`src/lib/queue/kb-ingest.ts:30`) and test (`src/__tests__/queue/kb-ingest.test.ts:24`). |

## Test Coverage Summary

```
 ✓ src/__tests__/queue/kb-ingest.test.ts (5 tests) 5ms
   ✓ enqueueIngest > inserts kb_documents row + enqueues job (happy path)
   ✓ enqueueIngest > rejects buffers over MAX_INGEST_BUFFER_BYTES
   ✓ enqueueIngest > derives sourceType from mimeType for known types
   ✓ enqueueIngest > falls back to raw mimeType when unknown
   ✓ enqueueIngest > does not call queue.add if db.insert throws

 Test Files  1 passed (1)
      Tests  5 passed (5)
```

`pnpm test src/__tests__/queue/kb-ingest.test.ts --run` — exit 0.

## sourceType Derivation Table

| MIME type | sourceType |
|-----------|-----------|
| `application/pdf` | `pdf` |
| `text/markdown` | `md` |
| `text/plain` | `txt` |
| `application/vnd.openxmlformats-officedocument.wordprocessingml.document` | `docx` |
| (any other) | the raw MIME string |

Stored only in `kb_documents.source_type` for display. Routing to extractors lives in Phase 25's `extractByMime()`, which throws `DocumentExtractionError` for unsupported MIMEs.

## Size-Guard Details

- **Threshold:** `MAX_INGEST_BUFFER_BYTES = 700_000` (raw bytes).
- **Why 700_000:** Base64 expands by 33% → 700_000 → ~933_333 chars; safely under Upstash's assumed 1MB max per-message ceiling (RESEARCH A1).
- **Error message:** `"File too large for inline queue transport: <N> bytes > 700000 MAX_INGEST_BUFFER_BYTES. This threshold protects the Upstash ~1MB per-message limit after base64 overhead. Upload a smaller file or upgrade the Upstash plan / adopt blob transport (v1.6)."`
- **Order:** size check happens BEFORE `db.insert` — no orphan `kb_documents` row on oversized upload.
- **Phase 27 dependency:** API route should map this error to HTTP 413 (Payload Too Large).

## Design Decision: where does the `queued` Redis event get published?

**Decision:** **Worker handler publishes `queued` at job start** (NOT producer). RESEARCH Open Question #3 recommended this because:

1. `enqueueIngest()` runs in the Next.js serverless API layer. Adding an `ioredis` pub/sub client there means an additional Redis connection per request (and per cold start), adding latency on the critical path.
2. The worker process already creates per-job `pubClient` instances for `processing/indexed/failed` events — adding a `queued` publish at job start (before the `processing` UPDATE) is a one-liner with zero new infra.
3. Slight delay (~ms) between row insert and `queued` event is acceptable — the UI already has the row available via the immediate `enqueueIngest` response (`documentId` + `status='queued'` in the DB).

Plan 26-03 worker MUST publish the `queued` event at handler start as the first action, before `processing`. The CONTEXT.md `KBProgressEvent` shape supports this (`queued` includes `sourceRef`, which the worker has from `job.data`).

## Decisions Made

See `key-decisions` in frontmatter. All decisions documented inline in code comments at the relevant call sites.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Test bug] vi.mock() factory references hoisted ABOVE `const` declarations**

- **Found during:** Task 2 GREEN run after writing tests as specified in the plan.
- **Issue:** Vitest hoists `vi.mock()` factories to the top of the file, ABOVE `const mockAdd = ...` and `const mockInsert = ...` declarations. When the factory ran during the producer's import chain, it tried to reference `mockInsert` before initialization, throwing `ReferenceError: Cannot access 'mockInsert' before initialization`.
- **Fix:** Moved the mock fn declarations into a `vi.hoisted(() => ({ mockAdd, mockInsert, mockValues, mockReturning }))` block so they exist before the hoisted `vi.mock()` factory runs. The `vi.mock` factories then close over the hoisted refs cleanly. Behavior is identical from the test's perspective.
- **Files modified:** `src/__tests__/queue/kb-ingest.test.ts` (only the mock-declaration lines).
- **Verification:** All 5 tests pass GREEN. The fix preserves the exact test cases the plan specified — only the wiring of mock fns changed.
- **Committed in:** `03810b6` (Task 2 GREEN commit, which already included the test file edit alongside the producer implementation since the test file alone would still be RED without the producer).

---

**Total deviations:** 1 auto-fixed (1 test bug, no scope change).
**Impact on plan:** Zero scope creep. The plan's test cases are preserved; only the mock-hoist mechanic changed (a vitest API detail).

## Issues Encountered

- `pnpm typecheck` script does not exist in this repo. Used `npx tsc --noEmit` instead. Pre-existing test-runner global type errors (`describe/it/expect` undefined in `src/__tests__/security/*.test.ts`) are unrelated to this plan and were already documented in 26-01-SUMMARY's deviations. No new TypeScript errors introduced by either of this plan's new files (verified via `npx tsc --noEmit | grep kb-ingest` — empty).
- Worktree did not have `node_modules` installed — ran `pnpm install --prefer-offline` once. Standard parallel-worktree setup, not a project issue.

## User Setup Required

None. Producer is purely server-side code; no env vars beyond the existing `REDIS_URL` (already used by `getExecutionQueue()`).

## Next Phase Readiness

- **Plan 26-03 (worker handler)** is now unblocked:
  - Imports `KBIngestJobData` from `@/types/kb-ingest`
  - Subscribes to queue name `kb-ingest` (must match producer's literal — string `'kb-ingest'`)
  - Decodes base64 buffer with `Buffer.from(job.data.buffer, 'base64')` before calling `ingestDocument()`
  - Publishes `queued` event at handler start, then `processing`, then `indexed`/`failed`
- **Phase 27 (REST API)** can import `enqueueIngest` from `@/lib/queue/kb-ingest`. Must surface `MAX_INGEST_BUFFER_BYTES` violation as HTTP 413.

## Threat Surface Scan

No new surfaces beyond those documented in PLAN's `<threat_model>`:
- T-26-02-01 (DoS via oversized buffer): mitigated — size guard runs BEFORE DB insert; rejects with clear error.
- T-26-02-02 (InfoDisclosure via wrong kbId): accepted — IDOR enforcement is `ingestDocument()`'s tx-bound responsibility.
- T-26-02-03 (Tampering via sourceRef): accepted — TEXT, escaped at display layer in Phase 28.
- T-26-02-04 (Queue flood): transferred — rate limiting in Phase 29.

No threat flags raised.

## Known Stubs

None. Producer is fully wired; no placeholder data flows.

## Self-Check

- [x] FOUND: src/types/kb-ingest.ts
- [x] FOUND: src/lib/queue/kb-ingest.ts
- [x] FOUND: src/__tests__/queue/kb-ingest.test.ts
- [x] FOUND: commit 14fb861 (Task 1)
- [x] FOUND: commit 5842238 (Task 2 RED)
- [x] FOUND: commit 03810b6 (Task 2 GREEN)
- [x] All 5 unit tests pass: `pnpm test src/__tests__/queue/kb-ingest.test.ts --run` exits 0
- [x] All 7 must_haves.truths satisfied (see table above)
- [x] No new TypeScript errors on kb-ingest files (`npx tsc --noEmit | grep kb-ingest` empty)

## Self-Check: PASSED

---

*Phase: 26-document-ingestion-queue-worker-handler*
*Plan: 02 — kb-ingest queue producer*
*Completed: 2026-05-06*
