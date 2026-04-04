---
phase: 14-test-command-dag-simulation
plan: "01"
subsystem: cli
tags: [test-command, dag-simulation, token-estimation, json-output]
dependency_graph:
  requires:
    - packages/logic-md-core/dist (parse, validate, resolve, compileStep, estimateTokens)
    - packages/cli/src/output/color.ts
    - packages/cli/src/output/formatter.ts
  provides:
    - packages/cli/src/commands/test.ts (registerTestCommand — DAG simulation + output)
    - packages/cli/src/types.ts (TestResult, StepTestResult, ContractCheck, BranchEval)
  affects:
    - packages/cli/src/cli.ts (test command registered)
tech_stack:
  added: []
  patterns:
    - DAG level iteration with parallelGroup tracking
    - ExecutionContext mock with zeroed values for compileStep
    - Dual output mode: human-readable colored text vs --json machine-readable
key_files:
  created:
    - packages/cli/src/commands/test.ts
  modified:
    - packages/cli/src/types.ts
    - packages/cli/src/cli.ts
decisions:
  - "test.ts uses process.exitCode = 1; return pattern (not process.exit(1)) for parse/validate/dag failures — consistent with other commands"
  - "ParseError cast to ValidationError via as unknown as ValidationError — pre-existing pattern mismatch in core types, same issue exists in compile.ts"
  - "Token warning threshold set to 4000 tokens — above this shows yellow warning in human-readable mode"
  - "compileStep failure caught and handled gracefully — step still reported with 0 tokens and warning"
metrics:
  duration: "~3 minutes"
  completed: "2026-04-04"
  tasks: 2
  files: 3
---

# Phase 14 Plan 01: Test Command DAG Simulation Summary

**One-liner:** `logic-md test` command with full DAG simulation, per-step token estimation, and dual human-readable/JSON output modes.

## What Was Built

Implemented the `logic-md test` command — the core differentiator of the CLI. Given a `.logic.md` file, it:

1. Parses and validates the file
2. Resolves the step dependency DAG into ordered levels
3. Compiles each step with a minimal `ExecutionContext`
4. Estimates token count per step
5. Outputs either colored human-readable execution plan or machine-readable JSON

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Create test command with DAG simulation and output formatting | 2bd84e5 | packages/cli/src/commands/test.ts, packages/cli/src/types.ts |
| 2 | Wire test command into CLI and verify end-to-end | 91dbb71 | packages/cli/src/cli.ts |

## Verification Results

All verification criteria passed:

- `npx tsc -p packages/cli/tsconfig.json --noEmit` — only pre-existing errors (fdir/picomatch declaration, compile.ts ParseError cast); test.ts has no type errors
- `logic-md test packages/cli/templates/analyst.logic.md` — shows DAG plan with 3 levels, token estimates, exits 0
- `logic-md test --json packages/cli/templates/analyst.logic.md` — outputs valid JSON TestResult with steps/dagLevels/contractIssues, exits 0
- `logic-md test nonexistent.logic.md` — outputs "error: file not found: nonexistent.logic.md" to stderr, exits 2
- `logic-md test packages/cli/templates/minimal.logic.md` — handles single-step DAG, exits 0

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] ParseError/ValidationError type mismatch in test.ts**
- **Found during:** Task 1 type checking
- **Issue:** `formatError()` expects `ValidationError` (which has required `path` field) but `parse()` returns `ParseError` (no `path`). Same pre-existing issue in `compile.ts`.
- **Fix:** Cast `err as unknown as ValidationError` — a safe cast since `formatError` only uses `message`, `line`, `column` fields which both types share
- **Files modified:** packages/cli/src/commands/test.ts
- **Commit:** 2bd84e5

## Human-Readable Output Format

```
DAG Execution Plan: analyst.logic.md
  Steps: 3  Levels: 3

  Level 0 (sequential):
    ✓ gather_context               ~90 tokens
  Level 1 (sequential):
    ✓ analyze                      ~84 tokens
  Level 2 (sequential):
    ✓ synthesize                   ~89 tokens
```

Steps with `estimatedTokens > 4000` display yellow `⚠` icon and warning text instead of green `✓`.

## Self-Check: PASSED

All created files confirmed on disk:
- packages/cli/src/commands/test.ts — FOUND
- packages/cli/src/types.ts — FOUND
- packages/cli/src/cli.ts — FOUND

All task commits confirmed in git log:
- 2bd84e5 — FOUND
- 91dbb71 — FOUND
