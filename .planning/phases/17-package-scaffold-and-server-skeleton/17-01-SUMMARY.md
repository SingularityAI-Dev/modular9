---
phase: 17-package-scaffold-and-server-skeleton
plan: 01
subsystem: infra
tags: [mcp, typescript, tsup, esm, modelcontextprotocol-sdk, zod]

# Dependency graph
requires:
  - phase: 16-cli-packaging-and-release
    provides: tsup/package.json scaffold pattern used directly as template

provides:
  - packages/mcp/ ESM-only workspace package with tsup build, McpServer factory, config module
  - createServer() factory that returns McpServer named 'logic-md' with stub tool/resource registration
  - Centralized config.ts reading LOGIC_MD_TEMPLATES_DIR and LOGIC_MD_MAX_FILE_SIZE
  - StdioServerTransport and StreamableHTTPServerTransport wiring stubs
  - Entry point with signal handlers and transport dispatch

affects:
  - 17-02 (transport layer)
  - 18-tools-and-resources (Phase 18 fills registerAllTools/registerAllResources)

# Tech tracking
tech-stack:
  added:
    - "@modelcontextprotocol/sdk@1.29.0 (runtime dep, external — not bundled)"
    - "zod@4.3.6 (runtime dep, external — workspace dedup)"
  patterns:
    - "ESM-only: format esm, NodeNext moduleResolution, .js import extensions throughout"
    - "noExternal for @logic-md/core only — SDK and Zod must remain external"
    - "config.ts singleton: only module reading process.env, all other modules import config"
    - "fileURLToPath(import.meta.url) for __dirname — ESM-safe, no bare __dirname"
    - "console.error / process.stderr.write only — zero console.log (stdout is JSON-RPC stream)"

key-files:
  created:
    - packages/mcp/package.json
    - packages/mcp/tsconfig.json
    - packages/mcp/tsup.config.ts
    - packages/mcp/src/config.ts
    - packages/mcp/src/server.ts
    - packages/mcp/src/tools/index.ts
    - packages/mcp/src/resources/index.ts
    - packages/mcp/src/index.ts
    - packages/mcp/src/transport/stdio.ts
    - packages/mcp/src/transport/http.ts
  modified: []

key-decisions:
  - "Use '*' instead of 'workspace:*' for @logic-md/core dep — this npm workspace uses '*' protocol (workspace:* unsupported by this npm setup)"
  - "Transport files created in this plan (not phase 17-02) since index.ts entry point requires them for the build to succeed"

patterns-established:
  - "Pattern: registerAllTools(server) and registerAllResources(server) called in createServer() — Phase 18 implements these functions"
  - "Pattern: transport/stdio.ts and transport/http.ts as thin wrappers — server factory is transport-agnostic"
  - "Pattern: version read from package.json at runtime via readFileSync — not baked at build time"

requirements-completed: [PKG-01, PKG-02, PKG-03, PKG-08, CFG-01, CFG-02]

# Metrics
duration: 3min
completed: 2026-04-04
---

# Phase 17 Plan 01: Package Scaffold and Server Skeleton Summary

**@logic-md/mcp ESM workspace package with McpServer factory (createServer()), env-config module, and transport stubs — builds to 2.21 KB via tsup with @logic-md/core bundled and SDK/Zod external**

## Performance

- **Duration:** ~3 min
- **Started:** 2026-04-04T22:17:37Z
- **Completed:** 2026-04-04T22:20:25Z
- **Tasks:** 2
- **Files modified:** 10

## Accomplishments
- Created packages/mcp/ as a valid ESM-only workspace package with tsup build config (noExternal for core only)
- Implemented createServer() factory returning McpServer named 'logic-md' with stub tool/resource registration hooks
- Centralized env var config (LOGIC_MD_TEMPLATES_DIR, LOGIC_MD_MAX_FILE_SIZE) in single config.ts module — zero direct process.env in other files
- Build produces 2.21 KB dist/index.js; Zod resolves as single version (4.3.6) for mcp workspace; zero console.log in src/

## Task Commits

Each task was committed atomically:

1. **Task 1: Create package scaffold with build config** - `90eef94` (chore)
2. **Task 2: Create server factory, config module, and stub registrations** - `862181b` (feat)

**Plan metadata:** (docs commit follows)

## Files Created/Modified
- `packages/mcp/package.json` - @logic-md/mcp ESM package with runtime deps on SDK, Zod, core
- `packages/mcp/tsconfig.json` - NodeNext module resolution for ESM sub-path imports
- `packages/mcp/tsup.config.ts` - tsup config; noExternal: ['@logic-md/core'] only
- `packages/mcp/src/config.ts` - Centralized env var config with safe ESM __dirname pattern
- `packages/mcp/src/server.ts` - createServer() factory; version read from package.json at runtime
- `packages/mcp/src/tools/index.ts` - registerAllTools() no-op stub for Phase 18
- `packages/mcp/src/resources/index.ts` - registerAllResources() no-op stub for Phase 18
- `packages/mcp/src/index.ts` - Entry point with signal handlers and transport dispatch
- `packages/mcp/src/transport/stdio.ts` - StdioServerTransport wiring
- `packages/mcp/src/transport/http.ts` - StreamableHTTPServerTransport wiring

## Decisions Made

- **Use `"*"` instead of `"workspace:*"` for @logic-md/core:** The `workspace:*` protocol caused `npm error code EUNSUPPORTEDPROTOCOL` — this monorepo uses plain `"*"` for workspace packages (matching the root package.json pattern for @logic-md/core). No functional difference in a monorepo using npm workspaces.

- **Transport files created in plan 17-01:** The tsup entry point `src/index.ts` imports stdio and http transports, so they needed to exist for the build to succeed. The alternative (a minimal index.ts stub) would have required rewriting in plan 17-02. Created them now as thin wrappers matching research patterns.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Replaced `workspace:*` with `*` for @logic-md/core dependency**
- **Found during:** Task 1 (npm install after package.json creation)
- **Issue:** `npm error code EUNSUPPORTEDPROTOCOL — Unsupported URL Type "workspace:"` — this npm workspace configuration does not support the `workspace:` protocol prefix
- **Fix:** Changed `"@logic-md/core": "workspace:*"` to `"@logic-md/core": "*"` — matching the pattern used in the root package.json
- **Files modified:** packages/mcp/package.json
- **Verification:** `npm install` succeeded; `npm ls zod --workspace=packages/mcp` shows single Zod 4.3.6 version
- **Committed in:** 90eef94 (Task 1 commit)

**2. [Rule 3 - Blocking] Created transport files ahead of plan schedule**
- **Found during:** Task 2 (build attempt)
- **Issue:** tsup entry `src/index.ts` imports `./transport/stdio.js` and `./transport/http.js` — build would fail without them
- **Fix:** Created src/transport/stdio.ts and src/transport/http.ts as thin wrappers following research patterns
- **Files modified:** packages/mcp/src/transport/stdio.ts, packages/mcp/src/transport/http.ts
- **Verification:** Build succeeds producing 2.21 KB ESM output
- **Committed in:** 862181b (Task 2 commit)

---

**Total deviations:** 2 auto-fixed (2 blocking)
**Impact on plan:** Both fixes necessary to complete the build. No scope creep — transport files are thin wrappers that plan 17-02 will not need to replace.

## Issues Encountered
None beyond the blocking deviations documented above.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- packages/mcp/ builds cleanly; createServer() is callable and returns an McpServer
- Transport stubs are complete — plan 17-02 can focus on integration testing and lifecycle management
- Phase 18 can add tools by implementing registerAllTools(server) in src/tools/index.ts

---
*Phase: 17-package-scaffold-and-server-skeleton*
*Completed: 2026-04-04*
