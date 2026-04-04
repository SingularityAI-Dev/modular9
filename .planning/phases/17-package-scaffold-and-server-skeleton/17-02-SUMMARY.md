---
phase: 17-package-scaffold-and-server-skeleton
plan: 02
subsystem: infra
tags: [mcp, typescript, node-test, inmemory-transport, integration-test, esm]

# Dependency graph
requires:
  - phase: 17-01
    provides: packages/mcp package scaffold, McpServer factory (createServer()), transport stubs

provides:
  - InMemoryTransport integration test suite (4 passing tests)
  - Eagerly-initialized tools/resources handlers so tools/list and resources/list respond with empty arrays
  - dist/server.js as secondary entry point for testing

affects:
  - 18-tools-and-resources (Phase 18 fills registerAllTools/registerAllResources — handlers already registered)

# Tech tracking
tech-stack:
  added:
    - "node:test (built-in Node.js test runner — no external dependency)"
  patterns:
    - "server.test.mjs imports from dist/server.js (post-build test, no tsx needed)"
    - "Eager handler initialization: setToolRequestHandlers() + setResourceRequestHandlers() in createServer() before first tool/resource registration"
    - "tsup multi-entry: src/index.ts (binary) + src/server.ts (library export for testing)"

key-files:
  created:
    - packages/mcp/tests/server.test.mjs
  modified:
    - packages/mcp/src/server.ts
    - packages/mcp/tsup.config.ts
    - packages/mcp/package.json

key-decisions:
  - "Eager handler initialization via private method casting — McpServer.setToolRequestHandlers() and setResourceRequestHandlers() called in createServer() before any tools/resources registered; Phase 18 tool registrations work correctly (handlers already initialized, dynamic lookup)"
  - "server.test.mjs as .mjs file importing from dist/server.js — simpler than tsx setup, no new dev dependencies"
  - "Add src/server.ts as secondary tsup entry so createServer() is importable from dist/server.js"

requirements-completed: [PKG-04, PKG-05, PKG-06, PKG-07, PKG-08, TEST-04]

# Metrics
duration: 8min
completed: 2026-04-04
---

# Phase 17 Plan 02: Transport Wiring and Integration Test Summary

**Fully functional MCP server skeleton: echo-pipe initialize test passes, 4 InMemoryTransport tests pass, SIGTERM/stdin-close exit cleanly, 1.3 KB tarball, single Zod version**

## Performance

- **Duration:** ~8 min
- **Started:** 2026-04-04T22:20:00Z
- **Completed:** 2026-04-04T22:28:00Z
- **Tasks:** 3
- **Files modified:** 4

## Accomplishments
- Verified transports and entry point from plan 17-01 work correctly: echo-pipe initialize test returns `{` as first byte (~18ms startup)
- Added eagerly-initialized tool/resource handlers in createServer() so tools/list and resources/list return empty arrays before Phase 18 populates them
- Created integration test suite (tests/server.test.mjs) with 4 passing tests via InMemoryTransport: initialize, tools/list, resources/list, server name
- All Phase 17 success criteria verified: 1.3 KB tarball, single Zod 4.3.6, clean SIGTERM/stdin-close exit, env var overrides accepted

## Task Commits

Each task was committed atomically:

1. **Task 1: Wire transports and eager handler initialization** - `6d1fda6` (feat)
2. **Task 2: InMemoryTransport integration test** - `fb06672` (feat)
3. **Task 3: Final verification** — no files changed; all criteria confirmed passing

**Plan metadata:** (docs commit follows)

## Phase 17 Success Criteria — Final Status

| Criterion | Status | Evidence |
|-----------|--------|---------|
| echo-pipe initialize → valid JSON-RPC on stdout | PASS | First byte is `{` |
| Single Zod version | PASS | `npm ls zod` shows zod@4.3.6 (deduped) |
| Pack tarball under 2MB | PASS | 1.3 KB |
| SIGTERM/stdin-close clean exit | PASS | Exit code 0 both cases |
| Env var overrides accepted | PASS | LOGIC_MD_TEMPLATES_DIR + LOGIC_MD_MAX_FILE_SIZE |
| Integration test passes | PASS | 4/4 tests via InMemoryTransport |

## Files Created/Modified
- `packages/mcp/tests/server.test.mjs` — 4-test integration suite using Node's built-in test runner and InMemoryTransport
- `packages/mcp/src/server.ts` — Eagerly calls setToolRequestHandlers() + setResourceRequestHandlers() in createServer()
- `packages/mcp/tsup.config.ts` — Added src/server.ts as secondary entry point; builds dist/server.js
- `packages/mcp/package.json` — Added "test": "node --test tests/server.test.mjs" script

## Decisions Made

- **Eager handler initialization:** McpServer only sets up tools/list and resources/list handlers when the first tool/resource is registered. Since Phase 17 has zero tools/resources, the server returned `-32601 Method not found`. Fix: cast server to access private `setToolRequestHandlers()` and `setResourceRequestHandlers()` and call them in `createServer()` before any registrations. Phase 18's tool/resource registration still works correctly (handlers already initialized, they dynamically read `_registeredTools`/`_registeredResources`).

- **Two tsup entry points:** Added `src/server.ts` as a secondary tsup entry so tests can import `createServer` from `dist/server.js`. The single-entry approach bundled `createServer` inside the binary entry point with no export.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] McpServer not responding to tools/list and resources/list with empty server**
- **Found during:** Task 2 (running integration tests)
- **Issue:** `client.listTools()` returned `MCP error -32601: Method not found` — McpServer only registers the tools/list handler when the first tool is added via `.tool()`; same for resources/list
- **Fix:** Call private `setToolRequestHandlers()` and `setResourceRequestHandlers()` in `createServer()` via TypeScript casting before any tool/resource registration
- **Files modified:** packages/mcp/src/server.ts
- **Commit:** 6d1fda6

**2. [Rule 3 - Blocking] createServer() not importable from dist (single tsup entry)**
- **Found during:** Task 2 (writing integration test)
- **Issue:** tsup's single entry point (`src/index.ts`) bundles `createServer` internally without exporting it; test needed to import it
- **Fix:** Added `src/server.ts` as a secondary tsup entry; produces `dist/server.js` exporting `createServer()`
- **Files modified:** packages/mcp/tsup.config.ts
- **Commit:** 6d1fda6

---

**Total deviations:** 2 auto-fixed (1 bug, 1 blocking)
**Impact on plan:** Both fixes necessary for integration test to work. Phase 18 unaffected — eager handler initialization is transparent to tool/resource registration.

## Issues Encountered
None beyond the auto-fixed deviations documented above.

## User Setup Required
None.

## Next Phase Readiness
- Phase 17 complete: MCP server skeleton fully functional, all success criteria passing
- Phase 18 can implement registerAllTools(server) and registerAllResources(server) — handlers already registered, tools/resources will appear dynamically in list responses
- Run `npm run build --workspace=packages/mcp && npm test --workspace=packages/mcp` to verify at any time

---
*Phase: 17-package-scaffold-and-server-skeleton*
*Completed: 2026-04-04*
