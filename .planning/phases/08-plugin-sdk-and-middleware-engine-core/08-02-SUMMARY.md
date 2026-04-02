---
phase: 08-plugin-sdk-and-middleware-engine-core
plan: 02
subsystem: execution-engine
tags: [logic-middleware, agent-runner, reasoning-scaffold, system-prompt, inline-executor, worker]
dependency_graph:
  requires: ["08-01"]
  provides: ["LogicMiddleware", "three-layer-merge-cascade", "reasoning-scaffold-injection"]
  affects: ["src/lib/execution/agent-runner.ts", "src/lib/execution/inline-executor.ts", "src/workers/execution.worker.ts"]
tech_stack:
  added: ["@logic-md/core (compileStep, ExecutionContext, CompiledStep, LogicSpec)"]
  patterns: ["middleware-injection", "three-layer-deep-merge", "graceful-degradation", "backward-compat-null-return"]
key_files:
  created:
    - src/lib/execution/logic-middleware.ts
  modified:
    - src/lib/execution/agent-runner.ts
    - src/lib/execution/inline-executor.ts
    - src/workers/execution.worker.ts
decisions:
  - "Workflow-level logicConfig cast via forward-compat approach (undefined now, field added in future phase)"
  - "LogicMiddleware always instantiated per-run — returns null when all three layers absent (no overhead)"
  - "Synthetic step injected when spec has no steps field (enables reasoning preamble from strategy-only configs)"
metrics:
  duration: "8 minutes"
  completed: "2026-04-02"
  tasks: 2
  files_modified: 4
---

# Phase 08 Plan 02: LogicMiddleware and Agent-Runner Integration Summary

LogicMiddleware class with three-layer workflow->plugin->node merge cascade, wired into agent-runner system prompt injection with full backward compatibility for LOGIC.md-free workflows.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | LogicMiddleware class with merge cascade and compile | ecb9f9a | src/lib/execution/logic-middleware.ts (new, 163 lines) |
| 2 | Wire LogicMiddleware into agent-runner | 2792dae | agent-runner.ts, inline-executor.ts, execution.worker.ts |

## What Was Built

### LogicMiddleware (`src/lib/execution/logic-middleware.ts`)

New class that wraps agent execution LLM calls with compiled reasoning scaffolds:

- **Constructor:** `new LogicMiddleware(workflowLogicConfig?: LogicSpec)` — stores the workflow-level base layer (currently always undefined, future-ready)
- **`compile(pluginId, nodeLogicConfig?): Promise<CompiledStep | null>`** — three-layer merge cascade:
  1. Workflow-level `this.workflowLogicConfig` — broadest base
  2. Plugin-level `loadPluginLogicSpec(pluginId)` — filesystem LOGIC.md
  3. Node-level `nodeLogicConfig` — most specific, wins on conflict
  - Returns `null` when ALL layers are absent (no LOGIC.md anywhere) — SDK-03 backward compat
  - Returns `null` on any compile error — graceful degradation, never crashes execution
- **`deepMerge(base, overlay)`** — plain-object recursive merge; arrays replace (no concat); primitives overlay wins

### Agent-Runner Integration

`AgentNodeParams` extended with `logicMiddleware?: LogicMiddleware`. Inside `runAgentNode()`, Step 2f added between system prompt assembly and LLM call:
- Compiles the scaffold for the current plugin+node
- Appends `compiled.systemPromptSegment` to the assembled system prompt via `'\n\n'` separator
- `finalSystemPrompt === systemPrompt` when middleware absent — zero behavioral change

### Executor Integration

Both `inline-executor.ts` and `execution.worker.ts`:
- Import `LogicMiddleware` and `LogicSpec`
- Instantiate `new LogicMiddleware(canvasLogicConfig)` once per run (canvas-level config forward-compat cast — `undefined` until canvas schema gains logicConfig field)
- Pass `logicMiddleware` to each `runAgentNode()` call

## Verification

- `npm run build` passes with no errors
- `npx tsc --noEmit` — zero production-file type errors
- Three-layer cascade: workflow (base) -> plugin LOGIC.md -> node override (wins)
- Backward compat: all existing workflows with no LOGIC.md execute identically to before
- `callLLM` signature unchanged — injection is purely string concatenation at system prompt level

## Deviations from Plan

None — plan executed exactly as written.

The only interpretation point: `canvas.logicConfig` referenced in the plan doesn't exist in `ExecutionJobData` yet. Handled via forward-compat cast to `undefined` with an explanatory comment pointing to the future phase where it will be added. The middleware handles `undefined` gracefully (skips workflow layer, still applies plugin and node layers).

## Self-Check

- [x] `src/lib/execution/logic-middleware.ts` exists (163 lines, > 80 line minimum)
- [x] `src/lib/execution/agent-runner.ts` contains `LogicMiddleware` import and usage
- [x] `src/lib/execution/inline-executor.ts` contains `LogicMiddleware` instantiation
- [x] `src/workers/execution.worker.ts` contains `LogicMiddleware` instantiation
- [x] Commits ecb9f9a and 2792dae exist
- [x] Build passes

## Self-Check: PASSED
