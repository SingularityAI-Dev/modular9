---
phase: 15-watch-mode-and-semantic-diff
plan: "02"
subsystem: cli
tags: [diff, microdiff, semantic-diff, structural-comparison, logic-md, validate]
dependency_graph:
  requires:
    - phase: 15-watch-mode-and-semantic-diff (plan 01)
      provides: watch command, cli.ts pattern (registerXCommand)
    - phase: 12-package-scaffold-core-validation
      provides: validate() from @logic-md/core, LogicSpec types
  provides:
    - diff-command
    - section-by-section-structural-comparison
  affects: [packages/cli/src/cli.ts]
tech-stack:
  added: [microdiff@1.5.0]
  patterns:
    - hybrid-diff-strategy (hand-iterate sections, microdiff for field-level)
    - named-array-matching (match by name property, microdiff matched pairs)
    - unix-diff-exit-codes (0=identical, 1=differences, 2=error)
    - process-exitCode-for-flush (process.exitCode=1 not process.exit(1))

key-files:
  created:
    - packages/cli/src/commands/diff.ts
  modified:
    - packages/cli/src/cli.ts
    - packages/cli/dist/cli.js

key-decisions:
  - "microdiff used for field-level comparison within sections; hand-iteration for section discovery (added/removed by key)"
  - "process.exitCode=1 used for differences so stdout output flushes before process terminates — consistent with Phase 13 fmt --check pattern"
  - "diffNamedArrays() helper takes Array<{name: string}> for reuse across contracts (inputs/outputs) and quality gates (pre/post/invariants)"
  - "YAML key ordering produces zero diff because validate() parses to LogicSpec object before comparison — structural not textual"
  - "Exit 2 for file-not-found and validation failures — consistent with Unix diff convention and existing CLI patterns"

patterns-established:
  - "registerDiffCommand(program, colors) follows the registerXCommand pattern from all prior command modules"
  - "Section sections with zero changes are omitted entirely from output"

requirements-completed: [DIFF-01, DIFF-02, DIFF-03]

duration: 5min
completed: 2026-04-04
---

# Phase 15 Plan 02: Semantic Diff Command Summary

**`logic-md diff` using microdiff for field-level comparison across 11 LogicSpec sections, with Unix diff exit codes and YAML-key-order-invariant structural comparison.**

## Performance

- **Duration:** ~5 min
- **Started:** 2026-04-04T11:04:00Z
- **Completed:** 2026-04-04T11:09:01Z
- **Tasks:** 2
- **Files modified:** 3

## Accomplishments

- `diff.ts` (290 lines): Full semantic diff command covering all LogicSpec sections
- diffNamedArrays() helper for contract inputs/outputs and all quality gate arrays
- End-to-end verified: added steps, changed fields, identical files (exit 0), different key order (exit 0), structural differences (exit 1)
- microdiff installed as runtime dependency and wired into CLI help

## Task Commits

1. **Task 1: Create semantic diff command with section-by-section comparison** - `6c9db68` (feat)
2. **Task 2: Register diff command in CLI and verify end-to-end** - `a0b7345` (feat)

**Plan metadata:** (docs commit to follow)

## Files Created/Modified

- `packages/cli/src/commands/diff.ts` - Semantic diff command with diffSpecs(), diffNamedArrays(), formatSections(), registerDiffCommand()
- `packages/cli/src/cli.ts` - Added registerDiffCommand import and call after registerWatchCommand
- `packages/cli/dist/cli.js` - Rebuilt dist output

## Decisions Made

- microdiff used for field-level changes inside sections; hand-iteration for detecting added/removed by key — hybrid approach balances precision and readability
- process.exitCode=1 used (not process.exit(1)) for differences so stdout flushes before process terminates — consistent with Phase 13 fmt --check pattern
- Exit 2 for file-not-found and validation failures, exit 1 for structural differences — matches Unix diff convention from research
- YAML key ordering differences produce exit 0 because validate() parses to typed LogicSpec before any comparison

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

Pre-existing TypeScript errors in compile.ts and watch.ts (unrelated to this plan's changes) were present before execution. No errors in diff.ts. These are out-of-scope pre-existing issues.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- Phase 15 complete: both watch and diff commands implemented and verified
- Phase 16 (shell completion / omelette integration) can proceed
- All DIFF-01/02/03 and WATCH-01/02/03/04 requirements satisfied

## Self-Check: PASSED

- packages/cli/src/commands/diff.ts: FOUND
- packages/cli/src/cli.ts: FOUND
- Commit 6c9db68: FOUND
- Commit a0b7345: FOUND

---
*Phase: 15-watch-mode-and-semantic-diff*
*Completed: 2026-04-04*
