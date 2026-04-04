---
phase: 12-package-scaffold-core-validation
plan: 02
subsystem: cli
tags: [commander, tinyglobby, typescript, esm, validation, exit-codes, json-output]

# Dependency graph
requires:
  - phase: 12-01
    provides: "@logic-md/cli scaffold with Commander entry point, formatError/formatSuccess output utilities"
  - phase: none
    provides: "@logic-md/core compiled dist/ — parse(), validate(), resolveImports() APIs"
provides:
  - "registerValidateCommand: full parse->validate->resolveImports pipeline with --json, --fix, exit codes"
  - "Exit code 2 via program.error() — fixed commander.error exitCode passthrough in exitOverride"
affects: [12-03, 13, 14, 15, 16]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "parse->validate->resolveImports pipeline: each stage returns discriminated union, short-circuit on first failure"
    - "--json mode: collect all errors into FileValidationError[], stringify once at end to stdout"
    - "--fix mode: direct YAML frontmatter line manipulation without yaml library (no runtime parse/stringify)"
    - "program.error({ exitCode: 2 }) requires commander.error handler in exitOverride to use supplied exitCode"
    - "stderr/stdout separation: errors and summary to stderr, success messages and JSON to stdout"

key-files:
  created:
    - packages/cli/src/commands/validate.ts
  modified:
    - packages/cli/src/cli.ts

key-decisions:
  - "validate.ts manipulates YAML frontmatter as plain text lines for --fix (not yaml.parse/stringify) — avoids restructuring valid YAML and preserves comments/formatting"
  - "commander.error exit code passthrough added to exitOverride: program.error({ exitCode: 2 }) now correctly exits 2 (previously fell through to exit 1)"
  - "FileValidationError extends ValidationError with 'file' field — JSON output includes file path in each error object for machine-readable consumption"
  - "processFile() function is synchronous — async only at action handler level (for tinyglobby glob expansion)"

# Metrics
duration: ~5min
completed: 2026-04-03
---

# Phase 12 Plan 02: Validate Command Summary

**`logic-md validate` command implemented with full parse->validate->resolveImports pipeline, --json mode producing clean ValidationError[] output, --fix for spec_version correction, and correct 0/1/2 exit codes — all 6 verification criteria pass**

## Performance

- **Duration:** ~5 min
- **Started:** 2026-04-03T19:39:43Z
- **Completed:** 2026-04-03T19:45:00Z
- **Tasks:** 2
- **Files modified:** 2

## Accomplishments
- Created `packages/cli/src/commands/validate.ts` with full validation pipeline
- Glob expansion via tinyglobby with exit 2 on no pattern match
- Three-stage pipeline: parse() -> validate() -> resolveImports() with proper error mapping
- --json mode: collect all FileValidationError[] objects, print once to stdout as JSON array
- --fix mode: patches spec_version in YAML frontmatter via direct line manipulation and re-validates
- Fixed `commander.error` exit code passthrough in exitOverride — program.error({ exitCode: 2 }) now correctly exits 2
- Removed validate stub from cli.ts, wired registerValidateCommand(program, colors)

## Task Commits

Each task was committed atomically:

1. **Task 1: Implement validate command handler** - `6b1ba80` (feat)
2. **Task 2: Wire validate command into CLI** - Included in `79e8788` (feat, alongside plan 03 lint work)

**Plan metadata:** *(see final commit)*

## Files Created/Modified
- `packages/cli/src/commands/validate.ts` — registerValidateCommand with full pipeline, --json/--fix modes, correct exit codes
- `packages/cli/src/cli.ts` — Added registerValidateCommand import and call; added commander.error exitCode passthrough in exitOverride

## Decisions Made
- Used direct YAML frontmatter line manipulation for `--fix` (not yaml.parse/stringify) — preserves formatting, avoids restructuring valid YAML
- Added `commander.error` handler in exitOverride to use the supplied `exitCode` property — required for program.error() calls from command handlers to exit 2
- FileValidationError adds `file` field to ValidationError — enables machine-readable output to include file path in each error object

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Fixed commander.error exit code passthrough in exitOverride**
- **Found during:** Task 2 end-to-end testing
- **Issue:** `program.error('No files matched', { exitCode: 2 })` triggered exitOverride with code `commander.error`, which fell through to `process.exit(1)` instead of `process.exit(2)`
- **Fix:** Added `if (err.code === 'commander.error' && typeof err.exitCode === 'number') { process.exit(err.exitCode) }` to exitOverride handler
- **Files modified:** packages/cli/src/cli.ts
- **Verification:** `node dist/cli.js validate "nonexistent-*.md" 2>/dev/null; echo $?` outputs `2`
- **Committed in:** `79e8788`

**Total deviations:** 1 auto-fixed (Rule 1 - Bug)
**Impact on plan:** Fix necessary for correct exit code discipline. No scope creep.

## Issues Encountered
- Plan 03 executor ran concurrently and committed cli.ts changes (including my Task 2 changes) as part of its own commit — Task 2 work is present in commit 79e8788 (feat(12-03))

## User Setup Required
None — no external service configuration required.

## Next Phase Readiness
- `logic-md validate` is fully functional with all required modes
- Plan 03 (lint command) already completed by concurrent executor
- Plan 04+ can build on the established validate/lint infrastructure
- Exit code discipline is now fully correct for all command paths

---
*Phase: 12-package-scaffold-core-validation*
*Completed: 2026-04-03*

## Self-Check: PASSED

- FOUND: packages/cli/src/commands/validate.ts
- FOUND: packages/cli/src/cli.ts
- FOUND: .planning/phases/12-package-scaffold-core-validation/12-02-SUMMARY.md
- FOUND commit 6b1ba80 (feat(12-02): validate command handler)
- FOUND commit 79e8788 (feat(12-03): lint command and cli.ts wiring including Task 2 changes)
