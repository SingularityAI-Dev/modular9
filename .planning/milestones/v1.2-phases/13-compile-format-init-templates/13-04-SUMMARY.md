---
phase: 13-compile-format-init-templates
plan: "04"
subsystem: cli
tags: [cli, init, wizard, readline, templates, yaml, scaffold]

# Dependency graph
requires:
  - phase: 13-compile-format-init-templates
    provides: "12 LOGIC.md archetype templates in packages/cli/templates/"
provides:
  - "registerInitCommand with interactive wizard mode and non-interactive --template mode"
  - "TTY guard: exits 2 with usage hint when stdin not a terminal without --template"
  - "init command wired into logic-md CLI alongside validate, lint, fmt, compile"
affects: [phase-14, phase-15, phase-16, any-phase-using-init-or-templates]

# Tech tracking
tech-stack:
  added: [node:readline/promises, yaml (parse+stringify already present)]
  patterns:
    - "Lazy template loading — templates read from disk at action time, not module load"
    - "import.meta.url → dirname resolution for TEMPLATES_DIR in compiled ESM bundle"
    - "TTY guard pattern: check process.stdin.isTTY !== true before interactive I/O"
    - "Sequential readline/promises wizard: each prompt awaited individually"

key-files:
  created:
    - packages/cli/src/commands/init.ts
  modified:
    - packages/cli/src/cli.ts

key-decisions:
  - "process.exit(2) used directly for invalid template and non-TTY guard — consistent with lint/compile file-not-found pattern"
  - "loadTemplate is lazy (called in action handler) to avoid disk reads at module load time"
  - "TEMPLATES_DIR resolved via import.meta.url dirname so it works correctly from compiled dist/cli.js"
  - "Overwrite prompt uses a second createInterface instance to avoid readline state issues after main wizard closes"
  - "yaml parse+stringify used for frontmatter mutation (name, strategy, contracts, quality_gates removal)"

patterns-established:
  - "Init command pattern: --list → --template (non-interactive) → TTY guard → wizard"
  - "Template resolution: join(__dirname, '../templates') where __dirname = dirname(fileURLToPath(import.meta.url))"

requirements-completed: [INIT-01, INIT-02, INIT-03]

# Metrics
duration: 12min
completed: 2026-04-03
---

# Phase 13 Plan 04: Init Command Summary

**`logic-md init` command with readline wizard and non-interactive `--template <name>` mode generating validated LOGIC.md files from 12 archetype templates**

## Performance

- **Duration:** 12 min
- **Started:** 2026-04-03T21:03:50Z
- **Completed:** 2026-04-03T21:15:00Z
- **Tasks:** 2
- **Files modified:** 2 (+ 1 created)

## Accomplishments
- Interactive readline/promises wizard with 7 sequential prompts (name, description, agent type, reasoning strategy, contracts, quality gates, output path)
- Non-interactive `--template <name>` mode loads archetype templates from `packages/cli/templates/` via import.meta.url resolution
- TTY guard prevents hanging in piped/CI contexts — exits 2 with usage hint when stdin is not a TTY and --template not given
- All 12 generated template files pass `logic-md validate` without errors
- `--list` mode enumerates available templates from the filesystem
- `--name` flag substitutes the `name` field in YAML frontmatter of generated files

## Task Commits

Each task was committed atomically:

1. **Task 1: Implement init command with wizard and template modes** - `d6abca6` (feat)
2. **Task 2: Wire init command into CLI and verify all modes** - `01d2867` (feat)

**Plan metadata:** (docs commit — see below)

## Files Created/Modified
- `packages/cli/src/commands/init.ts` — registerInitCommand with wizard, template, TTY guard, --list, --name, --output
- `packages/cli/src/cli.ts` — import + registration of registerInitCommand after registerCompileCommand

## Decisions Made
- `process.exit(2)` used directly for invalid template and TTY guard errors — consistent with the lint/compile file-not-found pattern established in Phase 12/13-01
- Lazy template loading — `loadTemplate()` called inside the action handler, not at module scope, to avoid unnecessary disk I/O on startup
- `TEMPLATES_DIR` resolved via `import.meta.url` dirname chain so the path resolves correctly from the compiled `dist/cli.js` bundle
- `yaml` parse+stringify used for frontmatter mutation to correctly handle name, strategy overrides and contracts/quality_gates deletion
- A second `createInterface` instance used for the overwrite confirmation prompt to avoid state issues after the main wizard readline is closed

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness
- All four Phase 13 plans complete: compile, fmt, init, templates
- Phase 13 CLI extension fully delivered: validate, lint, fmt, compile, init commands all operational
- Phase 14 (logic-md test command) can begin — WorkflowContext mock structure inspection needed before implementation (noted blocker in STATE.md)

---
*Phase: 13-compile-format-init-templates*
*Completed: 2026-04-03*
