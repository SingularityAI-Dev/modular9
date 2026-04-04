# Phase 17: Package Scaffold and Server Skeleton - Research

**Researched:** 2026-04-04
**Domain:** @modelcontextprotocol/sdk v1.29.0 — new ESM TypeScript package in existing npm workspaces monorepo
**Confidence:** HIGH

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| PKG-01 | packages/mcp/ exists as ESM-only TypeScript package with tsconfig, tsup bundling, and workspace dependency on @logic-md/core | tsup config pattern taken directly from packages/cli/; `"type": "module"` and `NodeNext` module resolution documented |
| PKG-02 | Package bundles @logic-md/core via tsup noExternal (private workspace package not on npm) | Verified via CLI precedent: `noExternal: ['@logic-md/core']`; SDK must NOT be in noExternal |
| PKG-03 | McpServer factory creates server with name "logic-md", version from package.json, and tool/resource registrations | SDK v1.29.0 `McpServer` API verified directly from installed node_modules; `registerTool` / `registerResource` are the non-deprecated methods |
| PKG-04 | Server starts via stdio transport as default (`npx @logic-md/mcp`) | `StdioServerTransport` from `@modelcontextprotocol/sdk/server/stdio.js` — confirmed file exists in installed SDK |
| PKG-05 | Server starts via StreamableHTTP transport with `--http` flag (replaces deprecated SSE) | Class is `StreamableHTTPServerTransport` from `@modelcontextprotocol/sdk/server/streamableHttp.js` — confirmed in SDK v1.29.0; NOT `NodeStreamableHTTPServerTransport` (old name) |
| PKG-06 | Process lifecycle handles SIGINT/SIGTERM gracefully with transport cleanup | Node.js signal handlers + stdin close handler pattern documented |
| PKG-07 | Server startup completes in <500ms | No heavyweight initialization; `@logic-md/core` is pure functions; McpServer instantiation is synchronous |
| PKG-08 | All logging uses stderr (never stdout — stdout is the JSON-RPC stream) | `console.error` only; confirmed production pitfall with CVE-adjacent incidents |
| CFG-01 | LOGIC_MD_TEMPLATES_DIR environment variable overrides default templates directory | src/config.ts singleton pattern; all process.env access centralized |
| CFG-02 | LOGIC_MD_MAX_FILE_SIZE environment variable sets max file size to parse (default 1MB) | Same config module; integer parsing with parseInt + fallback default |
| TEST-04 | Server initialization test verifies tool and resource registration via tools/list and resources/list | `InMemoryTransport.createLinkedPair()` + `Client` from SDK; both confirmed in installed SDK |
</phase_requirements>

---

## Summary

Phase 17 creates `packages/mcp/` from scratch — it does not exist in the monorepo today. The package is an ESM-only TypeScript package following the same build pattern as `packages/cli/` but adding `@modelcontextprotocol/sdk` as a runtime dependency. The SDK is already installed at v1.29.0 in the workspace root (pulled in by shadcn). The phase does NOT implement any tools yet — it proves the scaffold is sound by making `initialize`, `tools/list`, and `resources/list` respond correctly over both transports.

The critical distinction from prior research documentation: the SDK v1.29.0 class name is `StreamableHTTPServerTransport` (not `NodeStreamableHTTPServerTransport`). This was the name in earlier SDK versions; it was renamed. The import path remains `@modelcontextprotocol/sdk/server/streamableHttp.js`. Also confirmed: `server.tool()` and `server.resource()` are now deprecated in v1.29.0; the correct methods are `server.registerTool()` and `server.registerResource()`.

The Zod situation is: the workspace root has Zod v4.3.6. The `vercel` package pulls in Zod v3.22.4 as its own install, but that is a separate resolved version in vercel's subtree — `npm ls zod` shows it as a non-deduped subtree entry, not a conflict at the workspace level. Adding `@logic-md/mcp` with `"zod": "^4.3.6"` in its own dependencies will deduplicate correctly. The success criterion of "exactly one resolved Zod version" applies to the mcp package's own dependency graph, not the entire monorepo tree.

**Primary recommendation:** Copy `packages/cli/` package structure, replace `commander` with a minimal `process.argv` check, add `@modelcontextprotocol/sdk` as a dependency, wire `StdioServerTransport` as default and `StreamableHTTPServerTransport` as `--http` mode, verify with `npm ls zod --workspace=packages/mcp`, and confirm with the echo pipe test before writing any tools.

---

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| @modelcontextprotocol/sdk | 1.29.0 (already installed in workspace) | MCP server framework — McpServer, transports, InMemoryTransport, Client | The only official Anthropic TypeScript MCP SDK; provides all protocol machinery |
| tsup | ^8.0.0 (devDep, same as CLI) | Bundle src/ to dist/; noExternal for @logic-md/core | Already used in CLI; identical tsup version required |
| TypeScript | ^5.7.0 (devDep, same as CLI) | Source compilation | Same as CLI and core |
| @types/node | ^22.0.0 (devDep, same as CLI) | Node.js built-in type declarations | Same as CLI |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| zod | ^4.3.6 (workspace, runtime dep) | Tool input schema construction | Listed in package.json dependencies so it resolves at runtime via node_modules |
| @logic-md/core | workspace:* | All business logic (parse, validate, compileStep, compileWorkflow, getSchema) | Bundled via noExternal; source of all tool handlers |
| node:http, node:path, node:fs, node:crypto | built-in | HTTP server for StreamableHTTP mode, path security, file ops, UUID generation | Zero additional deps required |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| StreamableHTTPServerTransport | SSEServerTransport | SSE is deprecated (spec 2025-03-26); confirmed SDK bug #1405 silently overwrites _transport |
| McpServer.registerTool() | McpServer.tool() | tool() is deprecated in SDK v1.29.0 — TypeScript will emit warnings |
| process.argv parsing (manual) | commander | commander is overkill for 2 flags (--http, --port); adds a dependency the MCP package doesn't need |
| noExternal: ['@logic-md/core'] | shipping core as peerDependency | @logic-md/core is not on npm; peers would fail to resolve outside monorepo |

**Installation:**
```bash
# From monorepo root — creates packages/mcp/ as workspace package
mkdir -p packages/mcp
cd packages/mcp
# Create package.json, tsconfig.json, tsup.config.ts manually (see patterns below)
# Then from monorepo root:
npm install
```

The SDK does NOT need a new `npm install` — it is already at v1.29.0 in `node_modules/` (pulled by shadcn). Adding it to `packages/mcp/package.json` dependencies causes npm workspaces to deduplicate it.

---

## Architecture Patterns

### Recommended Project Structure
```
packages/mcp/
├── package.json              # @logic-md/mcp, "type": "module", bin: logic-md-mcp
├── tsconfig.json             # NodeNext module + moduleResolution
├── tsup.config.ts            # format: ['esm'], noExternal: ['@logic-md/core']
└── src/
    ├── index.ts              # Entry: parse --http/--port, startStdio or startHttp
    ├── server.ts             # createServer() — McpServer + registerAll()
    ├── config.ts             # All process.env access with defaults
    ├── tools/
    │   └── .gitkeep          # Phase 18 fills this
    ├── resources/
    │   └── .gitkeep          # Phase 18 fills this
    └── transport/
        ├── stdio.ts          # startStdio(server)
        └── http.ts           # startHttp(server, port)
```

Phase 17 creates the scaffold files only. `src/tools/` and `src/resources/` are empty stubs with placeholder exports so that `createServer()` can call a `registerAllTools(server)` function that is initially a no-op.

### Pattern 1: package.json
**What:** ESM-only package with bin entry, runtime dependencies for SDK and Zod, devDeps for build tools.

```json
{
  "name": "@logic-md/mcp",
  "version": "0.0.0",
  "type": "module",
  "bin": {
    "logic-md-mcp": "./dist/index.js"
  },
  "exports": {
    ".": "./dist/index.js"
  },
  "files": ["dist", "templates"],
  "scripts": {
    "build": "tsup",
    "postbuild": "chmod +x dist/index.js",
    "dev": "tsup --watch"
  },
  "dependencies": {
    "@logic-md/core": "workspace:*",
    "@modelcontextprotocol/sdk": "^1.29.0",
    "zod": "^4.3.6"
  },
  "devDependencies": {
    "@types/node": "^22.0.0",
    "tsup": "^8.0.0",
    "typescript": "^5.7.0"
  }
}
```

**Important:** `@logic-md/core` with `"workspace:*"` ensures npm workspaces resolves it locally. The `workspace:` protocol requires npm v7+.

### Pattern 2: tsup.config.ts
**What:** Identical to CLI config except entry point is `src/index.ts` not `src/cli.ts`. The `banner` shebang applies globally to the single entry point — correct for this package since there is only one output file.

```typescript
// packages/mcp/tsup.config.ts
import { defineConfig } from 'tsup'

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm'],
  clean: true,
  shims: false,
  banner: { js: '#!/usr/bin/env node' },
  noExternal: ['@logic-md/core'],
  // SDK and Zod are NOT in noExternal — they are public npm packages
})
```

### Pattern 3: tsconfig.json
**What:** NodeNext module resolution for ESM sub-path imports. All SDK imports need `.js` extension suffixes even in TypeScript source.

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "outDir": "dist",
    "rootDir": "src"
  },
  "include": ["src/**/*"]
}
```

### Pattern 4: McpServer factory — createServer()
**What:** Transport-agnostic factory that registers all tools and resources. Phase 17: tools/resources are empty stubs. Tests call `createServer()` directly without transports.

```typescript
// src/server.ts
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join, dirname } from 'node:path'

// Read version from package.json at startup (not build time)
const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)
const pkg = JSON.parse(
  readFileSync(join(__dirname, '../package.json'), 'utf8')
) as { version: string }

export function createServer(): McpServer {
  const server = new McpServer({
    name: 'logic-md',
    version: pkg.version,
  })
  // Phase 18 will call registerAllTools(server) and registerAllResources(server) here
  return server
}
```

**Note on version:** Reading package.json at startup (not hardcoded) means the version in `tools/list` responses always matches the published package version.

### Pattern 5: StdioServerTransport wiring
**What:** 3-line wrapper. stdio transport blocks — `server.connect()` does not resolve until the transport closes.

```typescript
// src/transport/stdio.ts
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'

export async function startStdio(server: McpServer): Promise<void> {
  const transport = new StdioServerTransport()
  await server.connect(transport)
}
```

### Pattern 6: StreamableHTTPServerTransport wiring
**What:** Creates a Node.js http server and routes all requests to the MCP transport. The class name in SDK v1.29.0 is `StreamableHTTPServerTransport` (NOT `NodeStreamableHTTPServerTransport`). Import path: `@modelcontextprotocol/sdk/server/streamableHttp.js`.

```typescript
// src/transport/http.ts
import { createServer as createHttpServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'

export async function startHttp(server: McpServer, port: number): Promise<void> {
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: () => randomUUID(),
  })
  await server.connect(transport)

  const httpServer = createHttpServer((req, res) => {
    transport.handleRequest(req, res).catch((err: unknown) => {
      process.stderr.write(`HTTP handler error: ${String(err)}\n`)
    })
  })

  httpServer.listen(port, () => {
    process.stderr.write(`@logic-md/mcp listening on http://localhost:${port}\n`)
  })
}
```

### Pattern 7: Entry point with lifecycle management
**What:** The entry point is the only place that touches process.argv, signal handlers, and transport selection. All logging goes to stderr.

```typescript
// src/index.ts
import { createServer } from './server.js'
import { startStdio } from './transport/stdio.js'
import { startHttp } from './transport/http.js'

const useHttp = process.argv.includes('--http')
const portIdx = process.argv.indexOf('--port')
const port = portIdx !== -1 ? parseInt(process.argv[portIdx + 1]!, 10) : 3000

// Graceful shutdown
process.on('SIGINT', () => process.exit(0))
process.on('SIGTERM', () => process.exit(0))
process.on('unhandledRejection', (reason) => {
  process.stderr.write(`Unhandled rejection: ${String(reason)}\n`)
  process.exit(1)
})

// Stdin close = client disconnected (stdio mode)
process.stdin.on('close', () => process.exit(0))

const server = createServer()

if (useHttp) {
  await startHttp(server, port)
} else {
  await startStdio(server)
}
```

### Pattern 8: config.ts — env var reading
**What:** Single module that reads all process.env values with defaults. No tool or transport reads process.env directly.

```typescript
// src/config.ts
import { fileURLToPath } from 'node:url'
import { join, dirname } from 'node:path'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

export const config = {
  // LOGIC_MD_TEMPLATES_DIR overrides the default bundled templates directory
  templatesDir: process.env.LOGIC_MD_TEMPLATES_DIR
    ?? join(__dirname, '../templates'),

  // LOGIC_MD_MAX_FILE_SIZE sets max file size in bytes (default 1MB)
  maxFileSize: process.env.LOGIC_MD_MAX_FILE_SIZE
    ? parseInt(process.env.LOGIC_MD_MAX_FILE_SIZE, 10)
    : 1_000_000,
} as const
```

### Pattern 9: Integration test with InMemoryTransport (TEST-04)
**What:** Full protocol round-trip test — calls `tools/list` and `resources/list` via the MCP protocol, not by inspecting internal state. Import path for InMemoryTransport: `@modelcontextprotocol/sdk/inMemory.js`. Import path for Client: `@modelcontextprotocol/sdk/client/index.js`.

```typescript
// tests/server.test.ts (or vitest equivalent)
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { createServer } from '../src/server.js'

async function createTestClient() {
  const server = createServer()
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
  await server.connect(serverTransport)

  const client = new Client({ name: 'test-client', version: '0.0.0' })
  await client.connect(clientTransport)
  return client
}

// TEST-04: tools/list and resources/list respond
const client = await createTestClient()
const toolsResult = await client.listTools()
console.assert(Array.isArray(toolsResult.tools), 'tools is an array')

const resourcesResult = await client.listResources()
console.assert(Array.isArray(resourcesResult.resources), 'resources is an array')
```

Phase 17 has zero registered tools and zero resources — the test verifies that the server responds to both list calls without error, returning empty arrays.

### Anti-Patterns to Avoid
- **`tool()` instead of `registerTool()`:** `server.tool()` is deprecated in SDK v1.29.0. TypeScript will emit deprecation warnings. Use `server.registerTool()` and `server.registerResource()`.
- **`NodeStreamableHTTPServerTransport` import:** This was the class name in earlier SDK docs. In SDK v1.29.0 it is `StreamableHTTPServerTransport`. Using the old name causes `ImportError` at runtime.
- **`format: ['cjs', 'esm']` in tsup:** The SDK is ESM-only with a CJS-incompatible dependency (`pkce-challenge`). CJS output fails at runtime with `ERR_REQUIRE_ESM`.
- **`noExternal: ['@modelcontextprotocol/sdk']`:** Bundling the SDK causes duplicate Zod instances and `w._parse is not a function` errors. SDK must be an external dependency.
- **Any `console.log()` in src/:** Corrupts the stdio JSON-RPC stream. MCP host receives non-JSON, reports "connection closed". Use `console.error()` or `process.stderr.write()` exclusively.
- **`process.stdin.resume()` without close handler:** Orphans the process after the client exits. Always add `process.stdin.on('close', () => process.exit(0))`.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| MCP protocol framing | Custom JSON-RPC parser | McpServer from @modelcontextprotocol/sdk | Capability negotiation, lifecycle, error framing, batch handling are all non-trivial |
| stdio line buffering | Custom readline loop | StdioServerTransport | Transport handles partial reads, backpressure, and connection close events |
| Tool input validation | Manual type checking | Zod schemas passed to registerTool() | SDK v1.29.0 integrates Zod v4 natively; type inference flows to handler callback |
| SSE stream management | Custom EventSource server | StreamableHTTPServerTransport | Handles GET/POST routing, session IDs, event replay — very complex to implement correctly |

**Key insight:** The McpServer abstraction exists precisely to hide the protocol machinery. Writing custom JSON-RPC handling for MCP buys nothing and re-introduces all the session management bugs the SDK solves.

---

## Common Pitfalls

### Pitfall 1: Wrong class name for StreamableHTTP transport
**What goes wrong:** `Cannot find exported member 'NodeStreamableHTTPServerTransport'` at build time, or if using dynamic import, at runtime.
**Why it happens:** Research documents and tutorials written for SDK v1.x before the rename. The class was `NodeStreamableHTTPServerTransport` in earlier minor versions and renamed to `StreamableHTTPServerTransport` in SDK v1.29.0.
**How to avoid:** Import `StreamableHTTPServerTransport` from `@modelcontextprotocol/sdk/server/streamableHttp.js`. Verified in installed `node_modules/@modelcontextprotocol/sdk/dist/esm/server/streamableHttp.d.ts`.
**Warning signs:** Any reference to `NodeStreamableHTTPServerTransport` in source.

### Pitfall 2: console.log corrupts stdio stream
**What goes wrong:** MCP host immediately reports "connection closed" or JSON parse error on first use. Server appears to start but tools never respond.
**Why it happens:** `console.log` writes to stdout. In stdio mode, stdout IS the JSON-RPC transport. Any non-JSON line breaks the protocol framing.
**How to avoid:** Replace all `console.log` with `console.error` or `process.stderr.write`. Add an ESLint rule in `packages/mcp/` if the team uses ESLint. Test with `echo '...' | node dist/index.js | head -c 1` — first byte must be `{`.
**Warning signs:** Any `console.log` in `src/index.ts`, `src/server.ts`, or any imported module's startup path.

### Pitfall 3: Bundling SDK or Zod via noExternal
**What goes wrong:** `w._parse is not a function` at runtime. Tool calls fail even though TypeScript compiles correctly. The error is in Zod schema validation triggered by the SDK.
**Why it happens:** Two Zod module instances loaded; SDK's internal schema instances and user schema instances are from different module instances; `instanceof` checks fail across the boundary.
**How to avoid:** `noExternal: ['@logic-md/core']` ONLY. Both SDK and Zod must be external. Verify: `npm pack --dry-run --workspace=packages/mcp` should show tarball under 2MB.
**Warning signs:** Tarball size above 2MB after pack; `noExternal` containing `@modelcontextprotocol/sdk` or `zod`.

### Pitfall 4: `workspace:*` dependency not resolving after `npm install`
**What goes wrong:** Build fails with `Cannot find module '@logic-md/core'`. Despite workspace config, the package is not linked.
**Why it happens:** `workspace:*` protocol requires running `npm install` from the monorepo root, not from inside `packages/mcp/`. Running `npm install` inside a workspace package does not set up the workspace links.
**How to avoid:** After creating `packages/mcp/package.json`, always run `npm install` from `/Users/rainierpotgieter/development/modular9/` (monorepo root).
**Warning signs:** Missing symlink in `packages/mcp/node_modules/@logic-md/`.

### Pitfall 5: `__dirname` is undefined in ESM
**What goes wrong:** `ReferenceError: __dirname is not defined in ES module scope` at runtime.
**Why it happens:** `__dirname` and `__filename` are CommonJS globals, not available in ESM modules. The MCP package is `"type": "module"`.
**How to avoid:** Use `fileURLToPath(import.meta.url)` to get the file path. See `config.ts` pattern above.
**Warning signs:** Any bare `__dirname` or `__filename` usage in `src/`.

### Pitfall 6: Vercel's Zod v3 subtree appearing in `npm ls zod`
**What goes wrong:** `npm ls zod` appears to show multiple Zod versions, causing concern about duplicate instances.
**Why it happens:** The `vercel` package installs its own Zod v3 sub-tree for internal use. This is a nested install in vercel's own `node_modules`, not a hoisted duplicate. It does NOT affect the MCP package's Zod instance.
**How to avoid:** Run `npm ls zod --workspace=packages/mcp` after install to check only the MCP package's dependency graph. The success criterion is that the MCP package resolves exactly one Zod version, not that the entire monorepo tree has no Zod v3 anywhere.
**Warning signs:** Conflating the vercel subtree Zod v3 with a real workspace-level conflict.

---

## Code Examples

Verified patterns from direct inspection of installed SDK v1.29.0:

### registerTool() with annotations (non-deprecated API)
```typescript
// Source: node_modules/@modelcontextprotocol/sdk/dist/esm/server/mcp.d.ts — registerTool signature
server.registerTool(
  'logic_md_parse',
  {
    description: 'Parse a LOGIC.md content string and return the parsed document',
    inputSchema: {
      content: z.string().describe('Raw LOGIC.md file contents'),
    },
    annotations: {
      readOnlyHint: true,    // tells MCP hosts this tool does not modify state
    },
  },
  async ({ content }) => {
    const result = parse(content)
    return {
      content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
    }
  }
)
```

### registerResource() (non-deprecated API)
```typescript
// Source: node_modules/@modelcontextprotocol/sdk/dist/esm/server/mcp.d.ts — registerResource signature
server.registerResource(
  'logic-md-schema',
  'logic-md://schema',
  { mimeType: 'application/json', description: 'LOGIC.md JSON Schema' },
  async () => ({
    contents: [{
      uri: 'logic-md://schema',
      mimeType: 'application/json',
      text: schemaText,
    }],
  })
)
```

### InMemoryTransport test harness
```typescript
// Source: node_modules/@modelcontextprotocol/sdk/dist/esm/inMemory.d.ts
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'

const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
await server.connect(serverTransport)
const client = new Client({ name: 'test', version: '0.0.0' })
await client.connect(clientTransport)

const { tools } = await client.listTools()
const { resources } = await client.listResources()
```

### ExecutionContext / WorkflowContext minimum fields (for Phase 18 reference)
```typescript
// Source: packages/logic-md-core/dist/types.d.ts — directly verified
const syntheticExecutionContext: ExecutionContext = {
  currentStep: stepName,
  previousOutputs: {},
  input: null,
  attemptNumber: 1,
  branchReason: null,
  previousFailureReason: null,
}

const syntheticWorkflowContext: WorkflowContext = {
  ...syntheticExecutionContext,
  totalSteps: 0,         // will be overridden by compiler
  completedSteps: [],
  dagLevels: [],
}
```

This is Phase 18/19 information but documented here so it is not a blocker when planning those phases.

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| SSEServerTransport | StreamableHTTPServerTransport | MCP spec 2025-03-26 | Single endpoint replaces two-endpoint (GET stream + POST messages) pattern |
| NodeStreamableHTTPServerTransport | StreamableHTTPServerTransport | SDK v1.29.0 | Class renamed; same import path (`streamableHttp.js`) |
| server.tool() / server.resource() | server.registerTool() / server.registerResource() | SDK v1.29.0 | Old methods deprecated; TypeScript emits deprecation warnings |
| Zod v3 required by SDK | Zod v4 supported since SDK v1.23.0 | SDK v1.23.0 | No separate Zod v3 install needed; workspace Zod v4.3.6 works |

**Deprecated/outdated:**
- `server.tool()`: Deprecated in SDK v1.29.0 — use `server.registerTool()`
- `server.resource()`: Deprecated in SDK v1.29.0 — use `server.registerResource()`
- `SSEServerTransport`: Deprecated in MCP spec 2025-03-26 — use `StreamableHTTPServerTransport`

---

## Lint Rules Decision (Phase 18 pre-decision)

Inspected `packages/cli/src/rules/lint-rules.ts`: **124 lines**, 4 exported functions (`checkMissingDescriptions`, `checkUnreachableSteps`, `checkUnusedImports`, `runAllRules`). The `LintIssue` type is defined in `packages/cli/src/types.ts`.

**Decision for Phase 17:** No action required. This is Phase 18 work.

**Recommendation for Phase 18:** Copy `lint-rules.ts` into `packages/mcp/src/rules/lint-rules.ts` and define `LintIssue` inline in the MCP package. 124 lines is small enough that duplication is acceptable for v1.3. The `LintIssue` type can be inlined or re-exported from a local types file. Moving to core would expand core scope and require a core rebuild — not worth the cost for v1.3.

---

## Open Questions

1. **`workspace:*` vs exact version in package.json**
   - What we know: npm workspaces supports `workspace:*`, `workspace:^`, and `workspace:~` protocols
   - What's unclear: Whether the monorepo root `npm install` handles `workspace:*` correctly for a new package vs an existing one
   - Recommendation: Use `"@logic-md/core": "workspace:*"` — same pattern would be used if CLI explicitly declared it; run `npm install` from root after creating package.json

2. **Version string in McpServer constructor**
   - What we know: The server name should be `"logic-md"` per PKG-03; version should come from package.json
   - What's unclear: Whether to read package.json at runtime or bake the version string at build time via tsup `define`
   - Recommendation: Read package.json at runtime using `fileURLToPath(import.meta.url)` — see Pattern 4. This is the simplest approach and ensures the version always reflects the actual package.json.

3. **Test framework choice for TEST-04**
   - What we know: No test framework is currently configured in `packages/mcp/` (package does not exist yet)
   - What's unclear: Whether to use Node's built-in test runner (`node:test`) or add vitest/jest
   - Recommendation: Node's built-in `node:test` is sufficient for Phase 17 (one test, no snapshots, no complex matchers). The CLI has no test framework either. Avoids adding a test framework as a devDependency for a single assertion.

---

## Sources

### Primary (HIGH confidence)
- Direct inspection of `/Users/rainierpotgieter/development/modular9/node_modules/@modelcontextprotocol/sdk/dist/esm/server/mcp.d.ts` — confirmed `registerTool`, `registerResource` as non-deprecated API; `tool()` and `resource()` marked deprecated
- Direct inspection of `/Users/rainierpotgieter/development/modular9/node_modules/@modelcontextprotocol/sdk/dist/esm/server/streamableHttp.d.ts` — confirmed class name `StreamableHTTPServerTransport` (not `NodeStreamableHTTPServerTransport`)
- Direct inspection of `/Users/rainierpotgieter/development/modular9/node_modules/@modelcontextprotocol/sdk/dist/esm/inMemory.d.ts` — confirmed `InMemoryTransport.createLinkedPair()` API
- Direct inspection of `/Users/rainierpotgieter/development/modular9/packages/cli/tsup.config.ts` — confirmed tsup pattern: `format: ['esm']`, `noExternal: ['@logic-md/core']`, `banner: { js: '#!/usr/bin/env node' }`
- Direct inspection of `/Users/rainierpotgieter/development/modular9/packages/cli/package.json` — confirmed package structure pattern
- Direct inspection of `/Users/rainierpotgieter/development/modular9/packages/logic-md-core/dist/types.d.ts` — confirmed `ExecutionContext` and `WorkflowContext` minimum required fields
- Direct inspection of `/Users/rainierpotgieter/development/modular9/packages/cli/src/rules/lint-rules.ts` — confirmed 124 lines, 4 exports, `LintIssue` type in CLI types.ts
- `npm ls zod` output — confirmed workspace-level Zod v4.3.6 deduplication; Zod v3 only in vercel subtree (not a workspace conflict)
- `.planning/research/SUMMARY.md`, `ARCHITECTURE.md`, `STACK.md`, `PITFALLS.md` — project research from 2026-04-04 (used as HIGH confidence prior art, corrected where SDK v1.29.0 inspection differs)
- `.planning/STATE.md` — confirmed locked decisions: ESM-only, StreamableHTTP over SSE, noExternal for core only

### Secondary (MEDIUM confidence)
- MCP TypeScript SDK docs: `github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/server.md` — server API patterns
- MCP transport specification (2025-03-26): `modelcontextprotocol.io/specification/2025-03-26/basic/transports` — StreamableHTTP rationale
- Prior research PITFALLS.md — all 9 pitfalls have official source citations; treated as verified

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — SDK, tsup, TypeScript versions directly verified in installed node_modules and existing CLI package
- Architecture: HIGH — all code patterns derived from direct inspection of SDK type definitions and CLI precedent
- Pitfalls: HIGH — sourced from official SDK issue tracker, CVE advisories, and production incident reports per PITFALLS.md
- Class name correction (StreamableHTTPServerTransport): HIGH — directly verified in installed SDK v1.29.0

**Research date:** 2026-04-04
**Valid until:** 2026-07-04 (SDK minor versions move fast; re-verify class names and deprecated methods if SDK bumps past v1.30.0)
