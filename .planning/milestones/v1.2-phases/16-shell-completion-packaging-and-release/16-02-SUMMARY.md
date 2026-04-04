---
phase: 16-shell-completion-packaging-and-release
plan: 02
subsystem: cli
tags: [npm, packaging, global-install, tsup, bundle, gray-matter, ajv-formats, logic-md]

# Dependency graph
requires:
  - phase: 16-shell-completion-packaging-and-release (plan 01)
    provides: All 9 CLI commands including completion registered in cli.ts
  - phase: 13-compile-format-init-templates
    provides: Templates stored as static .logic.md files; import.meta.url resolution pattern
provides:
  - Unscoped npm package name logic-md enabling `npm install -g logic-md`
  - Standalone global install: @logic-md/core bundled in dist/cli.js via tsup noExternal
  - gray-matter and ajv-formats listed as runtime deps for CJS interop requires in bundled core
affects: [release, packaging, ci-cd]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Bundle workspace-only deps via tsup noExternal to avoid registry resolution failures"
    - "CJS interop runtime deps (createRequire) must be listed in package.json dependencies even when parent package is bundled"

key-files:
  created: []
  modified:
    - packages/cli/package.json
    - packages/cli/tsup.config.ts
    - packages/cli/dist/cli.js

key-decisions:
  - "Removed @logic-md/core from dependencies and bundled it via tsup noExternal — it is a private workspace package not on npm registry"
  - "Added gray-matter ^4.0.3 and ajv-formats ^3.0.1 as runtime dependencies — both are required via createRequire() CJS interop inside bundled @logic-md/core and cannot be statically bundled by tsup in ESM mode"

patterns-established:
  - "Packaging pattern: bundle private workspace deps, keep public registry deps external with explicit versions in package.json"

requirements-completed: [COMP-01, COMP-02]

# Metrics
duration: 15min
completed: 2026-04-04
---

# Phase 16 Plan 02: Packaging and Release Summary

**Package renamed to unscoped `logic-md`, @logic-md/core bundled in dist/cli.js, gray-matter and ajv-formats added as runtime deps — `npm install -g logic-md` now works fully standalone with all 9 commands and 12 templates resolving**

## Performance

- **Duration:** ~15 min
- **Started:** 2026-04-04T12:10:00Z
- **Completed:** 2026-04-04T12:25:00Z
- **Tasks:** 2
- **Files modified:** 3

## Accomplishments
- Renamed package from `@logic-md/cli` to `logic-md` (unscoped) — `npm install -g logic-md` is now the install path
- Bundled `@logic-md/core` into `dist/cli.js` via `tsup noExternal` — private workspace package no longer fetched from npm registry during global install
- Added `gray-matter` and `ajv-formats` as explicit runtime deps — these are `createRequire()` CJS interop calls inside bundled core code that cannot be statically inlined
- Verified full end-to-end: `--help` shows all 9 commands, `--version` prints 0.0.0, all three completion scripts output valid content, `init --list` shows all 12 templates, exit codes 0/2 correct
- `npm pack --dry-run` confirms 14 files: `dist/cli.js` + 12 templates + `package.json`

## Task Commits

1. **Task 1: Rename package and verify packaging** - `bea1d48` (chore)
2. **Task 2: End-to-end global install verification + auto-fixes** - `25003c4` (feat)

**Plan metadata:** (docs commit follows)

## Files Created/Modified
- `packages/cli/package.json` - Renamed to `logic-md`, removed `@logic-md/core` dep, added `gray-matter` and `ajv-formats` deps
- `packages/cli/tsup.config.ts` - Added `noExternal: ['@logic-md/core']` to bundle workspace package
- `packages/cli/dist/cli.js` - Rebuilt with @logic-md/core inlined (337KB from 63KB)

## Decisions Made
- Bundle `@logic-md/core` via tsup `noExternal`: the private workspace package (`@logic-md/core@*`) cannot be resolved from the npm registry. Bundling it is the correct approach for a standalone CLI tool.
- Add `gray-matter` and `ajv-formats` as runtime deps (not bundled): both packages use CJS `require()` via `createRequire` inside the core code. tsup's `noExternal` bundles static ESM imports but cannot inline dynamic `require()` calls made at runtime. These public packages must be present in the installed `node_modules`.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Bundled @logic-md/core and added runtime CJS interop deps**
- **Found during:** Task 2 (End-to-end global install verification)
- **Issue:** Global install failed with `E404 Not Found @logic-md/core` because `@logic-md/core@*` is a workspace-only package not published to npm. The plan did not account for this — it assumed only a package rename was needed.
- **Fix (part 1):** Added `noExternal: ['@logic-md/core']` to `tsup.config.ts` to bundle core code into `dist/cli.js`. Removed `@logic-md/core` from `package.json` dependencies.
- **Fix (part 2):** Discovered `gray-matter` (parser/validator) and `ajv-formats` (schema) are loaded via `createRequire()` CJS interop inside bundled core — cannot be statically inlined. Added both as explicit `dependencies` in `package.json`.
- **Files modified:** `packages/cli/tsup.config.ts`, `packages/cli/package.json`, `packages/cli/dist/cli.js`
- **Verification:** `npm install -g ./logic-md-0.0.0.tgz` succeeds (26 packages installed); all 9 commands work; all 12 templates resolve; correct exit codes
- **Committed in:** `25003c4` (Task 2 commit)

---

**Total deviations:** 1 auto-fixed (Rule 1 - bug: global install failure due to unresolvable workspace dependency)
**Impact on plan:** Required changes to tsup config and package.json dependency management. No scope creep — all changes directly serve the stated objective of working global install.

## Issues Encountered
- Global install failed on first attempt because `@logic-md/core@*` resolves to workspace during local dev but fails with E404 on npm registry during global install. Root cause: tsup was treating `@logic-md/core` as external (default behavior), causing npm to try fetching it from registry.
- Second install attempt failed with `Cannot find module 'gray-matter'` — identified as CJS interop via `createRequire` in parser.js, validator.js, and `ajv-formats` in schema.js. These require explicit listing as runtime dependencies.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness
- Package is ready for `npm publish` as `logic-md` unscoped
- Global install from tarball fully verified on current system
- All Phase 16 COMP-01/COMP-02 requirements met across plans 01 and 02
- No blockers for Phase 16 Plan 03 (if any) or public release

## Self-Check: PASSED

- FOUND: packages/cli/package.json
- FOUND: packages/cli/tsup.config.ts
- FOUND: packages/cli/dist/cli.js
- FOUND commit: bea1d48 (Task 1)
- FOUND commit: 25003c4 (Task 2)

---
*Phase: 16-shell-completion-packaging-and-release*
*Completed: 2026-04-04*
