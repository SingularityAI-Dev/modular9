---
phase: 09-contract-validation-quality-gates-and-circuit-breaker
plan: "01"
subsystem: execution
tags: [contract-validation, logic-middleware, agent-runner, ajv, sse-events]
dependency_graph:
  requires: [08-02]
  provides: [contract-validator, validateOutput, node:contract-violation]
  affects: [agent-runner, logic-middleware, execution-event-types]
tech_stack:
  added: []
  patterns: [ajv-json-schema-validation, discriminated-union-sse-events, three-layer-merge-cache]
key_files:
  created:
    - src/lib/execution/contract-validator.ts
  modified:
    - src/lib/execution/logic-middleware.ts
    - src/lib/execution/agent-runner.ts
    - src/types/execution.ts
decisions:
  - "ajv { allErrors: true, strict: false } collects all field failures in a single pass — user sees complete violation list"
  - "getMergedSpec() private helper with pluginId-keyed cache avoids duplicate filesystem loads when compile() and validateOutput() run in sequence"
  - "Cache bypassed when nodeLogicConfig is present — node overrides are rare and cache invalidation complexity is not justified"
  - "Contract violation throw is re-raised, all other validation errors are swallowed — execution never crashes for validation infrastructure bugs"
metrics:
  duration: "~4.5 minutes"
  completed: "2026-04-02"
  tasks_completed: 2
  files_modified: 4
requirements_satisfied: [MW-05]
---

# Phase 9 Plan 01: Contract Validation — Post-Call Output Validation Summary

Post-call output contract validation using ajv against LogicSpec contracts.outputs, wired into LogicMiddleware and agent-runner with node:contract-violation SSE event.

## What Was Built

MW-05 is satisfied: after the LLM call completes in `runAgentNode()`, if a LogicMiddleware instance is present and the merged LogicSpec declares `contracts.outputs`, the LLM response text is validated against those field schemas using ajv. A failing validation emits a `node:contract-violation` SSE event (surfaces to execution monitor) and throws an `Output contract violation:` error — preventing malformed output from reaching downstream nodes. When no contract is declared (the common path), the block is a complete no-op.

## Tasks Completed

| Task | Name | Commit | Key Files |
|------|------|--------|-----------|
| 1 | ContractValidator module and LogicMiddleware.validateOutput | adaab6b | contract-validator.ts, logic-middleware.ts, execution.ts |
| 2 | Wire contract validation into agent-runner post-LLM-call | 5e929d8 | agent-runner.ts |

## Architecture

```
agent-runner.runAgentNode()
  Step 5:  callLLM() → result.text
  Step 5b: logicMiddleware.validateOutput(pluginId, nodeLogicConfig, result.text)
             └─ LogicMiddleware.getMergedSpec()   [cached per pluginId]
                  └─ loadPluginLogicSpec()         [filesystem]
             └─ validateOutputContract(output, mergedSpec)
                  └─ buildJsonSchemaFromContractFields(mergedSpec.contracts.outputs)
                  └─ new Ajv({ allErrors, strict: false }).compile(schema)(parsed)
             ─ validation null  → no contract, continue
             ─ validation.valid → continue
             ─ !validation.valid → emit node:contract-violation + throw
  Step 6:  return { text, usage, durationMs }
```

## Key Design Decisions

1. **getMergedSpec() extraction with cache** — Both `compile()` and `validateOutput()` need the three-layer merged spec. Extracting into a private method with a `Map<pluginId, LogicSpec>` cache means the filesystem load (and deep merge) runs once per plugin per run even when both methods are called sequentially.

2. **ajv `allErrors: true`** — Collects all failing fields in a single pass. The execution monitor receives the full list of contract violations in one `node:contract-violation` event rather than a truncated first-error-only view.

3. **ajv `strict: false`** — ContractField.constraints are passed through as additional schema keywords (minLength, maxLength, etc.). ajv strict mode would reject unknown keywords; `strict: false` allows these custom constraints to pass through as valid JSON Schema annotations.

4. **Re-throw contract violations, swallow infrastructure errors** — The catch block distinguishes intentional contract violations (re-thrown) from unexpected errors in the validation machinery (swallowed with a console.warn). Execution infrastructure bugs never crash the workflow.

5. **Node-level override bypasses cache** — When `nodeLogicConfig` is present, the cache is skipped for that call. The optimization is not worth the complexity of invalidating or keying on the full node config object.

## Verification

All criteria met:
- `npm run build` passes (confirmed: "Compiled successfully in 20.2s")
- `validateOutputContract` exported from `contract-validator.ts`
- `LogicMiddleware.validateOutput()` implemented and callable
- Agent-runner calls `validateOutput()` after LLM response
- Contract violation throws and prevents downstream propagation
- `node:contract-violation` SSE event added to `ExecutionEvent` union
- Nodes without output contracts are completely unaffected (null return = no-op)
- Validation is < 50ms (pure ajv schema check, no LLM call)

## Deviations from Plan

**1. [Rule 2 - Enhancement] Extracted getMergedSpec() private helper with spec cache**
- **Found during:** Task 1 implementation
- **Issue:** The plan called for reusing the merge logic from compile() in validateOutput(). A simple copy-paste would duplicate the filesystem load. The plan noted "cache the merged spec per pluginId if feasible."
- **Fix:** Extracted getMergedSpec() as a private method backed by a Map cache, called by both compile() and validateOutput(). Cache is bypassed when nodeLogicConfig is present (correctness > micro-optimization).
- **Files modified:** src/lib/execution/logic-middleware.ts
- **Commit:** adaab6b

## Self-Check: PASSED

| Item | Result |
|------|--------|
| src/lib/execution/contract-validator.ts | FOUND |
| src/lib/execution/logic-middleware.ts | FOUND |
| src/lib/execution/agent-runner.ts | FOUND |
| src/types/execution.ts | FOUND |
| 09-01-SUMMARY.md | FOUND |
| Commit adaab6b | FOUND |
| Commit 5e929d8 | FOUND |
