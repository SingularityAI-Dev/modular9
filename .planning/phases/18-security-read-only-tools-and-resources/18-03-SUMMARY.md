---
phase: 18-security-read-only-tools-and-resources
plan: 03
subsystem: testing
tags: [mcp, testing, integration-tests, node:test, InMemoryTransport, tsup, bundling]

requires:
  - phase: 18-02
    provides: 4 tools (parse, validate, lint, list_templates), 2 resources (schema, spec), registered on McpServer
  - phase: 17-package-scaffold-and-server-skeleton
    provides: createServer(), InMemoryTransport integration test infrastructure

provides:
  - Full integration test suite for all 4 MCP tools via InMemoryTransport round-trip
  - Integration tests for both MCP resources (schema, spec)
  - isError handling test confirming error contract
  - Fixed bundling: gray-matter and yaml externalized so CJS dynamic require works
  - schema.json copied to dist/ so getSchema() path resolution works after bundling

affects: [phase-19-compile-tools, mcp-server-integration]

tech-stack:
  added: []
  patterns:
    - "tsup external:[] for CJS packages that use dynamic require('built-in') — prevents __require shim breakage"
    - "postbuild cp for JSON assets that use import.meta.url path resolution when bundled"
    - "LOGIC_MD_TEMPLATES_DIR env var override in test file for hermetic template path resolution"

key-files:
  created: []
  modified:
    - packages/mcp/tests/server.test.mjs
    - packages/mcp/tsup.config.ts
    - packages/mcp/package.json

key-decisions:
  - "Externalize gray-matter and yaml in tsup config: CJS packages using require('process') fail when wrapped in __require shim; externalizing preserves native Node.js module resolution"
  - "Copy schema.json in postbuild: getSchema() uses import.meta.url relative path which resolves to mcp/dist after bundling, not core/dist"
  - "Set LOGIC_MD_TEMPLATES_DIR in test file: hermetically resolves templates without depending on cwd"

patterns-established:
  - "InMemoryTransport test pattern: createTestClient() → callTool/readResource → JSON.parse(result.content[0].text)"
  - "CJS dep externalization pattern: gray-matter and yaml must remain external in any package bundling @logic-md/core"

requirements-completed: [TEST-01, TEST-02]

duration: 4min
completed: 2026-04-05
---

# Phase 18 Plan 03: Integration Tests for All Tools and Resources Summary

**12 passing MCP integration tests covering all 4 tools and 2 resources via InMemoryTransport, with bundling fixes for CJS dependencies that enable test execution**

## Performance

- **Duration:** ~4 min
- **Started:** 2026-04-04T23:20:32Z
- **Completed:** 2026-04-04T23:24:47Z
- **Tasks:** 2
- **Files modified:** 3

## Accomplishments

- 12 integration tests pass via `node --test` — all 4 tools and 2 resources tested end-to-end through MCP protocol
- Phase 17 baseline assertions updated: 0 tools/resources → 4 tools, 2 resources with name/URI checks
- Fixed tsup bundling: gray-matter and yaml externalized to prevent `require('process')` failure in __require shim
- Fixed schema.json path: postbuild now copies `@logic-md/core/dist/schema.json` to `mcp/dist/` so `getSchema()` resolves correctly when bundled
- All tests use correct LOGIC.md fixture conforming to JSON Schema (spec_version + name required, no additionalProperties)

## Task Commits

1. **Task 1: Update Phase 17 assertions and add tool tests** - `12187b8` (feat)

_Note: Tasks 1 and 2 were committed together as both modified the same file in one pass._

## Files Created/Modified

- `packages/mcp/tests/server.test.mjs` — Extended with 8 new tests: 5 tool tests, 2 resource tests, 1 error-handling test; Phase 17 assertions updated
- `packages/mcp/tsup.config.ts` — Added `platform: 'node'`, `external: ['gray-matter', 'yaml']` to fix CJS bundling
- `packages/mcp/package.json` — Extended postbuild to copy schema.json from core/dist to mcp/dist

## Decisions Made

- Externalize gray-matter and yaml in tsup config: when bundled with `__commonJS` shim, `require('process')` fails because the shim doesn't route Node.js built-in modules. Externalizing preserves real `require()` at runtime via Node's module resolution.
- Copy schema.json in postbuild: `getSchema()` uses `join(__dirname, 'schema.json')` where `__dirname` is derived from `import.meta.url`. After bundling, that URL points to `packages/mcp/dist/chunk-*.js`, not `@logic-md/core/dist/schema.js`, so the JSON must exist in the MCP dist.
- Set `LOGIC_MD_TEMPLATES_DIR` in test file using `new URL('../templates', import.meta.url).pathname` for hermetic resolution regardless of invocation cwd.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Fixed tsup bundling: dynamic require('process') failure**
- **Found during:** Task 1 (running tests after first test file write)
- **Issue:** `yaml` (CJS) does `require('process')` which triggers tsup's `__require` shim throwing "Dynamic require of 'process' is not supported" in ESM context
- **Fix:** Added `platform: 'node'` and `external: ['gray-matter', 'yaml']` to tsup.config.ts so CJS deps remain as real Node.js requires
- **Files modified:** `packages/mcp/tsup.config.ts`
- **Verification:** Build succeeds, test runner no longer throws on module load
- **Committed in:** 12187b8 (Task 1 commit)

**2. [Rule 3 - Blocking] Fixed schema.json path resolution after bundling**
- **Found during:** Task 1 (second test run after bundling fix)
- **Issue:** `getSchema()` in `@logic-md/core` uses `import.meta.url` relative path — after bundling, `__dirname` points to `mcp/dist/` not `core/dist/`, causing ENOENT on `schema.json`
- **Fix:** Added `cp ../logic-md-core/dist/schema.json dist/schema.json` to postbuild script in package.json
- **Files modified:** `packages/mcp/package.json`
- **Verification:** `mcp/dist/schema.json` exists after build; schema resource test passes
- **Committed in:** 12187b8 (Task 1 commit)

**3. [Rule 1 - Bug] Fixed VALID_LOGIC_MD fixture to match actual JSON Schema**
- **Found during:** Task 1 (validate tool test failure)
- **Issue:** Test fixture used `strategy: cot` at frontmatter root — schema forbids additionalProperties; also lacked required `spec_version: "1.0"`
- **Fix:** Updated fixture to use `spec_version: "1.0"`, `name: test`, `description: ...` — all valid per schema
- **Files modified:** `packages/mcp/tests/server.test.mjs`
- **Verification:** `logic_md_validate` returns `valid: true` for updated fixture
- **Committed in:** 12187b8 (Task 1 commit)

---

**Total deviations:** 3 auto-fixed (2 blocking, 1 bug)
**Impact on plan:** All auto-fixes were essential for test execution. Bundling issues were latent since Phase 18-02 didn't run tests against the bundled output. No scope creep.

## Issues Encountered

- The CJS bundling issue (gray-matter/yaml) was not visible in Phase 18-02 because no tests exercised the tool/resource implementations that call parse()/getSchema(). It surfaced here when integration tests first called these code paths through the bundled server.

## User Setup Required

None - no external service configuration required.

## Self-Check: PASSED

All files present:
- packages/mcp/tests/server.test.mjs: FOUND
- packages/mcp/tsup.config.ts: FOUND
- packages/mcp/dist/schema.json: FOUND
- .planning/phases/18-security-read-only-tools-and-resources/18-03-SUMMARY.md: FOUND

Task commit 12187b8 confirmed in git log.

## Next Phase Readiness

- MCP server fully tested: 12 integration tests covering all tools and resources
- Phase 19 (compile tools) can proceed — server foundation verified end-to-end
- Bundling fix (gray-matter/yaml externalization) must be maintained for any future `noExternal: ['@logic-md/core']` builds
- Blocker noted in STATE.md: WorkflowContext minimum required fields for Phase 19 compile tools — inspect `packages/logic-md-core/dist/index.d.ts` before Phase 19

---
*Phase: 18-security-read-only-tools-and-resources*
*Completed: 2026-04-05*
