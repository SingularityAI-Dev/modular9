---
phase: 12-package-scaffold-core-validation
plan: "03"
subsystem: cli
tags: [cli, lint, logic-md, commander, tinyglobby, yaml, dag]

# Dependency graph
requires:
  - phase: 12-01
    provides: CLI scaffold, Commander entry point, output utilities (formatWarning, formatSuccess, Colors)
provides:
  - "lint command: parse -> rule pipeline -> colorized advisory warnings"
  - "Three lint rules: checkMissingDescriptions, checkUnreachableSteps, checkUnusedImports"
  - "runAllRules aggregator for combining rule results"
  - "--json mode outputting LintIssue[] to stdout"
  - "--fix mode patching YAML frontmatter with placeholder descriptions"
  - "Advisory-only exit behavior: exit 0 for warnings, exit 2 for usage errors, never exit 1"
affects: [phase-14-test-command, phase-16-shell-completion]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Lint rules as pure functions: (spec, file) => LintIssue[] — composable and independently testable"
    - "runAllRules aggregator pattern for combining rule sets"
    - "process.exit(2) directly for usage errors (not program.error()) to avoid exitOverride routing issues"
    - "YAML frontmatter patch: parseYaml -> mutate doc -> stringifyYaml -> reconstruct full file"
    - "Post-fix re-lint: re-read and re-run rules after fix to report remaining issues"

key-files:
  created:
    - packages/cli/src/rules/lint-rules.ts
    - packages/cli/src/commands/lint.ts
  modified:
    - packages/cli/src/cli.ts

key-decisions:
  - "Lint uses process.exit(2) directly for no-files-matched (not program.error()) to bypass exitOverride code mapping"
  - "Fix mode patches YAML frontmatter using yaml library parse/stringify, then re-runs lint to show remaining issues"
  - "checkUnreachableSteps returns [] when DAG resolve() fails — cycle errors are validate's responsibility, not lint's"
  - "formatWarning used for both warning and info severity (info issues displayed identically, rule name distinguishes them)"

patterns-established:
  - "Lint rule signature: (spec: LogicSpec, file: string) => LintIssue[] — pure, no side effects"
  - "Advisory exit: lint findings never cause exit 1 — all lint output is exit 0"

requirements-completed: [VAL-04, VAL-05, VAL-06]

# Metrics
duration: 3min
completed: 2026-04-03
---

# Phase 12 Plan 03: Lint Command Summary

**`logic-md lint` with three advisory rules (missing descriptions, unreachable steps, unused imports), --json/--fix modes, and guaranteed exit-0 behavior for all lint findings**

## Performance

- **Duration:** ~3 min
- **Started:** 2026-04-03T19:39:57Z
- **Completed:** 2026-04-03T19:43:23Z
- **Tasks:** 2
- **Files modified:** 3

## Accomplishments
- Three lint rules implemented as pure functions composable via `runAllRules`
- Full lint command pipeline: glob expansion -> parse -> rules -> advisory output
- `--json` mode outputs clean `LintIssue[]` JSON to stdout, all other output to stderr
- `--fix` mode patches YAML frontmatter with `"TODO: Add description"` placeholders, then re-lints
- Lint is strictly advisory: exit 0 for all findings, exit 2 only for usage errors (no files matched)

## Task Commits

Each task was committed atomically:

1. **Task 1: Implement lint rules** - `8665776` (feat)
2. **Task 2: Implement lint command handler and wire into CLI** - `79e8788` (feat)

**Plan metadata:** (docs commit — see below)

## Files Created/Modified
- `packages/cli/src/rules/lint-rules.ts` - Three lint rule functions + runAllRules aggregator
- `packages/cli/src/commands/lint.ts` - registerLintCommand with glob, pipeline, fix, JSON modes
- `packages/cli/src/cli.ts` - Removed lint stub, wired registerLintCommand(program, colors)

## Decisions Made

- **process.exit(2) directly for usage errors:** `program.error()` with `{ exitCode: 2 }` routes through `exitOverride` which maps `commander.error` to exit 1 (not 2). Using `process.exit(2)` directly in the command action is the reliable path for usage errors in this CLI's architecture.
- **Post-fix re-lint:** After applying `--fix` patches, the file is re-read and rules are re-run to show any remaining issues that fix couldn't address (e.g., unreachable steps).
- **DAG errors silent in lint:** `checkUnreachableSteps` returns `[]` when `resolve()` fails — DAG cycle errors belong to `validate`, not `lint`.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Fixed exit code for usage errors**
- **Found during:** Task 2 (lint command handler)
- **Issue:** `program.error(msg, { exitCode: 2 })` was routing through `exitOverride` and exiting 1 instead of 2 because `commander.error` code wasn't in the usageErrorCodes list
- **Fix:** Changed usage error handling in lint command to call `process.stderr.write()` + `process.exit(2)` directly, bypassing Commander's error routing
- **Files modified:** packages/cli/src/commands/lint.ts
- **Verification:** `node dist/cli.js lint '/tmp/nonexistent*.logic.md'` exits 2 correctly
- **Committed in:** `79e8788` (Task 2 commit)

---

**Total deviations:** 1 auto-fixed (Rule 1 - bug in exit code routing)
**Impact on plan:** Essential for correct exit code contract. No scope creep.

## Issues Encountered

- cli.ts was updated by a linter/formatter between reads during execution (registerValidateCommand already present from Plan 02) — discovered on second read, adapted accordingly with no issues.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness
- Lint command fully functional and committed
- `logic-md validate` (Plan 02) and `logic-md lint` (Plan 03) both wired and working
- Ready for Plan 04 (init command) or Plan 05 (format command) as next CLI commands
- No blockers

## Self-Check: PASSED

- FOUND: packages/cli/src/rules/lint-rules.ts
- FOUND: packages/cli/src/commands/lint.ts
- FOUND: .planning/phases/12-package-scaffold-core-validation/12-03-SUMMARY.md
- FOUND commit 8665776 (lint rules)
- FOUND commit 79e8788 (lint command + CLI wiring)

---
*Phase: 12-package-scaffold-core-validation*
*Completed: 2026-04-03*
