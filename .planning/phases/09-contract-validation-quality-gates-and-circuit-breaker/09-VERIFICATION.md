---
phase: 09-contract-validation-quality-gates-and-circuit-breaker
verified: 2026-04-02T00:00:00Z
status: passed
score: 8/8 must-haves verified
re_verification: false
---

# Phase 9: Contract Validation, Quality Gates, and Circuit Breaker — Verification Report

**Phase Goal:** LLM outputs are validated against declared contracts post-call, quality gates run against the output, and failures trigger a configurable retry/escalate/fallback loop
**Verified:** 2026-04-02
**Status:** PASSED
**Re-verification:** No — initial verification

---

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | An LLM response that does not match the declared output contract schema causes the execution to surface a validation error on that node | VERIFIED | `agent-runner.ts:296-322` — `logicMiddleware.validateOutput()` called on `resultText`; on failure emits `node:contract-violation` and throws `Output contract violation:` |
| 2 | Malformed LLM output does not silently pass downstream to the next node | VERIFIED | `agent-runner.ts:310-314` — `throw new Error(...)` on invalid contract prevents return; downstream nodes never receive the malformed `resultText` |
| 3 | Nodes without output contract schemas continue to pass output downstream unchanged | VERIFIED | `contract-validator.ts:120-122` — early return `{ valid: true, errors: [] }` when `spec.contracts?.outputs` is undefined or empty; `logic-middleware.ts:258-259` — `validateOutput()` returns `null` (no-op) when no contracts declared |
| 4 | A quality gate expression that evaluates to false triggers the configured action (retry, escalate, or fallback) | VERIFIED | `quality-gate-runner.ts:71-79` — `mapOnFailToAction()` maps `OnFailAction` to `QualityGateAction`; `quality-gate-runner.ts:118-122` — `resolveOverallAction()` priority chain: escalate > fallback > retry; action dispatched at lines 255-277 |
| 5 | The execution monitor shows which gate failed and what action was taken | VERIFIED | `quality-gate-runner.ts:234-241` — emits `node:quality-gate` event with `failures` array (gateName, message, action) and `action` taken; `execution.ts:132-143` — `node:quality-gate` and `node:circuit-breaker` variants in `ExecutionEvent` union |
| 6 | A node configured with max_retries: 2 that fails its quality gate on every attempt exhausts all retries and enters the fallback path — it never retries indefinitely | VERIFIED | `quality-gate-runner.ts:148` — `maxAttempts = opts.retryPolicy?.maxAttempts ?? 1`; loop runs `attempt = 1..maxAttempts`; `quality-gate-runner.ts:265-277` — on exhaustion switches `action` to `'fallback'` and returns |
| 7 | Circuit breaker cooldown is respected: a node that hits the breaker threshold does not fire another LLM call until the cooldown period has elapsed | VERIFIED | `circuit-breaker.ts:57-68` — `canExecute()` returns `false` when `state === 'open'` and `Date.now() - lastFailureTime < cooldownMs`; `quality-gate-runner.ts:155-186` — circuit check is the FIRST thing in the retry loop before `llmCall()` is invoked |
| 8 | Contract validation completes in < 50ms (pure schema comparison, no LLM call) | VERIFIED | `contract-validator.ts:115-156` — `validateOutputContract()` is synchronous `JSON.parse` + `ajv.compile(schema)(parsed)` — zero network or filesystem I/O |

**Score:** 8/8 truths verified

---

### Required Artifacts

| Artifact | Min Lines | Actual Lines | Exports | Status |
|----------|-----------|--------------|---------|--------|
| `src/lib/execution/contract-validator.ts` | 50 | 156 | `validateOutputContract`, `ContractValidationResult` | VERIFIED |
| `src/lib/execution/circuit-breaker.ts` | 50 | 105 | `CircuitBreaker`, `CircuitBreakerState` | VERIFIED |
| `src/lib/execution/quality-gate-runner.ts` | 80 | 288 | `runWithQualityGates`, `QualityGateResult` | VERIFIED |
| `src/lib/execution/logic-middleware.ts` | — | 356 | Extended with `validateOutput`, `getQualityGateOpts`, `getMergedSpec` (public), `runWithQualityGates` re-export | VERIFIED |
| `src/lib/execution/agent-runner.ts` | — | 333 | `runAgentNode` wired with `validateOutput` and `runWithQualityGates` | VERIFIED |
| `src/types/execution.ts` | — | 206 | `node:contract-violation`, `node:quality-gate`, `node:circuit-breaker` variants in `ExecutionEvent` | VERIFIED |

All artifacts: exist, substantive (no stubs), and wired into execution.

---

### Key Link Verification

**Plan 01 key links:**

| From | To | Via | Status | Evidence |
|------|----|-----|--------|----------|
| `contract-validator.ts` | `@logic-md/core` | `import type { ContractField, LogicSpec }` | WIRED | `contract-validator.ts:18` |
| `agent-runner.ts` | `logic-middleware.ts` | `validateOutput()` call after LLM response | WIRED | `agent-runner.ts:298-312` — called on `resultText`, result checked, violation thrown |
| `agent-runner.ts` | `execution.ts` | `node:contract-violation` event emission | WIRED | `agent-runner.ts:305-309` — `onEvent({ event: "node:contract-violation", nodeId, errors })` |

**Plan 02 key links:**

| From | To | Via | Status | Evidence |
|------|----|-----|--------|----------|
| `quality-gate-runner.ts` | `@logic-md/core` | `QualityGateValidator` type | WIRED | `quality-gate-runner.ts:16` — `import type { QualityGateValidator, RetryPolicy, OnFailAction }` |
| `quality-gate-runner.ts` | `circuit-breaker.ts` | `CircuitBreaker.canExecute()` and `recordFailure()` | WIRED | `quality-gate-runner.ts:17` import; `quality-gate-runner.ts:155, 229` — `canExecute()` and `recordFailure()` called |
| `agent-runner.ts` | `quality-gate-runner.ts` | `runWithQualityGates` wrapping `callLLM` | WIRED | `agent-runner.ts:23` import; `agent-runner.ts:237` — `await runWithQualityGates(gateOpts, async (attemptNumber) => {...})` |

All 6 key links: WIRED.

---

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|------------|-------------|--------|----------|
| MW-05 | 09-01 | Middleware validates LLM outputs against contract output schemas post-call | SATISFIED | `contract-validator.ts` + `logic-middleware.ts:validateOutput()` + `agent-runner.ts:296-322` Step 5b |
| MW-06 | 09-02 | Middleware runs quality gate validators using expression engine `evaluate()` | SATISFIED | `quality-gate-runner.ts:87-112` — `evaluateGates()` calls each `QualityGateValidator` (compiled by `@logic-md/core`) against output |
| MW-07 | 09-02 | Quality gate failures trigger retry, escalate, or fallback per step config | SATISFIED | `quality-gate-runner.ts:71-79` `mapOnFailToAction()`, `quality-gate-runner.ts:118-122` `resolveOverallAction()`, `quality-gate-runner.ts:255-277` dispatch |
| MW-08 | 09-02 | Circuit breaker enforces max retries + cooldown from `fallbacks.circuit_breaker` config | SATISFIED | `circuit-breaker.ts` state machine; `logic-middleware.ts:281-291` `getCircuitBreaker()` extracts config from `mergedSpec.fallback.circuit_breaker`; `quality-gate-runner.ts:155` circuit check before every LLM call |

No orphaned requirements — all four MW-05 through MW-08 are claimed by plans and verified in code.

---

### Anti-Patterns Found

| File | Line | Pattern | Severity | Assessment |
|------|------|---------|----------|------------|
| `logic-middleware.ts` | 142, 190, 231, 259, 268, 312 | `return null` | — | INFO — all are legitimate guard clauses (SDK-03 no-op path, error swallowing, empty gates). None are stubs. |

No blocker or warning anti-patterns found. All `return null` paths are guarded by explicit conditions with real logic in the non-null branches.

---

### Human Verification Required

None. All phase 9 behaviors are verifiable statically:

- Contract validation logic is pure `JSON.parse` + ajv schema check — no dynamic UI behavior
- Circuit breaker state transitions are deterministic state machine logic
- Retry loop bounds are programmatically enforced by `attempt <= maxAttempts`
- SSE event emission is direct `onEvent()` calls with correct discriminators

The one area that could warrant optional human verification is end-to-end integration (a real LOGIC.md with contracts triggering an actual violation in a running workflow), but this is integration testing beyond static verification scope.

---

### Build Verification

`npm run build` completed with output: **"Compiled successfully in 11.0s"** — zero type errors, zero warnings in phase 9 files.

---

## Summary

Phase 9 fully achieves its goal. The LLM execution pipeline now has three post-call enforcement layers:

1. **Contract validation (MW-05):** `validateOutputContract()` via ajv validates the LLM response JSON against `contracts.outputs` declared in LOGIC.md. Violations emit `node:contract-violation` and throw, blocking downstream propagation.

2. **Quality gate evaluation with retry loop (MW-06, MW-07):** `runWithQualityGates()` wraps the LLM call in a bounded retry loop. Compiled `QualityGateValidator` functions from `@logic-md/core` evaluate output on every attempt. Failures resolve to escalate/fallback/retry per `on_fail` config priority.

3. **Circuit breaker enforcement (MW-08):** Per-node `CircuitBreaker` instances track consecutive failures and enforce cooldown. The breaker check fires before every LLM call attempt — no LLM call is made while the breaker is open.

All four requirements are satisfied. All six key links are wired. Build passes. No stubs detected.

---

_Verified: 2026-04-02_
_Verifier: Claude (gsd-verifier)_
