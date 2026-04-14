---
phase: 21-build-modular9-mcp-server-claude-code-plugin
plan: 02
subsystem: packages/modular9-mcp
tags: [mcp, package-scaffold, typescript, tsup, transports]
requirements: [M9-PKG-01, M9-PKG-02]
dependency-graph:
  requires: []
  provides:
    - "@modular9/mcp package (buildable, runnable MCP server shell)"
    - "createServer() factory exposing McpServer named 'modular9'"
    - "stdio and StreamableHTTP transports"
    - "registerAllTools extension point for Plan 04"
  affects:
    - packages/modular9-mcp/
tech-stack:
  added:
    - "@modelcontextprotocol/sdk ^1.29.0"
    - "zod ^4.3.6"
    - "tsup ^8.0.0 (dev)"
    - "typescript ^5.7.0 (dev)"
    - "@types/node ^22.0.0 (dev)"
  patterns:
    - "ESM-only package with tsup-bundled dist/index.js + shebang"
    - "eager setToolRequestHandlers() so tools/list responds before any tool is registered"
    - "dual transport selection via --http CLI flag"
key-files:
  created:
    - packages/modular9-mcp/package.json
    - packages/modular9-mcp/tsconfig.json
    - packages/modular9-mcp/tsup.config.ts
    - packages/modular9-mcp/src/index.ts
    - packages/modular9-mcp/src/server.ts
    - packages/modular9-mcp/src/transport/stdio.ts
    - packages/modular9-mcp/src/transport/http.ts
    - packages/modular9-mcp/src/tools/index.ts
    - packages/modular9-mcp/dist/index.js
  modified:
    - package-lock.json
decisions:
  - "Followed packages/mcp/ pattern exactly for structure, tsconfig, tsup banner, and handler eagerness"
  - "No noExternal in tsup config (no private workspace deps)"
  - "Single entry point (src/index.ts); server.ts is internal"
  - "Default HTTP port 3001 to avoid Next.js dev server conflict"
  - "Resources subsystem deferred per Phase 21 CONTEXT.md"
  - "Committed dist/index.js to match packages/mcp/ convention"
metrics:
  duration: "~5 minutes"
  completed: 2026-04-14
  tasks: 2
  files-created: 9
---

# Phase 21 Plan 02: Modular9 MCP Server Package Scaffold — Summary

Scaffolded the `@modular9/mcp` package — a standalone, ESM-only TypeScript MCP server that mirrors the `packages/mcp/` reference implementation. The package builds to an executable `dist/index.js`, supports both stdio and StreamableHTTP transports, and already responds to MCP `initialize` and `tools/list` requests. Tool handlers are registered eagerly so `tools/list` returns `[]` before any tools are populated — Plan 04 will fill in the 8 HTTP-wrapper tools.

## Scope

Create the runnable MCP server shell for the Modular9 Claude Code integration, exactly matching the architecture of the existing LOGIC.md MCP server (`packages/mcp/`). Verify a clean build and a working MCP protocol handshake over stdio.

## What Changed

### Files Created

- **`packages/modular9-mcp/package.json`** — `@modular9/mcp@0.0.0`, `type: "module"`, bin `modular9-mcp` -> `./dist/index.js`, deps: `@modelcontextprotocol/sdk ^1.29.0`, `zod ^4.3.6`. No `@logic-md/core` dep and no postbuild schema copy.
- **`packages/modular9-mcp/tsconfig.json`** — ES2022 target, NodeNext module resolution, strict mode. Direct copy of packages/mcp/tsconfig.json.
- **`packages/modular9-mcp/tsup.config.ts`** — single entry (`src/index.ts`), ESM only, `banner: { js: '#!/usr/bin/env node' }`, `clean: true`, `platform: 'node'`. No `noExternal` and no `external`.
- **`packages/modular9-mcp/src/server.ts`** — `createServer()` returning `McpServer({ name: 'modular9', version })`. Reads version from package.json at startup. Eagerly calls the SDK's private `setToolRequestHandlers()` so `tools/list` responds with `[]` even when no tools are registered. Does NOT wire `setResourceRequestHandlers()`.
- **`packages/modular9-mcp/src/transport/stdio.ts`** — `startStdio(server)`: `StdioServerTransport` + `server.connect(transport)`.
- **`packages/modular9-mcp/src/transport/http.ts`** — `startHttp(server, port)`: `StreamableHTTPServerTransport` with `randomUUID()` session ids, wrapped in Node `http.createServer`; logs listening banner to stderr.
- **`packages/modular9-mcp/src/tools/index.ts`** — Empty `registerAllTools(server)` function. Plan 04 will add actual tool registrations here.
- **`packages/modular9-mcp/src/index.ts`** — Entry point: parses `--http` and `--port` args (default port 3001), wires graceful shutdown (SIGINT, SIGTERM, unhandledRejection, stdin close), dispatches to `startHttp` or `startStdio`.
- **`packages/modular9-mcp/dist/index.js`** — Tsup-bundled ESM output with shebang; executable. Committed to match packages/mcp convention.

### Files Modified

- **`package-lock.json`** — Workspace install wired up `@modular9/mcp` and its deps.

## Tasks

| # | Name | Commit | Status |
|---|------|--------|--------|
| 1 | Create package scaffold (package.json, tsconfig.json, tsup.config.ts) | `1350477` | complete |
| 2 | Create server.ts, transports, tools/index.ts, entry point index.ts; build | `27377d7` | complete |

## Decisions Made

- **Followed packages/mcp pattern exactly.** Structure, naming, eager handler init, StreamableHTTP (not SSE), shebang banner — all mirrored from the reference implementation per CONTEXT.md directive.
- **No noExternal.** Unlike packages/mcp which must bundle `@logic-md/core` (private workspace package), `@modular9/mcp` has only public npm deps. Keeping them external avoids duplicate-Zod / `w._parse` issues documented in Phase 17 STATE.
- **Single entry point.** Tsup `entry: ['src/index.ts']` only — `server.ts` is internal. The plan explicitly flagged `entry: ['src/index.ts', 'src/server.ts']` as a cargo-cult copy pitfall.
- **Default port 3001.** Plan specified 3001 to avoid conflict with the Next.js dev server on 3000.
- **Resources deferred.** `setResourceRequestHandlers()` and `registerAllResources()` intentionally omitted — per CONTEXT.md, MCP resources are out of scope for v1.
- **Committed dist/.** Matching packages/mcp convention (tracked, not gitignored) so the Claude Code MCP registration via `node ./packages/modular9-mcp/dist/index.js` works in fresh clones without an install+build step.

## Verification

### Build

```
$ cd packages/modular9-mcp && npm run build
CLI Building entry: src/index.ts
ESM dist/index.js 2.16 KB
ESM Build success in 43ms
> postbuild: chmod +x dist/index.js
```

### Shebang

```
$ head -1 packages/modular9-mcp/dist/index.js
#!/usr/bin/env node
```

### MCP Protocol Handshake (stdio)

Piped `initialize` -> `notifications/initialized` -> `tools/list` into the built binary:

```
{"result":{"protocolVersion":"2024-11-05","capabilities":{"tools":{"listChanged":true}},"serverInfo":{"name":"modular9","version":"0.0.0"}},"jsonrpc":"2.0","id":1}
{"result":{"tools":[]},"jsonrpc":"2.0","id":2}
```

Server identifies as `modular9`, advertises `tools.listChanged` capability, and returns an empty tools list — exactly as required for the Plan 04 tool handoff.

### Acceptance Criteria (all pass)

- `packages/modular9-mcp/` is a complete ESM-only TypeScript package
- `npm run build` produces `dist/index.js` with shebang
- Server responds to MCP initialize and tools/list
- stdio and StreamableHTTP transports are both wired
- `grep '"@modular9/mcp"' packages/modular9-mcp/package.json` passes
- `grep '"modular9-mcp"' packages/modular9-mcp/package.json` (bin) passes
- `grep "entry.*src/index.ts" packages/modular9-mcp/tsup.config.ts` passes
- `packages/modular9-mcp/tsup.config.ts` has no `noExternal` config option (comment only)
- `packages/modular9-mcp/tsconfig.json` exists
- `grep "name.*modular9" packages/modular9-mcp/src/server.ts` passes
- `grep "createServer" packages/modular9-mcp/src/index.ts` passes
- `grep "registerAllTools" packages/modular9-mcp/src/tools/index.ts` passes
- `grep "startStdio" packages/modular9-mcp/src/transport/stdio.ts` passes
- `grep "startHttp" packages/modular9-mcp/src/transport/http.ts` passes
- `grep "StreamableHTTPServerTransport" packages/modular9-mcp/src/transport/http.ts` passes

## Deviations from Plan

None - plan executed exactly as written. No Rule 1-4 triggers fired.

## Known Stubs

The empty `registerAllTools()` function in `src/tools/index.ts` is an intentional stub. Plan 04 will register the 8 HTTP-wrapper tools (`modular9_list_workflows`, `modular9_get_workflow`, `modular9_run_workflow`, `modular9_get_execution_status`, `modular9_list_templates`, `modular9_load_template`, `modular9_list_packs`, `modular9_list_plugins`). Documented inline (`// Tools will be registered in Plan 04`) and flagged in the plan's tasks - not a regression.

## Threat Flags

None. This plan adds no new network surface beyond the MCP stdio/HTTP transports which are already covered by the Phase 21 threat register (T-21-06, T-21-07, both `accept` disposition).

## Downstream Hooks

- **Plan 03** (API key auth / middleware / routes): independent - no dependency on this plan's output beyond the package existing.
- **Plan 04** (MCP tool implementations): will import `McpServer` type and register tools inside the existing empty `registerAllTools()` - no shape change needed to server.ts.
- **Plan 05** (Claude Code slash commands + settings.json registration): will reference `./packages/modular9-mcp/dist/index.js` as the MCP server command.

## Self-Check: PASSED

Files verified on disk:
- FOUND: packages/modular9-mcp/package.json
- FOUND: packages/modular9-mcp/tsconfig.json
- FOUND: packages/modular9-mcp/tsup.config.ts
- FOUND: packages/modular9-mcp/src/index.ts
- FOUND: packages/modular9-mcp/src/server.ts
- FOUND: packages/modular9-mcp/src/transport/stdio.ts
- FOUND: packages/modular9-mcp/src/transport/http.ts
- FOUND: packages/modular9-mcp/src/tools/index.ts
- FOUND: packages/modular9-mcp/dist/index.js (executable)

Commits verified in git log:
- FOUND: 1350477 feat(21-02): scaffold @modular9/mcp package
- FOUND: 27377d7 feat(21-02): implement MCP server + dual transports + entry point
