---
phase: 27-rest-api-mcp-slash-command
plan: "03"
subsystem: worker
tags: [kb-ingest, redis, rpush, document-fk, bullmq]
dependency_graph:
  requires: [27-02]
  provides: [kb-events-list-populated, documentId-threaded-to-chunks, retry-cleanup-fk-based]
  affects: [27-06-sse-route, kb-api-08-cascade-delete]
tech_stack:
  added: []
  patterns: [rpush-expire-dual-write, non-fatal-catch-inner-try]
key_files:
  created:
    - src/__tests__/workers/kb-progress-rpush.test.ts
  modified:
    - src/workers/execution.worker.ts
decisions:
  - "Export publishKBProgress for testability (export keyword added to private async function)"
  - "RPUSH failure is non-fatal: inner try/catch logs [kb-worker] RPUSH events list failed and continues"
  - "documentId pass-through test scenarios left as .todo — BullMQ handler not directly callable; coverage via UAT"
metrics:
  duration_seconds: 346
  completed_date: "2026-05-08T07:18:58Z"
  tasks_completed: 2
  files_modified: 2
---

# Phase 27 Plan 03: Worker KB Progress Dual-Write + documentId Thread-Through Summary

**One-liner:** publishKBProgress gains RPUSH+EXPIRE dual-write for Upstash SSE polling; worker handler threads documentId to ingestDocument and uses FK for retry chunk cleanup.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Patch publishKBProgress to dual-write PUBLISH + RPUSH | 43f2e3a | src/workers/execution.worker.ts, src/__tests__/workers/kb-progress-rpush.test.ts |
| 2 | Pass documentId to ingestDocument; use FK for retry cleanup | 487683b | src/workers/execution.worker.ts |

## What Was Built

### Task 1: publishKBProgress dual-write

`publishKBProgress` in `src/workers/execution.worker.ts` was publish-only. It now:

1. Calls `pub.publish(channel, serialized)` — existing ioredis pub/sub path (self-host SSE consumer)
2. Calls `pub.rpush(listKey, serialized)` — NEW; feeds `kb:<kbId>:events` list (Vercel Upstash LRANGE polling)
3. Calls `pub.expire(listKey, 600)` — NEW; 10-minute TTL caps list growth (D-20, mitigates T-27-03-02)
4. RPUSH failure is non-fatal: caught in inner try/catch, logged as `[kb-worker] RPUSH events list failed for kb=${kbId} event=${event.type}:`, continues
5. Function exported as `export async function publishKBProgress` for unit testability

Test coverage: `src/__tests__/workers/kb-progress-rpush.test.ts` — 4 passing `it()` tests:
- pub.publish called with correct channel + serialized JSON
- pub.rpush called with `kb:kb-1:events` + same serialized JSON
- pub.expire called with `kb:kb-1:events` and `600`
- RPUSH rejection does not throw; primary publish path unaffected

### Task 2: ingestDocument + retry cleanup

Two surgical edits to the `kbIngestWorker` handler:

**Edit 1 — ingestDocument call site (line 1089):**
```typescript
// Before:
result = await ingestDocument({ kbId, userId, sourceRef, buffer, mimeType })
// After:
result = await ingestDocument({ kbId, userId, sourceRef, buffer, mimeType, documentId })
```
`documentId` was already destructured from `job.data` at line 1026 — no new destructure needed.

**Edit 2 — Retry idempotency cleanup (lines 1038-1042):**
```typescript
// Before (fragile metadata-string matching):
await db.delete(knowledgeChunks).where(
  and(
    eq(knowledgeChunks.knowledgeBaseId, kbId),
    sql`${knowledgeChunks.metadata}->>'source' = ${sourceRef}`,
  ),
)
// After (FK-based, idempotent, correct):
await db
  .delete(knowledgeChunks)
  .where(eq(knowledgeChunks.documentId, documentId))
```

## Acceptance Criteria Verification

| Criterion | Status |
|-----------|--------|
| `grep "rpush(listKey"` matches | PASS (line 961) |
| `grep "expire(listKey, 600)"` matches | PASS (line 962) |
| `grep "RPUSH events list failed"` matches | PASS (line 965) |
| `pub.publish(channel, serialized)` preserved | PASS (line 956) |
| 4 passing `it()` tests in publishKBProgress describe | PASS |
| `grep "ingestDocument(...documentId}"` matches | PASS (line 1089) |
| `grep "eq(knowledgeChunks.documentId"` matches | PASS (line 1042) |
| `grep "metadata.*->>'source'"` returns zero matches | PASS (0 matches) |
| `pnpm exec tsc --noEmit` no errors in execution.worker.ts | DEFERRED — 2 type errors resolve when Plan 02 (schema + ingest.ts) is merged; dependency as expected for wave 1 parallel execution |

## Deviations from Plan

### Auto-added: Export for testability (Rule 2)

**1. [Rule 2 - Missing critical functionality] Added `export` keyword to publishKBProgress**
- **Found during:** Task 1 TDD RED phase
- **Issue:** `publishKBProgress` was a private async function; test could not import and call it directly to assert dual-write behavior
- **Fix:** Added `export` keyword: `export async function publishKBProgress(...)`. Minimally invasive, directly enables the 4 unit tests specified in the plan
- **Files modified:** src/workers/execution.worker.ts (1 keyword change)
- **Commit:** 43f2e3a

### Documented: TypeScript errors pending Plan 02 merge

The two type errors (`knowledgeChunks.documentId` does not exist, `documentId` not in `IngestParams`) are **expected pre-merge state** in wave 1 parallel execution. Plan 02 (executed in worktree `agent-aac5596f2d749dda0`) adds the column to schema.ts and the parameter to IngestParams. Once the wave merges, these errors resolve automatically. This is documented in the commit message and not a bug.

### Not implemented: documentId pass-through unit tests (plan-sanctioned .todo)

The plan explicitly permits leaving scenarios 2a and 2b as `.todo()` if the BullMQ handler is not directly callable. Since `kbIngestWorker` is created via `new Worker(...)` with the processor callback passed inline (not exported), there is no viable hook to call it in isolation without full BullMQ + Redis infrastructure. The plan says: "if neither is feasible, leave these two scenarios as `.todo()` and rely on the 4 publish tests + UAT for full coverage." Both are marked `.todo` with a rationale comment in the test file.

## Known Stubs

None. The RPUSH implementation is complete and wired. The documentId pass-through is complete. No placeholder values.

## Threat Surface Scan

No new network endpoints introduced. Changes are internal to the BullMQ worker process:
- RPUSH to `kb:<kbId>:events` — same Redis trust boundary as existing PUBLISH; EXPIRE 600 mitigates T-27-03-02 (unbounded list growth)
- DELETE with FK clause — scoped to `documentId` from job payload; IDOR check via `kbId` + Phase 25's `ingestDocument` kbId ownership verification at ingest.ts L57-64

## Self-Check: PASSED

| Check | Result |
|-------|--------|
| src/__tests__/workers/kb-progress-rpush.test.ts exists | FOUND |
| 27-03-SUMMARY.md exists | FOUND |
| Commit 43f2e3a (publishKBProgress dual-write) | FOUND |
| Commit 487683b (documentId pass-through) | FOUND |
