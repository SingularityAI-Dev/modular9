---
phase: 13-compile-format-init-templates
plan: "03"
subsystem: cli
tags: [logic-md, templates, init, yaml, validation]

# Dependency graph
requires:
  - phase: 12-package-scaffold-core-validation
    provides: CLI scaffold with validate and lint commands
  - phase: 13-compile-format-init-templates
    provides: logic-md-core schema, ContractField, Gate, QualityGates types
provides:
  - 12 static LOGIC.md archetype template files in packages/cli/templates/
  - templates ship with npm install (package.json files field includes 'templates')
  - All 12 templates pass logic-md validate without errors (INIT-06)
affects:
  - 13-04 (init command reads templates from this directory)
  - future users of logic-md init command

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "LOGIC.md templates use canonical YAML key order: spec_version, name, description, reasoning, steps, contracts, quality_gates"
    - "quality_gates uses post_output array (not a flat array) to conform to QualityGates schema"
    - "ContractField requires only name + type; required/description are optional"

key-files:
  created:
    - packages/cli/templates/minimal.logic.md
    - packages/cli/templates/analyst.logic.md
    - packages/cli/templates/researcher.logic.md
    - packages/cli/templates/reviewer.logic.md
    - packages/cli/templates/planner.logic.md
    - packages/cli/templates/classifier.logic.md
    - packages/cli/templates/generator.logic.md
    - packages/cli/templates/validator.logic.md
    - packages/cli/templates/summarizer.logic.md
    - packages/cli/templates/orchestrator.logic.md
    - packages/cli/templates/debugger.logic.md
    - packages/cli/templates/extractor.logic.md
  modified:
    - packages/cli/package.json

key-decisions:
  - "Templates stored as static .logic.md files — no code generation, purely declarative YAML+markdown"
  - "quality_gates.post_output array used for all gate definitions (matches QualityGates schema structure)"
  - "orchestrator uses got strategy with dispatch_a/dispatch_b as independent steps sharing a plan dependency"

patterns-established:
  - "Each archetype template demonstrates a distinct reasoning strategy (cot/react/got/plan-execute)"
  - "Templates that produce structured output always declare contracts.outputs with type=object"
  - "Templates with quality gates always use quality_gates.post_output array"

requirements-completed: [INIT-04, INIT-05, INIT-06]

# Metrics
duration: 8min
completed: 2026-04-03
---

# Phase 13 Plan 03: Compile, Format, Init Templates Summary

**12 static LOGIC.md archetype templates covering cot/react/got/plan-execute strategies, all passing schema validation, shipped via npm**

## Performance

- **Duration:** 8 min
- **Started:** 2026-04-03T20:52:00Z
- **Completed:** 2026-04-03T21:00:45Z
- **Tasks:** 2
- **Files modified:** 13 (12 templates + package.json)

## Accomplishments
- Created 12 LOGIC.md archetype template files covering all required agent types
- All templates use canonical key order with `spec_version` as first YAML key
- All 12 templates pass `logic-md validate` without errors (INIT-06 satisfied)
- Updated `packages/cli/package.json` to include `templates` in the `files` field for npm distribution

## Task Commits

Both tasks were completed as part of prior phase documentation commit:

1. **Task 1: Create 12 template files and update package.json** - `dc2e6f2` (feat bundled in docs commit)
2. **Task 2: Validate all templates pass logic-md validate** - verification only, no code changes

**Plan metadata:** Pending final docs commit

## Files Created/Modified
- `packages/cli/templates/minimal.logic.md` - Single-step cot template, no contracts or quality gates
- `packages/cli/templates/analyst.logic.md` - 3-step cot: gather_context -> analyze -> synthesize
- `packages/cli/templates/researcher.logic.md` - 4-step react: define_scope -> investigate -> cross_reference -> report
- `packages/cli/templates/reviewer.logic.md` - 3-step cot: scan -> evaluate -> report_findings
- `packages/cli/templates/planner.logic.md` - 4-step plan-execute: assess -> decompose -> prioritize -> create_plan
- `packages/cli/templates/classifier.logic.md` - 3-step cot: extract_features -> classify -> validate_classification
- `packages/cli/templates/generator.logic.md` - 3-step cot: outline -> draft -> refine
- `packages/cli/templates/validator.logic.md` - 3-step cot with input contract: parse_input -> apply_rules -> produce_report
- `packages/cli/templates/summarizer.logic.md` - 3-step cot: extract_key_points -> condense -> format_summary
- `packages/cli/templates/orchestrator.logic.md` - 4-step got with parallel dispatch: plan -> (dispatch_a, dispatch_b) -> aggregate
- `packages/cli/templates/debugger.logic.md` - 4-step react: reproduce -> hypothesize -> investigate -> fix
- `packages/cli/templates/extractor.logic.md` - 3-step cot: identify_schema -> extract -> normalize
- `packages/cli/package.json` - Added `"templates"` to `files` array

## Decisions Made
- Templates stored as static .logic.md files — no runtime code generation, purely declarative YAML + markdown
- `quality_gates.post_output` array used for all gate definitions to match the schema's `QualityGates` structure
- Orchestrator uses `got` strategy with `dispatch_a`/`dispatch_b` both depending on `plan` (DAG fan-out pattern)
- validator.logic.md is the only template with an input contract (`data: object`) to demonstrate input validation
- No `quality_gates` on planner or validator (planner uses plan-execute strategy, validator has strict contracts instead)

## Deviations from Plan

None - plan executed exactly as written. All 12 template files were created with valid YAML frontmatter conforming to the LogicSpec schema, and package.json was updated as specified.

## Issues Encountered

None. All templates validated on the first attempt against `logic-md validate` with exit code 0.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness
- All 12 templates exist in `packages/cli/templates/` and pass validation
- `package.json` includes `templates` in the `files` field
- Phase 13 Plan 04 (init command) can now read from this directory using `import.meta.url` resolution
- The orchestrator template demonstrates the parallel dispatch pattern that the init command should document

---
*Phase: 13-compile-format-init-templates*
*Completed: 2026-04-03*
