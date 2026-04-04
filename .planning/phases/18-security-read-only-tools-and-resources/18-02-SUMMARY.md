---
phase: 18-security-read-only-tools-and-resources
plan: 02
subsystem: mcp
tags: [mcp, tools, resources, read-only, logic-md, path-guard, zod]

requires:
  - phase: 18-01
    provides: guardPath security util, runAllRules lint engine, LintIssue type, templates directory
  - phase: 17-package-scaffold-and-server-skeleton
    provides: McpServer scaffold, registerAllTools/registerAllResources stubs, tsup build config

provides:
  - logic_md_parse tool — parses LOGIC.md content or file into typed spec
  - logic_md_validate tool — validates content/file against JSON Schema
  - logic_md_lint tool — runs 3 advisory lint rules on content/file
  - logic_md_list_templates tool — lists all bundled templates with name/description/strategy
  - logic-md://schema resource — JSON Schema for LOGIC.md frontmatter validation
  - logic-md://spec resource — hardcoded markdown specification summary
  - registerAllTools wiring 4 tools
  - registerAllResources wiring 2 resources

affects: [phase-19-compile-tools, mcp-server-integration]

tech-stack:
  added: []
  patterns:
    - "content/file_path dual-input pattern: if content provided use directly, else guardPath + readFile, else isError"
    - "readOnlyHint: true annotation on all 4 tools per TOOL-09"
    - "isError: true return shape — never throw from MCP tool handlers"
    - "Module-level schema pre-computation: getSchema() called once at import time"

key-files:
  created:
    - packages/mcp/src/tools/parse.ts
    - packages/mcp/src/tools/validate.ts
    - packages/mcp/src/tools/lint.ts
    - packages/mcp/src/tools/list-templates.ts
    - packages/mcp/src/resources/schema.ts
    - packages/mcp/src/resources/spec.ts
  modified:
    - packages/mcp/src/tools/index.ts
    - packages/mcp/src/resources/index.ts

key-decisions:
  - "Lint tool: parse first, return isError on parse failure — avoids running rules on invalid AST"
  - "list-templates: readdirSync failure returns empty list (not isError) — missing dir is not an error condition"
  - "schema.ts: getSchema() called at module load time for performance — schema is static"

patterns-established:
  - "Dual-input tool pattern (content | file_path): content wins, file_path uses guardPath, neither = isError"
  - "File read errors inside tool handlers always return isError, never throw"

requirements-completed: [TOOL-01, TOOL-02, TOOL-03, TOOL-07, TOOL-09, TOOL-10, RES-01, RES-02]

duration: 3min
completed: 2026-04-05
---

# Phase 18 Plan 02: Read-Only Tools and Resources Summary

**4 read-only MCP tools (parse, validate, lint, list_templates) and 2 resources (schema, spec) registered on the McpServer, making the logic-md MCP server fully operational for LOGIC.md analysis**

## Performance

- **Duration:** ~3 min
- **Started:** 2026-04-04T23:15:55Z
- **Completed:** 2026-04-04T23:18:00Z
- **Tasks:** 2
- **Files modified:** 8

## Accomplishments

- 4 read-only tools wired into the McpServer via registerAllTools — parse, validate, lint, list_templates
- 2 MCP resources registered via registerAllResources — schema (JSON) and spec (Markdown)
- All tools use `readOnlyHint: true` annotation and return `isError: true` on failure instead of throwing
- File-path inputs in parse/validate/lint guarded by two-step `guardPath` (symlink-safe)
- tsup build and tsc --noEmit both pass cleanly

## Task Commits

1. **Task 1: Implement 4 read-only tools** - `0ecfb4a` (feat)
2. **Task 2: Implement 2 resources and wire into server** - `78e1bf2` (feat)

**Plan metadata:** (docs commit below)

## Files Created/Modified

- `packages/mcp/src/tools/parse.ts` - logic_md_parse tool using @logic-md/core parse()
- `packages/mcp/src/tools/validate.ts` - logic_md_validate tool using @logic-md/core validate()
- `packages/mcp/src/tools/lint.ts` - logic_md_lint tool using parse() + runAllRules()
- `packages/mcp/src/tools/list-templates.ts` - logic_md_list_templates tool reading config.templatesDir
- `packages/mcp/src/tools/index.ts` - wires all 4 tools via registerAllTools (was stub)
- `packages/mcp/src/resources/schema.ts` - logic-md://schema resource from getSchema()
- `packages/mcp/src/resources/spec.ts` - logic-md://spec resource with hardcoded markdown
- `packages/mcp/src/resources/index.ts` - wires both resources via registerAllResources (was stub)

## Decisions Made

- Lint tool parses first and returns isError if parse fails — prevents running rules on an invalid AST
- list-templates returns `{ templates: [] }` (not isError) when templates directory is missing — graceful fallback
- getSchema() called at module load time in schema.ts — schema is static, no reason to recompute per request

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None — TypeScript compiled clean on first attempt, tsup build succeeded.

## User Setup Required

None - no external service configuration required.

## Self-Check: PASSED

All 8 files present. Both task commits (0ecfb4a, 78e1bf2) confirmed in git log.

## Next Phase Readiness

- MCP server now fully functional: 4 tools + 2 resources registered and queryable
- Phase 19 (compile tools) can now proceed — server foundation is in place
- Blocker noted in STATE.md: WorkflowContext minimum required fields for Phase 19 compile tools still needs inspection of packages/logic-md-core/dist/index.d.ts

---
*Phase: 18-security-read-only-tools-and-resources*
*Completed: 2026-04-05*
