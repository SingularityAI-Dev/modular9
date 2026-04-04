---
phase: 12-package-scaffold-core-validation
plan: 01
subsystem: cli
tags: [commander, picocolors, tinyglobby, tsup, esm, nodejs, typescript]

# Dependency graph
requires:
  - phase: none
    provides: "@logic-md/core compiled dist/ — validate(), parse(), resolveImports(), resolve() APIs"
provides:
  - "@logic-md/cli ESM-only package with bin entry, tsup build pipeline, and shebang output"
  - "CLI entry point with Commander program, --version, --help, validate/lint subcommand stubs"
  - "NO_COLOR-aware color factory (picocolors) with detectColorSupport() pre-Commander-parse"
  - "LintIssue type and ValidationError re-export in shared types.ts"
  - "file:line:col formatError/formatWarning/formatSuccess output utilities"
  - "Exit code discipline: exit 0 (success/help), exit 1 (validation failure), exit 2 (usage error)"
affects: [12-02, 12-03, 13, 14, 15, 16]

# Tech tracking
tech-stack:
  added: [commander@^14.0.0, picocolors@^1.1.0, tinyglobby@^0.2.0, tsup@^8.0.0, typescript@^5.7.0, "@types/node@^22.0.0"]
  patterns:
    - "ESM-only package with type=module and NodeNext tsconfig — all relative imports use .js extensions"
    - "exitOverride() on Commander program maps unknownCommand/unknownOption/etc to process.exit(2)"
    - "program.help() called pre-parse for no-args case to guarantee exit 0"
    - "NO_COLOR env checked via process.env['NO_COLOR'] before Commander parses argv"
    - "createRequire(import.meta.url) for JSON package.json import in ESM"

key-files:
  created:
    - packages/cli/package.json
    - packages/cli/tsconfig.json
    - packages/cli/tsup.config.ts
    - packages/cli/src/cli.ts
    - packages/cli/src/types.ts
    - packages/cli/src/output/color.ts
    - packages/cli/src/output/formatter.ts
  modified:
    - package-lock.json

key-decisions:
  - "exitOverride() with code mapping: commander.help/version -> exit 0, usage error codes -> exit 2, else -> exit 1"
  - "Pre-parse no-args check (process.argv.length <= 2) calls program.help() directly to guarantee exit 0"
  - "Commander error message written once via configureOutput.writeErr — exitOverride does not re-write it"
  - "commander.help error code (not commander.helpDisplayed) is what fires when program.help() is called with exitOverride active"

patterns-established:
  - "Pattern 1 (ESM imports): All relative imports in src/ end in .js — TypeScript resolves to .ts at compile time, Node.js resolves .js at runtime"
  - "Pattern 2 (Exit codes): process.exitCode = 1 for validation failures (natural exit), process.exit(2) for usage errors, never call process.exit() in action handlers"
  - "Pattern 3 (NO_COLOR): detectColorSupport() reads process.env and process.argv directly — safe to call before Commander.parse()"
  - "Pattern 4 (Color threading): makeColors(enabled) called once at startup, Colors instance passed through to all formatters"

requirements-completed: [PKG-01, PKG-02, PKG-03, PKG-04, PKG-05, PKG-06]

# Metrics
duration: 5min
completed: 2026-04-03
---

# Phase 12 Plan 01: Package Scaffold and Build Pipeline Summary

**@logic-md/cli ESM package scaffolded with Commander.js entry point, tsup build pipeline, NO_COLOR-aware output, and file:line:col error formatting — all exit codes verified (0/1/2)**

## Performance

- **Duration:** ~5 min
- **Started:** 2026-04-03T05:31:02Z
- **Completed:** 2026-04-03T05:36:00Z
- **Tasks:** 2
- **Files modified:** 8

## Accomplishments
- Created `packages/cli/` from scratch as ESM-only `@logic-md/cli` workspace package with tsup build
- Implemented Commander.js entry point with exit code discipline (exit 2 for usage errors, 0 for help/version)
- Built NO_COLOR-aware color factory and file:line:col error/warning/success formatters
- All 5 plan verification steps pass: build, --version, --help, NO_COLOR ANSI-free, bogus-exits-2

## Task Commits

Each task was committed atomically:

1. **Task 1: Create CLI package scaffold and build pipeline** - `c2dafe9` (chore)
2. **Task 2: Create CLI entry point, types, and output utilities** - `046e77e` (feat)

**Plan metadata:** *(see final commit)*

## Files Created/Modified
- `packages/cli/package.json` - ESM-only package with bin entry `logic-md -> ./dist/cli.js`, workspace dep on `@logic-md/core`
- `packages/cli/tsconfig.json` - NodeNext module resolution, strict mode, resolveJsonModule
- `packages/cli/tsup.config.ts` - ESM output with shebang banner `#!/usr/bin/env node`
- `packages/cli/src/cli.ts` - Commander program: --version, --help, validate/lint stubs, exit code discipline
- `packages/cli/src/types.ts` - LintIssue interface, ValidationError re-export from @logic-md/core
- `packages/cli/src/output/color.ts` - makeColors(enabled) + detectColorSupport() using picocolors
- `packages/cli/src/output/formatter.ts` - formatError, formatWarning, formatSuccess functions
- `package-lock.json` - Updated with new CLI package dependencies

## Decisions Made
- Used `exitOverride()` on Commander to map error codes to exit 2 for usage errors — Commander's default exit code for its own errors is 1, not 2
- Added pre-parse no-args check (`process.argv.length <= 2 -> program.help()`) because Commander's default no-args behavior does not guarantee exit 0 when exitOverride is active
- Discovered Commander fires `commander.help` (not `commander.helpDisplayed`) when `program.help()` is called with exitOverride — updated handler accordingly
- Did not write error message in exitOverride for usage errors — Commander already wrote it via configureOutput.writeErr (avoiding duplicate output)

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Corrected Commander exit code for usage errors from 1 to 2**
- **Found during:** Task 2 (CLI entry point implementation)
- **Issue:** Plan specified exit 2 for unknown commands; Commander's default exits 1 for usage errors
- **Fix:** Added `exitOverride()` with code mapping — usage error codes exit 2, help/version exit 0
- **Files modified:** packages/cli/src/cli.ts
- **Verification:** `node dist/cli.js bogus 2>/dev/null; echo $?` outputs 2
- **Committed in:** `046e77e` (Task 2 commit)

**2. [Rule 1 - Bug] Fixed no-args exit code from 1 to 0**
- **Found during:** Task 2 verification
- **Issue:** `logic-md` with no args must exit 0 per must_haves; Commander with exitOverride exits 1 by default for no-args
- **Fix:** Added pre-parse check `if (process.argv.length <= 2) { program.help() }` — program.help() calls exitOverride with commander.help code -> exit 0
- **Files modified:** packages/cli/src/cli.ts
- **Verification:** `node dist/cli.js; echo $?` outputs 0
- **Committed in:** `046e77e` (Task 2 commit)

**3. [Rule 1 - Bug] Fixed Commander error code name in exitOverride handler**
- **Found during:** Task 2 debugging
- **Issue:** Commander fires `commander.help` (not `commander.helpDisplayed`) when program.help() is called with exitOverride active
- **Fix:** Added `commander.help` to the exit-0 condition in exitOverride handler
- **Files modified:** packages/cli/src/cli.ts
- **Verification:** All exit codes correct after fix
- **Committed in:** `046e77e` (Task 2 commit)

---

**Total deviations:** 3 auto-fixed (all Rule 1 - Bug)
**Impact on plan:** All fixes necessary for correct exit code discipline. No scope creep.

## Issues Encountered
- Commander's exitOverride changes the behavior of help and version flags — required careful code mapping to maintain correct exit codes for all scenarios
- picocolors `createColors` correctly returns a no-op color instance when enabled=false — NO_COLOR support worked without additional implementation

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- `@logic-md/cli` package builds cleanly and all output utilities are ready
- Plan 02 can implement `validate` command handler using formatError/formatWarning from formatter.ts
- Plan 03 can implement `lint` command handler using LintIssue type and formatWarning
- Blocker removed: `packages/cli/` now exists with correct ESM config

---
*Phase: 12-package-scaffold-core-validation*
*Completed: 2026-04-03*
