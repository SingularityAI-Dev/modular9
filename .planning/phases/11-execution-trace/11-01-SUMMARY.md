---
phase: 11-execution-trace
plan: "01"
subsystem: execution
tags: [trace, sse, logic-middleware, agent-runner, MW-09, TR-01]
dependency_graph:
  requires: [08-01, 08-02, 09-01, 09-02]
  provides: [trace-collector, node-trace-sse-event]
  affects: [agent-runner, logic-middleware, execution-types]
tech_stack:
  added: []
  patterns: [TraceCollector accumulator pattern, SSE discriminated union extension]
key_files:
  created:
    - src/lib/execution/trace-collector.ts
  modified:
    - src/types/execution.ts
    - src/lib/execution/logic-middleware.ts
    - src/lib/execution/agent-runner.ts
decisions:
  - "TraceCollector initialized only when compiledStep exists — zero overhead for nodes without LOGIC.md (SDK-03)"
  - "node:trace event placed after contract validation (Step 5b) but before Step 6 — captures full execution including gate results"
  - "getTraceMetadata() added to LogicMiddleware using cached mergedSpec — no extra filesystem I/O"
  - "No-quality-gate path records retryAttempts=1 to maintain consistent trace shape"
metrics:
  duration_seconds: 239
  completed_date: "2026-04-03"
  tasks_completed: 2
  files_created: 1
  files_modified: 3
requirements: [MW-09, TR-01]
---

# Phase 11 Plan 01: Execution Trace Infrastructure Summary

**One-liner:** TraceCollector accumulator class and per-node `node:trace` SSE event emission through existing Redis pub/sub pipeline, capturing step strategy, branch decisions, quality gate results, and retry counts.

## What Was Built

### TraceCollector module (`src/lib/execution/trace-collector.ts`)

A new accumulator class that builds structured per-node execution traces during workflow runs. Exports:

- `TraceBranchDecision` — branch condition, selected branch, alternatives, and reason
- `TraceGateResult` — gate name, pass/fail, action taken, attempt number, failure message
- `TraceStepRecord` — step name, strategy, DAG level, confidence, branch decisions, gate results, retry attempts, scaffold injected flag
- `TraceEntry` — full per-node trace with nodeId, pluginId, steps, duration, and timestamp
- `TraceCollector` class — accumulates trace data with `addStepFromCompiled()`, `recordAvailableBranches()`, `addGateResult()`, `setRetryAttempts()`, and `build()`

### SSE event type (`src/types/execution.ts`)

Added `node:trace` variant to the `ExecutionEvent` discriminated union after `node:circuit-breaker`. Payload mirrors `TraceEntry` shape with full step, branch, and gate arrays.

### LogicMiddleware extension (`src/lib/execution/logic-middleware.ts`)

Added `getTraceMetadata(compiled, mergedSpec)` method that extracts reasoning strategy and available branches from the cached merged spec. Uses the spec cache — zero extra filesystem I/O.

### Agent-runner wiring (`src/lib/execution/agent-runner.ts`)

- **Step 2g:** Initializes `TraceCollector` after compile when `compiledStep` exists. Calls `addStepFromCompiled()` and `recordAvailableBranches()` using `getTraceMetadata()`.
- **Quality gate path:** After `runWithQualityGates()`, populates trace with gate failures and retry count. Records a single `all-gates` passing result when all gates pass.
- **No-gate path:** Records `retryAttempts = 1` for consistent trace shape.
- **Step 5c:** Emits `node:trace` SSE event via `onEvent()` after contract validation, before Step 6 (duration calculation). Real-time emission per-node, not batched.

## Verification Results

1. `npm run build` — passes with zero errors in new or modified files
2. `node:trace` event type exists in `ExecutionEvent` union in `execution.ts`
3. `TraceCollector` is instantiated in agent-runner when `compiledStep` is non-null
4. `node:trace` event is emitted via `onEvent()` before the node result is returned
5. Workflows without LOGIC.md produce zero trace events (`traceCollector` remains `null`)
6. Quality gate failures are recorded in the trace with gate names, actions, and attempt numbers
7. Branch decisions from `compiled.metadata.branchTaken` included with alternative branches listed

## Deviations from Plan

None — plan executed exactly as written.

## Commits

| Task | Name | Commit |
|------|------|--------|
| 1 | TraceCollector module and node:trace SSE event type | 51a82d0 |
| 2 | Wire trace emission into logic-middleware and agent-runner | 7758068 |

## Self-Check: PASSED

- `src/lib/execution/trace-collector.ts` — FOUND
- `src/types/execution.ts` (contains `node:trace`) — FOUND
- `src/lib/execution/logic-middleware.ts` (contains `getTraceMetadata`) — FOUND
- `src/lib/execution/agent-runner.ts` (contains `node:trace` emission) — FOUND
- Commit `51a82d0` — FOUND
- Commit `7758068` — FOUND
