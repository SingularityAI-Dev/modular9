---
phase: 14-test-command-dag-simulation
plan: "02"
subsystem: cli
tags: [test-command, contract-checking, step-isolation, branch-evaluation]
dependency_graph:
  requires:
    - packages/logic-md-core/dist (compileStep, estimateTokens, evaluate, ExpressionError)
    - packages/cli/src/commands/test.ts (base DAG simulation from Plan 01)
    - packages/cli/src/types.ts (ContractCheck, BranchEval, StepTestResult, TestResult)
  provides:
    - packages/cli/src/commands/test.ts (contract checking, --step isolation, --input branch eval)
  affects:
    - All `logic-md test` invocations (new sections in output)
tech_stack:
  added: []
  patterns:
    - Schema property comparison for contract checking (output_schema vs input_schema)
    - Expression engine integration (evaluate() with {{ }} delimiter stripping)
    - Single-step isolation mode with filtered contract/branch output
    - Advisory contract failures (warnings only, never affect exit code)
key_files:
  created: []
  modified:
    - packages/cli/src/commands/test.ts
decisions:
  - "Contract failures are advisory — exit code 0 even if FAIL; only parse/validate/DAG errors exit 1"
  - "runSingleStepMode() extracted as named async function — keeps action handler clean and avoids deep nesting"
  - "{{ }} delimiters stripped before calling evaluate() — expressions authored as {{ expr }} in LOGIC.md YAML"
  - "Agent boundary contracts (spec.contracts) reported informationally only — field counts, not pass/fail"
  - "Step contract check in --step mode includes edges where step is source OR destination"
metrics:
  duration: "~3 minutes"
  completed: "2026-04-04"
  tasks: 2
  files: 1
---

# Phase 14 Plan 02: Test Command Advanced Analysis Summary

**One-liner:** Contract compatibility checking, --step single-step isolation, and --input branch condition evaluation added to `logic-md test`.

## What Was Built

Extended the `logic-md test` command with three advanced analysis features:

1. **Contract Compatibility (TEST-03):** For every DAG edge (A -> B where B `needs: [A]`), compares A's `output_schema.properties` against B's `input_schema.properties`. Reports PASS/SKIP/FAIL per edge. Failures are advisory — they never change exit code. Also reports agent boundary contract (spec.contracts) as field counts.

2. **--step Isolation (TEST-04):** When `--step <name>` is provided, validates and compiles only the named step, skips full DAG resolution, and outputs simplified single-step format with token estimate, dependencies, and relevant contract edges. Unknown step name exits 2.

3. **--input Branch Evaluation (TEST-05):** When `--input <json>` is provided, evaluates all branch `if` expressions in scope with the parsed JSON as context. Uses `evaluate()` from `@logic-md/core`, catches `ExpressionError` per branch as non-fatal. Malformed JSON exits 2. Both flags combine: `--step + --input` evaluates branches only for the named step.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Add contract compatibility checking to DAG simulation | 19c79e4 | packages/cli/src/commands/test.ts |
| 2 | Add --step isolation and --input branch evaluation | d5895e1 | packages/cli/src/commands/test.ts, packages/cli/dist/cli.js |

## Verification Results

All 6 verification criteria from the plan passed:

1. `logic-md test analyst.logic.md` — shows "Contract Compatibility:" section with SKIP for schema-less edges
2. `logic-md test --step gather_context analyst.logic.md` — shows single-step output with token count, dependencies, contracts
3. `logic-md test --step nonexistent analyst.logic.md; echo $?` — exits 2 with error message
4. `logic-md test --input '{"topic":"AI"}' analyst.logic.md` — shows normal DAG output (no branches in analyst template)
5. `logic-md test --input 'bad json' analyst.logic.md; echo $?` — exits 2 with "not valid JSON" error
6. `logic-md test --json analyst.logic.md | node -e "JSON.parse(...)"` — parses as valid JSON

## Deviations from Plan

None — plan executed exactly as written.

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

  Contract Compatibility:
    gather_context -> analyze        no schema defined                SKIP
    analyze -> synthesize            no schema defined                SKIP

  Agent Boundary Contract:
    Input fields:  0
    Output fields: 1
```

Single-step mode (`--step`):

```
Step Test: gather_context  (analyst.logic.md)
  Estimated tokens: ~90
  Dependencies: none

  Contract:
    gather_context -> analyze        SKIP (no schema defined)
```

## Self-Check: PASSED

Files confirmed on disk:
- packages/cli/src/commands/test.ts — FOUND
- packages/cli/dist/cli.js — FOUND

Commits confirmed in git log:
- 19c79e4 — FOUND
- d5895e1 — FOUND
