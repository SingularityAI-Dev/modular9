---
phase: 23-connector-fixes-carryover-verification
plan: "02"
subsystem: execution-engine
tags: [error-attribution, connector, migration, database]
dependency_graph:
  requires: []
  provides: [failed_node_id-column, connector-error-attribution]
  affects: [execution-history-table, execution-worker, inline-executor]
tech_stack:
  added: []
  patterns: [direct-db-write-in-catch-block, optional-parameter-spread]
key_files:
  created:
    - drizzle/migrations/0006_tan_thunderbolts.sql
    - drizzle/migrations/meta/0006_snapshot.json
    - src/__tests__/correctness/error-attribution.test.ts
  modified:
    - src/lib/db/schema.ts
    - src/workers/execution.worker.ts
    - src/lib/execution/inline-executor.ts
    - drizzle/migrations/meta/_journal.json
decisions:
  - "D-04: New nullable failed_node_id TEXT column on execution_history via migration 0006"
  - "D-05: Only connector failures write failedNodeId — specialist/LLM/KB handlers unchanged"
  - "Direct DB write in connector catch block (not via updateRunError) because connector errors do not propagate to outer catch"
metrics:
  duration: 3min
  completed: "2026-04-16T14:03:11Z"
  tasks_completed: 3
  tasks_total: 3
  files_modified: 7
---

# Phase 23 Plan 02: CONN-02 Error Attribution Summary

Nullable `failed_node_id` TEXT column added to `execution_history` via migration 0006; both execution paths (BullMQ worker + Vercel inline-executor) write the connector node ID on connector failure.

## What Was Done

### Task 1: Schema and Migration
Added `failedNodeId: text("failed_node_id")` to the `executionHistory` table in `src/lib/db/schema.ts`, placed after the existing `failureReason` column. Ran `drizzle-kit generate` to produce migration `0006_tan_thunderbolts.sql` containing `ALTER TABLE "execution_history" ADD COLUMN "failed_node_id" text`. Journal and snapshot metadata updated automatically.

### Task 2: Connector Error Wiring
Updated `updateRunError()` in both `src/workers/execution.worker.ts` and `src/lib/execution/inline-executor.ts` to accept an optional `failedNodeId?: string | null` parameter, spread into the `.set()` call. Added a direct `db.update(executionHistory).set({ failedNodeId: node.id })` in the connector catch blocks of both files — this is necessary because connector catch blocks do NOT throw to the outer catch (they push to nodeLogs and `continue`), so the attribution must be written immediately. The outer `updateRunError` calls remain unchanged with 3 arguments, per D-05 (connector failures only).

### Task 3: Unit Tests
Created `src/__tests__/correctness/error-attribution.test.ts` with 12 test cases using static source analysis:
- Schema verification (column exists, CONN-02 comment)
- Worker: updateRunError signature, spread pattern, connector catch write, outer catch exclusion
- Inline-executor: same 4 checks
- Scope boundary (D-05): KB and specialist error regions verified free of failedNodeId

All 12 tests pass.

## Decisions Made

1. **Direct DB write in catch block** — The connector catch blocks continue (not throw) after failure, so `updateRunError` is never called for isolated connector errors. The `failedNodeId` must be written directly in the catch block before `continue`.
2. **Optional parameter on updateRunError** — Added for future extensibility (e.g., if a connector error cascades and hits the outer catch), but currently no callers pass it.
3. **Static analysis test approach** — Since `updateRunError` is not exported, tests read source files and verify patterns rather than mocking the internal function.

## Deviations from Plan

None - plan executed exactly as written.

## Verification Results

| Check | Result |
|-------|--------|
| `failedNodeId` in schema.ts | PASS - line 152 |
| Migration 0006 SQL | PASS - `ALTER TABLE "execution_history" ADD COLUMN "failed_node_id" text` |
| Journal idx 6 | PASS - tag `0006_tan_thunderbolts` |
| Snapshot 0006 | PASS - exists |
| Worker connector catch writes `failedNodeId: node.id` | PASS - line 473 |
| Inline-executor connector catch writes `failedNodeId: node.id` | PASS - line 430 |
| Specialist/KB handlers clean | PASS - no failedNodeId in non-connector paths |
| TypeScript compilation | PASS - no new errors (pre-existing tsup/test-runner type errors in packages/) |
| Unit tests | PASS - 12/12 |

## Commits

| Task | Commit | Message |
|------|--------|---------|
| 1 | fccf500 | feat(23-02): add failed_node_id column to execution_history via migration 0006 |
| 2 | 40d48fe | feat(23-02): wire failedNodeId into connector error paths in both executors |
| 3 | f1446fb | test(23-02): add unit tests for connector error attribution (CONN-02) |

## Self-Check: PASSED

All 7 files verified present. All 3 commits verified in git log.
