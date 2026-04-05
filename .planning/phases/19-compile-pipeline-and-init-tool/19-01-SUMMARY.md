---
phase: 19-compile-pipeline-and-init-tool
plan: 01
subsystem: api
tags: [mcp, compiler, logic-md, typescript, zod]

# Dependency graph
requires:
  - phase: 18-security-read-only-tools-and-resources
    provides: lint.ts dual-input pattern with guardPath, path-guard security module

provides:
  - logic_md_compile_step MCP tool exposing parse->validate->compileStep pipeline
  - logic_md_compile_workflow MCP tool exposing parse->validate->compileWorkflow pipeline

affects: [20-init-tool, mcp-server-registration, integration-tests]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - parse->validate->compile pipeline for all compile tools
    - QualityGateValidator functions serialized as count (not functions over wire)
    - WorkflowContext requires totalSteps/completedSteps/dagLevels beyond ExecutionContext

key-files:
  created:
    - packages/mcp/src/tools/compile-step.ts
    - packages/mcp/src/tools/compile-workflow.ts
  modified: []

key-decisions:
  - "compile_step and compile_workflow both run validate() on raw source string (not LogicSpec) — validate() requires raw string, not parsed object"
  - "WorkflowContext totalSteps defaults to Object.keys(parseResult.data.steps ?? {}).length — computed from parsed spec when caller omits it"

patterns-established:
  - "Compile tools: parse->validate->compile pipeline with try/catch around compile call"
  - "qualityGates serialized as .length count in all compile tool responses"

requirements-completed: [TOOL-04, TOOL-05, TOOL-11]

# Metrics
duration: 3min
completed: 2026-04-05
---

# Phase 19 Plan 01: Compile Pipeline Summary

**Two MCP compile tools (compile_step, compile_workflow) exposing @logic-md/core compiler via parse->validate->compile pipeline with dual content/file_path input and safe WorkflowContext defaults**

## Performance

- **Duration:** 3 min
- **Started:** 2026-04-05T09:21:40Z
- **Completed:** 2026-04-05T09:24:19Z
- **Tasks:** 2
- **Files modified:** 2

## Accomplishments
- `logic_md_compile_step` tool compiles a single named step into systemPromptSegment, outputSchema, qualityGates count, and tokenEstimate
- `logic_md_compile_workflow` tool compiles entire spec into executionPlan array with DAG ordering, globalGates count, and fallbackPolicy
- Both tools follow the exact lint.ts dual-input pattern with guardPath security and isError returns on all failure paths

## Task Commits

Each task was committed atomically:

1. **Task 1: Implement compile_step tool** - `7a826be` (feat)
2. **Task 2: Implement compile_workflow tool** - `600c673` (feat)

**Plan metadata:** (pending docs commit)

## Files Created/Modified
- `packages/mcp/src/tools/compile-step.ts` - logic_md_compile_step MCP tool with registerCompileStepTool export
- `packages/mcp/src/tools/compile-workflow.ts` - logic_md_compile_workflow MCP tool with registerCompileWorkflowTool export

## Decisions Made
- `validate()` takes raw source string (not LogicSpec) — both tools pass `source` string to validate, then `parseResult.data` to compile functions
- WorkflowContext `totalSteps` defaults to computed step count from parsed spec when caller omits context
- WorkflowContext `currentStep` defaults to first step key in spec (not step_name as in compile_step) since workflow context spans all steps

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered
- tsup binary not on PATH; found at `packages/mcp/node_modules/.bin/tsup` — used full path to run build

## Next Phase Readiness
- Both compile tools ready for registration in MCP server index
- Phase 20 (init tool) can proceed — no blockers
- Tools not yet registered in packages/mcp/src/tools/index.ts — registration needed before end-to-end testing

---
*Phase: 19-compile-pipeline-and-init-tool*
*Completed: 2026-04-05*
