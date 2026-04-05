---
phase: 19-compile-pipeline-and-init-tool
plan: 02
subsystem: api
tags: [mcp, logic-md, templates, yaml, frontmatter]

requires:
  - phase: 18-security-read-only-tools-and-resources
    provides: MCP server with tool registration pattern, config module with templatesDir, yaml externalization in tsup

provides:
  - logic_md_init MCP tool that generates LOGIC.md content from bundled templates
  - Frontmatter patching (name/description) using the externalized yaml package
  - Template name validation against directory listing with helpful error messages

affects:
  - 19-03-plan (integration tests for compile and init tools)
  - future tool additions that follow the same register pattern

tech-stack:
  added: []
  patterns:
    - "Template validation via directory listing (not path resolution) — safe against path traversal without guardPath"
    - "Frontmatter patching with yaml.parse/stringify — regex extract frontmatter, parse YAML, mutate, re-stringify"
    - "MCP tool returns isError:true with text description for user-facing error conditions"

key-files:
  created:
    - packages/mcp/src/tools/init.ts
  modified:
    - packages/mcp/src/tools/index.ts

key-decisions:
  - "Template names validated against readdirSync listing — no guardPath needed since template dir is server-controlled config"
  - "registerInitTool added to tools/index.ts immediately — init tool must be wired into server to be functional"

patterns-established:
  - "Init tool pattern: list available → validate input → read file → patch frontmatter → return JSON payload"

requirements-completed:
  - TOOL-06

duration: 5min
completed: 2026-04-05
---

# Phase 19 Plan 02: Init Tool Summary

**`logic_md_init` MCP tool that reads bundled LOGIC.md templates, validates template names against directory listing, patches YAML frontmatter, and returns generated content without writing to disk**

## Performance

- **Duration:** 5 min
- **Started:** 2026-04-05T09:21:31Z
- **Completed:** 2026-04-05T09:26:00Z
- **Tasks:** 1
- **Files modified:** 2

## Accomplishments
- Implemented `logic_md_init` tool in `packages/mcp/src/tools/init.ts` with full validation, frontmatter patching, and MCP response envelope
- Template name validated against `readdirSync(config.templatesDir)` listing — eliminates path traversal without needing `guardPath()`
- YAML frontmatter patching uses the externalized `yaml` package (parse → mutate → stringify) with regex extraction of frontmatter block
- Registered `registerInitTool` in `tools/index.ts` so the server exposes `logic_md_init` via MCP

## Task Commits

Each task was committed atomically:

1. **Task 1: Implement init tool with frontmatter patching** - `6276eb3` (feat)

**Plan metadata:** (to be committed with SUMMARY.md)

## Files Created/Modified
- `packages/mcp/src/tools/init.ts` - `registerInitTool` function implementing `logic_md_init` MCP tool
- `packages/mcp/src/tools/index.ts` - Added `registerInitTool` import and call in `registerAllTools`

## Decisions Made
- Template names validated against `readdirSync` listing rather than path resolution — safe without `guardPath()` since templates dir is server-controlled config
- `registerInitTool` added to `tools/index.ts` inline with task — required for tool to be discoverable via MCP `tools/list`

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Added registerInitTool to tools/index.ts**
- **Found during:** Task 1 (init tool implementation)
- **Issue:** Plan only specified creating `init.ts` but did not mention updating `tools/index.ts` — without registration the tool would be unreachable via MCP
- **Fix:** Added import and call for `registerInitTool` in `packages/mcp/src/tools/index.ts`
- **Files modified:** packages/mcp/src/tools/index.ts
- **Verification:** Build succeeds (263.58 KB bundle), `logic_md_init` now included in server's tool registry
- **Committed in:** 6276eb3 (Task 1 commit)

---

**Total deviations:** 1 auto-fixed (1 blocking)
**Impact on plan:** Fix necessary to wire the tool into the server. No scope creep.

## Issues Encountered
- `npx tsup` was not on PATH — used `packages/mcp/node_modules/.bin/tsup` directly to run build verification

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- `logic_md_init` tool is live in the MCP server bundle
- Phase 19-03 can now write integration tests covering both `logic_md_compile_step` (plan 01) and `logic_md_init` (this plan)

---
*Phase: 19-compile-pipeline-and-init-tool*
*Completed: 2026-04-05*
