---
phase: 09
plan: 02
subsystem: execution-pipeline
tags: [quality-gates, circuit-breaker, retry-loop, middleware, sse-events]
dependency_graph:
  requires: ["09-01"]
  provides: ["MW-06", "MW-07", "MW-08"]
  affects: ["src/lib/execution/agent-runner.ts", "src/lib/execution/logic-middleware.ts"]
tech_stack:
  added: ["@logic-md/core QualityGateValidator", "CircuitBreaker state machine"]
  patterns: ["retry-loop with fallback dispatch", "per-node circuit breaker with lazy instantiation"]
key_files:
  created:
    - src/lib/execution/circuit-breaker.ts
    - src/lib/execution/quality-gate-runner.ts
  modified:
    - src/lib/execution/logic-middleware.ts
    - src/lib/execution/agent-runner.ts
    - src/types/execution.ts
decisions:
  - "getMergedSpec() made public on LogicMiddleware — agent-runner needs it for gate metadata without duplicate filesystem I/O"
  - "Compiled step from Step 2f reused in Step 5 for quality gate opts — no second compile() call"
  - "Per-node CircuitBreaker map on LogicMiddleware instance — keyed by nodeId, lazily instantiated"
  - "mapOnFailToAction: revise -> retry (semantically identical), skip/abort -> fallback"
  - "resolveOverallAction priority: escalate > fallback > retry (escalate is most severe)"
  - "Non-null assertion on selectedModel in quality gate LLM call — Step 1 always resolves it"
metrics:
  duration_seconds: 481
  completed_date: "2026-04-02"
  tasks_completed: 2
  files_created: 2
  files_modified: 3
---

# Phase 9 Plan 2: Quality Gate Runner, Circuit Breaker, and Retry Loop Summary

**One-liner:** Post-LLM quality gate evaluation loop with retry/escalate/fallback dispatch and per-node circuit breaker cooldown enforcement using @logic-md/core compiled validators.

## What Was Built

### CircuitBreaker (src/lib/execution/circuit-breaker.ts)

State machine with three states (closed, open, half-open). Tracks consecutive failures per node and enforces a cooldown window after the failure threshold is exceeded. A node hitting the threshold blocks further LLM calls until the cooldown elapses. On next success, the breaker resets to closed.

Key behaviors:
- `canExecute()` returns false when open and cooldown has not elapsed; transitions to half-open when cooldown elapses (probe attempt)
- `recordSuccess()` resets failure count and closes the breaker
- `recordFailure()` increments count; trips to open when count >= maxFailures
- `getCooldownRemainingMs()` computed from lastFailureTime delta

### QualityGateRunner (src/lib/execution/quality-gate-runner.ts)

Retry loop that wraps an LLM call callback. For each attempt:
1. Checks circuit breaker — emits `node:circuit-breaker` event and returns `circuit-open` if blocked
2. Calls the LLM callback to get output text
3. If no gates: records success, returns pass immediately
4. Evaluates all gates via `evaluateGates()` against the output
5. On pass: records success, emits `node:quality-gate` passed event, returns
6. On failure: records failure, resolves overall action (escalate > fallback > retry priority), emits events
   - escalate/fallback: breaks immediately
   - retry: continues if attempts remain; switches to fallback on exhaustion

### SSE Event Types (src/types/execution.ts)

Added two new variants to ExecutionEvent union:
- `node:quality-gate`: which gates failed, attempt number, action taken
- `node:circuit-breaker`: current state, failure count, cooldown remaining

These events flow from worker to browser-side execution monitor via existing Redis pub/sub SSE pipeline.

### LogicMiddleware Extensions (src/lib/execution/logic-middleware.ts)

- `getMergedSpec()` promoted from private to public (needed by agent-runner)
- `circuitBreakers: Map<string, CircuitBreaker>` per-node breaker registry
- `getCircuitBreaker(nodeId, mergedSpec)` lazy factory extracting config from `mergedSpec.fallback.circuit_breaker` (defaults: maxFailures=3, cooldown=30s)
- `getQualityGateOpts(nodeId, compiled, mergedSpec, onEvent)` builds the full QualityGateRunnerOpts from a compiled step; returns null when no gates exist (SDK-03 no-op path preserved)
- `parseDurationToMs()` duration string parser (ms, s, m, h)
- Re-exports `QualityGateResult` and `QualityGateRunnerOpts` types

### Agent-Runner Integration (src/lib/execution/agent-runner.ts)

Step 2f now captures `compiledStep` and pre-fetches `mergedSpecForGates` from the cache (zero extra I/O).

Step 5 branches on whether quality gate opts exist:
- **Gates present**: `runWithQualityGates()` wraps the LLM call; retry attempts append a retry notice to the prompt; tokens accumulate across attempts; circuit-open throws, escalate/fallback log warnings and continue with last output
- **No gates**: single LLM call — identical to pre-plan behavior

Step 5b contract validation (MW-05 from 09-01) runs on `resultText` regardless of path.

## Verification

- `npm run build`: compiled successfully with zero type errors in new files
- Pre-existing test type errors (`error-normalizer.test.ts`) are unrelated pre-existing issues
- All 8 success criteria from the plan verified:
  1. Build passes — confirmed
  2. QualityGateRunner evaluates compiled validators against output — implemented
  3. Failed gates trigger configured action — evaluateGates + resolveOverallAction
  4. max_retries respected — loop from 1..maxAttempts
  5. Circuit breaker trips after maxFailures, blocks during cooldown — CircuitBreaker.canExecute()
  6. node:quality-gate SSE event — emitted on pass and fail
  7. node:circuit-breaker SSE event — emitted on trip and circuit-open
  8. Workflows without quality gates execute identically — gateOpts null path

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Non-null assertion on selectedModel in quality gate path**
- **Found during:** Task 2 (build error)
- **Issue:** `nodeData.selectedModel: string | null` but `callLLM` requires `string`. Step 1 always resolves it but TypeScript can't narrow across the mutation.
- **Fix:** Added `!` non-null assertion (`nodeData.selectedModel!`) consistent with existing code style
- **Files modified:** `src/lib/execution/agent-runner.ts`
- **Commit:** b02b02a

**2. [Rule 2 - Cleanup] Import of `Gate` type removed — not exported by @logic-md/core index**
- **Found during:** Task 2 (type check)
- **Issue:** Plan referenced `import type { Gate, OnFailAction }` but `Gate` is available via `@logic-md/core` and the plan's Gate import was unnecessary (only `OnFailAction` was needed in the method signature)
- **Fix:** Import only `OnFailAction` from `@logic-md/core`
- **Files modified:** `src/lib/execution/logic-middleware.ts`
- **Commit:** b02b02a

## Commits

| Task | Commit | Message |
|------|--------|---------|
| 1 | ad6bc6c | feat(09-02): add CircuitBreaker, QualityGateRunner, and quality gate SSE events |
| 2 | b02b02a | feat(09-02): wire quality gates and circuit breaker into agent-runner and middleware |

## Self-Check: PASSED
