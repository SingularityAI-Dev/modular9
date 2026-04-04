# Architecture Research

**Domain:** MCP Server Package — `packages/mcp/` in existing monorepo
**Researched:** 2026-04-04
**Confidence:** HIGH (SDK verified via npm and official typescript-sdk docs; transport patterns from official MCP spec 2025-03-26; path security from Snyk + Node.js docs; existing monorepo structure inspected directly)

---

## Context: Subsequent Milestone

This document covers only the NEW `packages/mcp/` package. The existing SaaS platform, `packages/logic-md-core/`, and `packages/cli/` are not modified. The MCP package is an additive package that consumes `@logic-md/core` as a dependency and ships as a standalone npm binary and importable server.

**Existing monorepo state at milestone start:**
- `packages/logic-md-core/` — compiled ESM, dist-only, exports `parse()`, `validate()`, `compileStep()`, `compileWorkflow()`, `lint rules` via parser output, `getSchema()`, `resolve()` (DAG). Pure functions, zero I/O.
- `packages/cli/` — ESM-only, tsup-bundled, `noExternal: ['@logic-md/core']`, 12 template `.logic.md` files in `packages/cli/templates/`. Ships as `logic-md` global binary.
- Root workspace: npm workspaces `["packages/*"]`, Next.js 15 SaaS platform, TypeScript 5.7.

---

## System Overview

```
┌──────────────────────────────────────────────────────────────────┐
│              MCP Host (Claude Desktop / Cursor / Zed / CI)        │
│        spawns process via stdio  OR  connects via HTTP            │
└──────────────────────┬───────────────────────────────────────────┘
                       │  JSON-RPC 2.0 (MCP protocol)
                       ▼
┌──────────────────────────────────────────────────────────────────┐
│                   packages/mcp/  (@logic-md/mcp)                  │
│                                                                    │
│  ┌─────────────────────────────────────────────────────────────┐  │
│  │  src/index.ts                                               │  │
│  │  parse args (--sse, --port) → startStdio | startHttp        │  │
│  └───────────────────────────┬─────────────────────────────────┘  │
│                              │                                     │
│  ┌───────────────────────────▼─────────────────────────────────┐  │
│  │  src/server.ts  (McpServer)                                 │  │
│  │  registerAll(tools + resources) → server instance           │  │
│  └───────────────────────────┬─────────────────────────────────┘  │
│                              │                                     │
│   ┌──────────────────────────┼──────────────────────────────────┐ │
│   │                          │                                   │ │
│   ▼                          ▼                                   │ │
│ src/transport/           src/tools/                              │ │
│ ┌──────────┐ ┌────────┐  ┌────────┐ ┌──────────┐ ┌──────────┐  │ │
│ │ stdio.ts │ │ http.ts│  │parse.ts│ │validate.ts│ │  lint.ts │  │ │
│ └──────────┘ └────────┘  └────────┘ └──────────┘ └──────────┘  │ │
│                           ┌─────────────┐ ┌──────────────────┐  │ │
│                           │compile-step │ │compile-workflow  │  │ │
│                           └─────────────┘ └──────────────────┘  │ │
│                           ┌──────┐ ┌───────────────┐            │ │
│                           │init.ts│ │list-templates │            │ │
│                           └──────┘ └───────────────┘            │ │
│                                                                   │ │
│                          src/resources/                           │ │
│                          ┌──────────┐ ┌─────────┐               │ │
│                          │schema.ts │ │ spec.ts │               │ │
│                          └──────────┘ └─────────┘               │ │
│                                                                   │ │
│   src/security.ts  (path containment guard)                      │ │
│   src/config.ts    (env var reading)                             │ │
│   └──────────────────────────────────────────────────────────────┘ │
└──────────────────────────────────┬───────────────────────────────┘
                                   │  direct ESM import
                                   ▼
┌──────────────────────────────────────────────────────────────────┐
│              packages/logic-md-core/  (@logic-md/core)            │
│                                                                    │
│  parse()  validate()  compileStep()  compileWorkflow()            │
│  getSchema()  createValidator()  resolve() (DAG)                  │
│  (lint rules consumed via parser output in lint tool)             │
└──────────────────────────────────────────────────────────────────┘
```

### Component Responsibilities

| Component | Responsibility | Implementation |
|-----------|----------------|----------------|
| `src/index.ts` | Parse `--sse` / `--port` args, call `startStdio()` or `startHttp()` | Minimal `process.argv` parsing; no commander needed |
| `src/server.ts` | Create `McpServer`, call all `register*` functions, export `createServer()` | `McpServer` from `@modelcontextprotocol/sdk/server/mcp.js` |
| `src/tools/parse.ts` | MCP tool: accept content string, call `parse()`, return result | Zod schema + handler; no file I/O |
| `src/tools/validate.ts` | MCP tool: accept content string, call `validate()`, return result | Zod schema + handler; no file I/O |
| `src/tools/lint.ts` | MCP tool: accept content string, run lint rules, return issues | Calls `parse()` then lint rule runner from core |
| `src/tools/compile-step.ts` | MCP tool: accept content + step name, call `compileStep()`, return result | Zod schema + handler |
| `src/tools/compile-workflow.ts` | MCP tool: accept content + context, call `compileWorkflow()`, return result | Zod schema + handler |
| `src/tools/init.ts` | MCP tool: accept template name + output path, write file | Path guard required; reads from `templatesDir` |
| `src/tools/list-templates.ts` | MCP tool: list available templates in `templatesDir` | `readdirSync` on config `templatesDir` |
| `src/resources/schema.ts` | MCP resource `logic-md://schema`: return JSON Schema | Calls `getSchema()` from core once at startup |
| `src/resources/spec.ts` | MCP resource `logic-md://spec`: return spec summary markdown | Static inline string or bundled file |
| `src/transport/stdio.ts` | Connect `McpServer` to `StdioServerTransport` | 3-line wrapper around SDK transport |
| `src/transport/http.ts` | Create `http.createServer()`, connect `NodeStreamableHTTPServerTransport` | Node built-in `http` module; no Express needed |
| `src/security.ts` | `assertWithinRoot(userPath, root)` — blocks traversal | `path.resolve()` + `startsWith()` containment |
| `src/config.ts` | Read `LOGIC_MD_TEMPLATES_DIR`, `LOGIC_MD_MAX_FILE_SIZE` with defaults | Single module; all `process.env` access centralized |

---

## Recommended Project Structure

```
packages/mcp/
├── package.json              # @logic-md/mcp, "type": "module", bin: logic-md-mcp
├── tsconfig.json             # NodeNext module + moduleResolution
├── tsup.config.ts            # ESM, noExternal: ['@logic-md/core']
├── templates/                # Copied from packages/cli/templates/ at build time
│   └── *.logic.md            # 12 archetype template files
└── src/
    ├── index.ts              # Entry: parse --sse/--port, call startServer()
    ├── server.ts             # McpServer construction + all registrations
    ├── config.ts             # Env var reading with defaults
    ├── security.ts           # assertWithinRoot() path containment guard
    ├── tools/
    │   ├── parse.ts          # tool: parse
    │   ├── validate.ts       # tool: validate
    │   ├── lint.ts           # tool: lint
    │   ├── compile-step.ts   # tool: compile_step
    │   ├── compile-workflow.ts # tool: compile_workflow
    │   ├── init.ts           # tool: init (writes file, uses security guard)
    │   └── list-templates.ts # tool: list_templates
    ├── resources/
    │   ├── schema.ts         # resource: logic-md://schema
    │   └── spec.ts           # resource: logic-md://spec
    └── transport/
        ├── stdio.ts          # StdioServerTransport wiring
        └── http.ts           # NodeStreamableHTTPServerTransport + http.createServer()
```

### Structure Rationale

- **`src/tools/` one-file-per-tool:** Mirrors `packages/cli/src/commands/` convention. Each file contains the Zod input schema, the handler function, and the `server.tool()` registration call. Independently testable by calling the handler directly.
- **`src/transport/` separation:** Stdio is 3 lines of code. HTTP requires `http.createServer()`, session handling, and routing. Separating them keeps `server.ts` transport-agnostic and prevents conditional transport logic from polluting tool registration.
- **`src/security.ts` standalone:** Every tool that touches the filesystem imports the same guard. One place to audit and strengthen.
- **`src/config.ts` singleton:** All `process.env` access is centralized here with validated defaults. No tool or transport reaches into `process.env` directly.
- **`templates/` at package root (not src/):** Templates are static files, not source. They are copied from `packages/cli/templates/` as a build step (or maintained in sync). They must be in `files` in `package.json` to ship with the npm package. They are resolved at runtime via `fileURLToPath(import.meta.url)` relative to the built `dist/` entry point.

---

## Architectural Patterns

### Pattern 1: Thin Adapter — Tool Handler Wraps Core

**What:** Each tool handler does exactly three things: validate input with Zod, call one `@logic-md/core` function, shape the result into a `CallToolResult` with `content[0].text` as serialized JSON.

**When to use:** Every tool in this package. The MCP layer has zero business logic — all logic lives in `@logic-md/core`.

**Trade-offs:** Simple to test (call handler function directly), easy to trace bugs to adapter vs core. No abstraction leakage.

**Example:**
```typescript
// src/tools/parse.ts
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { parse } from '@logic-md/core'

export function registerParseTool(server: McpServer): void {
  server.tool(
    'parse',
    'Parse a LOGIC.md string and return the parsed document or errors',
    {
      content: z.string().describe('LOGIC.md file content as a string'),
    },
    async ({ content }) => {
      const result = parse(content)
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
      }
    },
  )
}
```

```typescript
// src/server.ts
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { registerParseTool } from './tools/parse.js'
import { registerValidateTool } from './tools/validate.js'
// ... all imports

export function createServer(): McpServer {
  const server = new McpServer({ name: '@logic-md/mcp', version: '0.0.0' })
  registerParseTool(server)
  registerValidateTool(server)
  // ... all tools and resources
  return server
}
```

### Pattern 2: Content String vs File Path — Input Strategy

**What:** Tools that process LOGIC.md content accept `content: string` (the file text itself), not `file_path: string`. The MCP host reads the file and passes the content — this is the idiomatic MCP pattern and avoids file I/O in content-processing tools entirely.

**When to use:** `parse`, `validate`, `lint`, `compile_step`, `compile_workflow` — accept `content: string`. `init` — accepts `output_path: string` (writes a file, requires security guard). `list_templates` — no user file I/O.

**Trade-offs:** Content-based tools are safe by design (no path traversal possible). Host bears the cost of file I/O, which is appropriate — the host has the file context and access controls.

**Example (content-based):**
```typescript
// All five content-processing tools follow this shape
{ content: z.string().describe('Raw LOGIC.md file contents') }
```

**Example (path-based, init only):**
```typescript
{
  template: z.string().describe('Template name (e.g. "analyst")'),
  output_path: z.string().describe('Output file path relative to working directory'),
  agent_name: z.string().optional().describe('Override agent name in frontmatter'),
}
```

### Pattern 3: Transport Selection at Entry Point

**What:** `src/index.ts` inspects `process.argv` for `--sse` and optionally `--port`. It calls `createServer()` to get a transport-agnostic `McpServer`, then connects it to the appropriate transport.

**When to use:** This is the only place transport selection lives. Tool handlers and resource handlers never know or care which transport is active.

**Trade-offs:** Clean separation. Testing tools does not require spawning a transport process.

**Example:**
```typescript
// src/index.ts
#!/usr/bin/env node
import { createServer } from './server.js'
import { startStdio } from './transport/stdio.js'
import { startHttp } from './transport/http.js'

const useHttp = process.argv.includes('--sse')
const portIdx = process.argv.indexOf('--port')
const port = portIdx !== -1 ? parseInt(process.argv[portIdx + 1], 10) : 3000

const server = createServer()

if (useHttp) {
  await startHttp(server, port)
} else {
  await startStdio(server)
}
```

```typescript
// src/transport/stdio.ts
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'

export async function startStdio(server: McpServer): Promise<void> {
  const transport = new StdioServerTransport()
  await server.connect(transport)
}
```

```typescript
// src/transport/http.ts
import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { NodeStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'

export async function startHttp(server: McpServer, port: number): Promise<void> {
  const transport = new NodeStreamableHTTPServerTransport({
    sessionIdGenerator: () => randomUUID(),
  })
  await server.connect(transport)

  const httpServer = createServer((req, res) => {
    transport.handleRequest(req, res)
  })
  httpServer.listen(port, () => {
    process.stderr.write(`@logic-md/mcp listening on http://localhost:${port}\n`)
  })
}
```

### Pattern 4: Resource Registration — Lazy Static Content

**What:** The two MCP resources return content that is computed once at startup (JSON Schema) or is a static string (spec summary). Register them with `server.resource()`.

**When to use:** For `logic-md://schema` and `logic-md://spec`. Do not fetch or recompute on each resource request — these do not change during server lifetime.

**Example:**
```typescript
// src/resources/schema.ts
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { getSchema } from '@logic-md/core'

export function registerSchemaResource(server: McpServer): void {
  const schemaText = JSON.stringify(getSchema(), null, 2) // computed once

  server.resource(
    'logic-md-schema',
    'logic-md://schema',
    { mimeType: 'application/json', description: 'LOGIC.md JSON Schema' },
    async () => ({
      contents: [{
        uri: 'logic-md://schema',
        mimeType: 'application/json',
        text: schemaText,
      }],
    }),
  )
}
```

### Pattern 5: Error Handling — Structured isError Responses

**What:** Tool handlers catch exceptions from `@logic-md/core` and from filesystem operations, and return `{ isError: true, content: [...] }` rather than throwing. This surfaces the error to the MCP host in a structured way that LLMs can read and act on, instead of triggering a protocol-level error.

**When to use:** All tool handlers — wrap the core call in try/catch.

**Example:**
```typescript
async ({ content }) => {
  try {
    const result = validate(content)
    return {
      content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
    }
  } catch (err) {
    return {
      isError: true,
      content: [{ type: 'text', text: `Internal error: ${String(err)}` }],
    }
  }
}
```

---

## Data Flow

### Request Flow — Content-Based Tool (e.g., `validate`)

```
MCP Host
  │ CallToolRequest { name: "validate", arguments: { content: "---\n..." } }
  ▼
McpServer (SDK) — dispatches to registered handler, Zod input validation
  │ content: string (already validated)
  ▼
tools/validate.ts handler
  │ validate(content) from @logic-md/core
  ▼
@logic-md/core validate()
  │ returns { ok: true, data: LogicDocument } | { ok: false, errors: [...] }
  ▼
tools/validate.ts handler
  │ JSON.stringify(result, null, 2) → content[0].text
  ▼
McpServer (SDK) returns CallToolResult
  │
  ▼
MCP Host receives { content: [{ type: "text", text: "{ \"ok\": true, ... }" }] }
```

### Request Flow — File-Writing Tool (`init`)

```
MCP Host
  │ CallToolRequest { name: "init", arguments: { template: "analyst", output_path: "./out.logic.md" } }
  ▼
McpServer (SDK)
  ▼
tools/init.ts handler
  │ config.templatesDir (from LOGIC_MD_TEMPLATES_DIR or bundled default)
  │ assertWithinRoot(output_path, process.cwd())  ← security.ts throws if escape
  │ readFileSync(join(templatesDir, template + '.logic.md'))
  │ optionally patch frontmatter agent_name
  │ writeFileSync(resolve(process.cwd(), output_path), content)
  ▼
returns { content: [{ type: "text", text: "Created ./out.logic.md" }] }
```

### Transport Data Flow — Stdio Mode

```
MCP Host spawns:  npx @logic-md/mcp   (or node dist/index.js)
  │ writes JSON-RPC 2.0 to child process stdin
  ▼
StdioServerTransport
  │ reads from process.stdin line-by-line, parses JSON-RPC
  ▼
McpServer — capability negotiation, tool dispatch
  │ response written to process.stdout as JSON-RPC
  ▼
MCP Host reads from child process stdout
```

### Transport Data Flow — Streamable HTTP Mode

```
MCP Host (or test client)
  │ POST /mcp  with JSON-RPC body + Accept: application/json or text/event-stream
  ▼
node:http server (transport/http.ts)
  │ passes req/res to NodeStreamableHTTPServerTransport.handleRequest()
  ▼
McpServer — same tool dispatch as stdio
  │ response as HTTP 200 JSON or SSE stream depending on Accept header
  ▼
MCP Host receives response
```

### Key Data Flows

1. **Tool input → core function:** All Zod-validated arguments are passed directly to `@logic-md/core` pure functions. No intermediate transformation. Core functions return discriminated unions; the handler serializes the full union to JSON.
2. **Core result → MCP response:** `{ ok: true, data }` and `{ ok: false, errors }` both serialize cleanly to JSON. Errors are NOT returned as protocol-level failures — they are returned as `content[0].text` (success response) or `{ isError: true, content }` for unexpected exceptions.
3. **Templates → `init` tool:** Config module resolves `LOGIC_MD_TEMPLATES_DIR`. If unset, defaults to `fileURLToPath(new URL('../templates', import.meta.url))` — the bundled templates directory shipped with the npm package.

---

## Integration Points

### New vs Modified Components

| Component | Status | Notes |
|-----------|--------|-------|
| `packages/mcp/` | NEW — entire package | Does not exist today |
| `packages/logic-md-core/` | UNCHANGED | MCP package imports as read-only consumer |
| `packages/cli/` | UNCHANGED | Templates may be copied to `packages/mcp/templates/` as a one-time sync; CLI package itself is not modified |
| Root `package.json` | NO CHANGE | `workspaces: ["packages/*"]` already picks up `packages/mcp/` automatically |
| Root `tsconfig.json` | NO CHANGE | `packages/mcp/` has its own `tsconfig.json` |

### Internal Boundaries

| Boundary | Communication | Notes |
|----------|---------------|-------|
| `packages/mcp/` → `@logic-md/core` | Direct ESM import | Bundled via `noExternal` in tsup — same approach as CLI |
| `packages/mcp/` → `packages/cli/` | None at runtime | Templates copied as a build-time sync step, not an import dependency |
| `packages/mcp/` → MCP host | MCP protocol (JSON-RPC 2.0 over stdio or HTTP) | No shared TypeScript code across this boundary |
| Tool handlers → `src/security.ts` | In-process function call | Only `init` tool uses this; others have no file path input |
| Tool handlers → `src/config.ts` | In-process import | `config.ts` is a module, not a singleton class — imported wherever needed |

### External Service Dependencies

| Dependency | Integration Pattern | Notes |
|------------|---------------------|-------|
| `@modelcontextprotocol/sdk` v1.x | npm dependency (NOT bundled) | ESM sub-path imports: `…/server/mcp.js`, `…/server/stdio.js`, `…/server/streamableHttp.js`. Keep as real dependency so consumers get security patches via `npm update`. |
| `@logic-md/core` | Bundled workspace dep (`noExternal`) | Private workspace package, not on npm registry. Must bundle into dist for standalone publish. |
| `zod` v3.x | npm dependency (NOT bundled) | Required at runtime for tool schema construction. Must match the major version the SDK expects (v3.x). |
| `node:path`, `node:fs`, `node:http`, `node:crypto` | Node.js built-ins | Zero additional deps for HTTP server, path security, and file operations. |

---

## Build and Publish Story

### tsup Configuration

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
  // @modelcontextprotocol/sdk and zod are NOT in noExternal —
  // they are public npm packages and ship as real runtime dependencies.
})
```

**Why `noExternal: ['@logic-md/core']`:** `@logic-md/core` is a private workspace package that is not published to npm independently (it is only available in this monorepo). Bundling it into the MCP dist is the only way `npm install -g @logic-md/mcp` works without referencing the monorepo's workspace paths.

**Why NOT bundle `@modelcontextprotocol/sdk` or `zod`:** These are public npm packages. Bundling them prevents `npm update` from applying security patches, inflates the published tarball unnecessarily, and can cause version conflicts when users have the SDK installed elsewhere.

### package.json Structure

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
    "@modelcontextprotocol/sdk": "^1.29.0",
    "zod": "^3.24.0"
  },
  "devDependencies": {
    "@types/node": "^22.0.0",
    "tsup": "^8.0.0",
    "typescript": "^5.7.0"
  }
}
```

**Why `zod` as a runtime `dependencies` entry (not devDependencies):** Tool input schemas are constructed with `z.object()` at server startup, not at build time. Zod must be present in the installed `node_modules`. Users running `npx @logic-md/mcp` get Zod as a transitive dependency automatically.

**Why `files: ["dist", "templates"]`:** The `templates/` directory must be shipped in the npm package so the `init` tool can find template files at runtime on any machine. The `dist/` directory contains the compiled JS. Nothing else needs to ship.

### tsconfig.json

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "outDir": "dist",
    "rootDir": "src"
  }
}
```

`NodeNext` module resolution is required because `@modelcontextprotocol/sdk` and `@logic-md/core` are both ESM-only packages using `.js` extension imports. Without `NodeNext`, TypeScript cannot resolve their sub-path exports correctly.

### Build Order (Dependencies)

```
1. packages/logic-md-core/   — build first (produces dist/ that mcp bundles)
2. packages/mcp/             — build second (noExternal bundles core dist/)
3. packages/cli/             — independent of mcp, can build in parallel with step 2
```

No build orchestration tool (Turborepo, Nx) is currently in the monorepo. For local development: run `npm run build` in `packages/logic-md-core/` first, then in `packages/mcp/`. For CI, add a root-level `build:packages` script:

```json
"build:packages": "npm run build --workspace=packages/logic-md-core && npm run build --workspace=packages/mcp"
```

### Template Synchronization

Templates in `packages/cli/templates/` are the source of truth. The `packages/mcp/templates/` directory should contain the same 12 `.logic.md` files. Options:

1. **Copy at package build time** (recommended): Add a `prepack` or `prebuild` script in `packages/mcp/` that copies templates from `../cli/templates/`. Simple, no symlinks, works in published npm tarball.
2. **Symlink** (local dev only): Works for local dev but symlinks do not survive `npm pack` → published tarball.
3. **Duplicate and maintain in sync**: Acceptable if templates change rarely. Risk of drift.

Recommended: Use option 1 with a `prepack` script:
```json
"prepack": "cp -r ../cli/templates ./templates"
```

---

## File Path Security Implementation

### Core Pattern

```typescript
// src/security.ts
import { resolve, sep } from 'node:path'

/**
 * Assert that userPath, when resolved relative to root, stays within root.
 *
 * Uses path.resolve() to canonicalize (collapses .., absolute paths).
 * Then checks startsWith() with a trailing sep to prevent prefix-attack:
 *   /allowed-dir-suffix would otherwise match /allowed-dir as prefix.
 *
 * Throws Error if the path escapes the root. Callers should catch and
 * return { isError: true } in their MCP tool response.
 */
export function assertWithinRoot(userPath: string, root: string): void {
  const resolvedRoot = resolve(root)
  const resolvedPath = resolve(resolvedRoot, userPath)
  const rootWithSep = resolvedRoot.endsWith(sep) ? resolvedRoot : resolvedRoot + sep

  if (resolvedPath !== resolvedRoot && !resolvedPath.startsWith(rootWithSep)) {
    throw new Error(
      `Access denied: "${userPath}" resolves to "${resolvedPath}" which is outside allowed root "${resolvedRoot}"`,
    )
  }
}
```

### Where Security Guard Applies

| Tool | File Operation | Guard Applied? |
|------|---------------|----------------|
| `parse` | None — accepts content string | No |
| `validate` | None — accepts content string | No |
| `lint` | None — accepts content string | No |
| `compile_step` | None — accepts content string | No |
| `compile_workflow` | None — accepts content string | No |
| `init` | Writes output file at user-specified path | Yes — `assertWithinRoot(output_path, process.cwd())` |
| `list_templates` | Reads `config.templatesDir` (operator-controlled env var) | No — not user input |

### Defense-in-Depth Notes

- `path.resolve()` normalizes `..` sequences before the `startsWith` check. It does not merely strip `../` from strings (which would be bypassable via URL encoding or null bytes).
- The trailing `sep` check (`rootWithSep`) prevents the prefix-attack where `/allowed-dir-extended` would match `/allowed-dir` as a startsWith prefix.
- `LOGIC_MD_TEMPLATES_DIR` is set by the server operator (environment variable), not by MCP tool callers. It is not user-controlled input and does not require traversal protection — only existence validation at startup.
- If future tools add file-reading by path, check `stat().size` against `config.maxFileSize` before `readFileSync` to prevent DoS via very large files.

---

## Anti-Patterns

### Anti-Pattern 1: Accepting File Paths in Content-Processing Tools

**What people do:** Define tools with a `file_path` argument and do `readFileSync(filePath)` inside the handler.

**Why it's wrong:** Requires traversal guards on every content-processing tool. The MCP host already has file access — it can read the file and pass the content string. Adds file I/O complexity and attack surface for no benefit.

**Do this instead:** Accept `content: string` for `parse`, `validate`, `lint`, `compile_step`, `compile_workflow`. The host reads the file; the tool processes the string. Reserve path arguments for `init` (write operation) only.

### Anti-Pattern 2: Business Logic Inside Tool Handlers

**What people do:** Add parsing, transformation, or validation logic directly in tool handlers that duplicates or conflicts with `@logic-md/core`.

**Why it's wrong:** Creates two sources of truth. When core changes, the MCP layer silently diverges. Bugs become impossible to localize (is it core or the handler?).

**Do this instead:** Tool handlers are pure protocol adapters: validate input with Zod, call one core function, serialize the result. If the logic is wrong, fix `@logic-md/core` — not the handler.

### Anti-Pattern 3: Using the Deprecated SSE Transport

**What people do:** Use `SSEServerTransport` from the SDK because older tutorials and blog posts reference it.

**Why it's wrong:** `SSEServerTransport` is deprecated as of MCP spec 2025-03-26. It requires two separate HTTP endpoints (GET for the stream, POST for messages), creating CORS complexity. New MCP hosts are not adopting it.

**Do this instead:** Use `NodeStreamableHTTPServerTransport` for HTTP mode. Single endpoint, handles both streaming and non-streaming responses, forward-compatible with the current MCP spec. For local/process-spawned use, stdio is always the correct default.

### Anti-Pattern 4: Bundling `@modelcontextprotocol/sdk` or `zod`

**What people do:** Add these to `noExternal` in tsup to create a fully self-contained bundle.

**Why it's wrong:** Locks users to the exact version at publish time. Prevents `npm update` from applying security patches to the SDK. Inflates published tarball size. Can cause version conflicts with other SDK users in the same project.

**Do this instead:** List them in `dependencies` in `package.json`. They resolve from `node_modules` at runtime. Only `@logic-md/core` (a private workspace package not on npm) needs to be bundled.

### Anti-Pattern 5: Interactive Prompts in the `init` Tool

**What people do:** Port the CLI's `readline`-based interactive wizard into the MCP tool handler.

**Why it's wrong:** MCP tools execute in a non-interactive context. `process.stdin` is not a TTY — it is the MCP protocol transport. A `readline.question()` call will hang indefinitely waiting for input that will never come.

**Do this instead:** Make `template` and `output_path` required Zod fields. The MCP host provides all arguments in the `CallToolRequest`. If arguments are missing, the SDK's Zod validation returns a structured error before the handler even runs.

### Anti-Pattern 6: Registering Tools Inside Transport Setup

**What people do:** Mix tool registration and transport configuration in the same function or file.

**Why it's wrong:** Makes the server untestable without setting up a transport. Integration tests should be able to call `createServer()` and inspect the server without connecting stdio or starting an HTTP server.

**Do this instead:** `createServer()` in `server.ts` registers all tools and resources and returns a `McpServer` instance. Transport setup is a separate step in `transport/stdio.ts` and `transport/http.ts`. `index.ts` is the only place that calls both.

---

## Scaling Considerations

The MCP server is a local-process tool (stdio) or low-traffic internal HTTP endpoint. Scaling is not a primary concern for v1.3.

| Scale | Architecture Adjustment |
|-------|--------------------------|
| Single user, stdio mode | No changes — process-per-session by design. Each MCP host spawn is its own process with its own memory. |
| Team / CI use, HTTP mode | Use `NodeStreamableHTTPServerTransport` with `sessionIdGenerator: undefined` (stateless mode). Handles concurrent requests with no shared mutable state between requests. |
| High-concurrency remote | Not the intended use case for MCP servers. If needed: run multiple stateless HTTP instances behind a load balancer. `@logic-md/core` functions are pure and thread-safe. |

---

## Sources

- Official MCP TypeScript SDK docs: [typescript-sdk/docs/server.md](https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/server.md) — HIGH confidence
- MCP transport specification (2025-03-26 revision): [modelcontextprotocol.io/specification/2025-03-26/basic/transports](https://modelcontextprotocol.io/specification/2025-03-26/basic/transports) — HIGH confidence (official spec)
- SDK npm page: [@modelcontextprotocol/sdk](https://www.npmjs.com/package/@modelcontextprotocol/sdk) — HIGH confidence
- Path traversal prevention: [Snyk — Preventing Path Traversal in MCP Server Function Handlers](https://snyk.io/articles/preventing-path-traversal-vulnerabilities-in-mcp-server-function-handlers/) — MEDIUM confidence (verified pattern matches Node.js path docs)
- Anthropic filesystem MCP CVE disclosure: [Cymulate — EscapeRoute CVE-2025-53109/53110](https://cymulate.com/blog/cve-2025-53109-53110-escaperoute-anthropic/) — HIGH confidence (informs why trailing-sep check is necessary)
- Existing monorepo (directly inspected): `packages/cli/tsup.config.ts`, `packages/cli/src/commands/validate.ts`, `packages/cli/src/commands/init.ts`, `packages/cli/src/commands/compile.ts`, `packages/logic-md-core/dist/index.d.ts`, root `package.json` — HIGH confidence
- STACK.md for this milestone: `.planning/research/STACK.md` (verified SDK versions, transport choice rationale) — HIGH confidence

---

*Architecture research for: packages/mcp/ — @logic-md/mcp MCP Server*
*Researched: 2026-04-04*
