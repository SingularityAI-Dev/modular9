# Stack Research

**Domain:** Agentic Visual Scripting SaaS Platform
**Researched:** 2026-02-24 (platform) / 2026-04-03 (CLI additions) / 2026-04-04 (MCP server)
**Confidence:** HIGH (all versions verified via npm registry; rationale verified via official docs and multi-source web research)

---

## MCP Server Package Stack (v1.3 Additions — `packages/mcp/`)

This section documents the stack additions required for the new `packages/mcp/` package (`@logic-md/mcp`).
It does NOT restate existing platform or CLI dependencies. See those sections below for reference.

### Integration Contract with @logic-md/core

`@logic-md/core` is ESM-only. The MCP package must be `"type": "module"` and all imports must use
`.js` extensions. Node.js v25 is in use — no ESM flags needed. The MCP package wraps core's
`parse()`, `validate()`, `compileStep()`, `compileWorkflow()`, and DAG resolver as MCP tools.
No new logic in the MCP layer — it is a thin protocol adapter over core.

### Core MCP SDK

**Recommended: @modelcontextprotocol/sdk v1.29.0**

| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| @modelcontextprotocol/sdk | ^1.29.0 | MCP server framework — tools, resources, transport | The official Anthropic/Anthropic-ecosystem TypeScript SDK for MCP. Provides `McpServer` (high-level API), `StdioServerTransport`, `NodeStreamableHTTPServerTransport`, `Client`, and `InMemoryTransport`. v1.29.0 is the latest stable release (published ~April 2026). v2.0.0 alpha exists but is pre-release and not appropriate for a package targeting production MCP hosts. The monorepo's platform already uses v1.27.0 — bumping to v1.29.0 is a minor version upgrade with no breaking changes. |

**Why not v2.0.0-alpha:** As of April 2026, v2 is in alpha with package names changing to
`@modelcontextprotocol/server` and `@modelcontextprotocol/node`. Not production-ready. The
alpha API is unstable and no MCP host tools have adopted it yet. Use v1.x for a package that
must work with Claude Desktop, Cursor, and Zed today.

**Why not a custom JSON-RPC implementation:** MCP is a defined protocol with specific message
framing, capability negotiation, and lifecycle management. Reimplementing this is error-prone and
provides no benefit when the official SDK is actively maintained.

### Transport Implementation

The SDK provides two transport mechanisms needed for this milestone:

| Transport | Class | Import Path | Use Case |
|-----------|-------|-------------|----------|
| stdio | `StdioServerTransport` | `@modelcontextprotocol/sdk/server/stdio.js` | Default — process-spawned by Claude Desktop, Cursor, Zed, or `npx @logic-md/mcp` |
| Streamable HTTP | `NodeStreamableHTTPServerTransport` | `@modelcontextprotocol/sdk/server/streamableHttp.js` | Remote access via `--sse` flag; requires an HTTP server |

**Transport decision: stdio is primary.** All major MCP hosts (Claude Desktop, Cursor, Zed) spawn
MCP servers as child processes over stdio. Streamable HTTP is for remote/networked deployments
and should be exposed as a secondary mode via a `--sse` flag.

**SSE is deprecated.** The legacy `SSEServerTransport` from protocol spec 2024-11-05 is deprecated
as of spec 2025-03-26 in favor of Streamable HTTP. Do not implement SSE — use
`NodeStreamableHTTPServerTransport` if HTTP is needed. The new transport uses a single endpoint
(not separate GET+POST), handles both streaming and stateless JSON responses, and works with
standard HTTP auth middleware.

**HTTP server for Streamable HTTP mode:** `NodeStreamableHTTPServerTransport` expects a Node.js
`http.IncomingMessage` / `http.ServerResponse` pair — it integrates with Node's built-in `http`
module. No Express or Hono needed for the basic case. The MCP package's SSE mode can create a
minimal `http.createServer()` directly, keeping zero additional runtime dependencies.

### Tool Registration API

The `McpServer` class (high-level API) is the correct choice over the lower-level `Server` class:

```typescript
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { z } from 'zod'

const server = new McpServer({ name: '@logic-md/mcp', version: '0.1.0' })

server.registerTool(
  'parse',
  {
    description: 'Parse a LOGIC.md file and return the AST',
    inputSchema: z.object({ filePath: z.string() }),
  },
  async ({ filePath }) => {
    const result = parse(await fs.readFile(filePath, 'utf8'))
    return { content: [{ type: 'text', text: JSON.stringify(result) }] }
  }
)

const transport = new StdioServerTransport()
await server.connect(transport)
```

`McpServer.registerTool()` accepts Zod schemas directly — the monorepo already uses Zod v4.3.6,
which is compatible with SDK v1.23.0+. No additional schema library is needed.

`McpServer.registerResource()` accepts a static URI string or a `ResourceTemplate` pattern for
dynamic resources. The two resources required (JSON Schema, spec summary) are static — use the
string URI form.

### Zod Version Compatibility

**Critical:** The monorepo uses Zod v4.3.6. `@modelcontextprotocol/sdk` v1.x previously required
Zod v3.x (peer dependency `"zod": "^3.23.8"`). This incompatibility was fixed in **SDK v1.23.0**,
which added backwards-compatible Zod v4 support. SDK v1.29.0 supports both Zod v3.25+ and v4.x.

**Action required:** The MCP package must declare `"zod": "*"` in its dependencies (or peerDependencies)
and use the same Zod instance as the workspace root (`"zod": "^4.3.6"`). Do NOT add a separate
`zod@^3.x` install — that would create two Zod instances in node_modules and break type checking
for tool input schemas.

Do not pin Zod v3 for the MCP package. SDK v1.29.0 + Zod v4 works.

### TypeScript Configuration

The MCP package uses the same `tsconfig.json` pattern as `packages/cli/`:

```json
{
  "compilerOptions": {
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "target": "ES2022",
    "outDir": "dist",
    "rootDir": "src",
    "strict": true,
    "declaration": true,
    "resolveJsonModule": true,
    "esModuleInterop": true
  },
  "include": ["src/**/*"]
}
```

**Import path rule:** With `moduleResolution: "NodeNext"`, all SDK imports must include the `.js`
extension even though the source is `.ts`. This is the pattern the SDK uses in its own package
exports and is required for correct resolution:

```typescript
// Correct
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'

// Wrong — will fail with NodeNext moduleResolution
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp'
```

SDK versions before v1.20.0 had broken ESM exports that required workarounds. SDK v1.29.0 resolves
this — the `.js` extension is sufficient; no `moduleResolution: "bundler"` workaround is needed.

### Build Tooling

**Recommended: tsup v8.x (match the existing CLI package)**

The CLI package (`packages/cli/`) uses tsup v8.x (`tsup.config.ts` verified in the repo). Although
prior CLI research recommended tsdown, the repo shipped with tsup. Use tsup for the MCP package
to maintain consistency — a mixed tsup/tsdown build system would add unnecessary cognitive overhead.

| Tool | Version | Purpose | Notes |
|------|---------|---------|-------|
| tsup | ^8.0.0 (workspace — matches CLI) | Bundle `packages/mcp/` TypeScript into ESM output with bin entry point | Match the CLI package's build tooling. Key options: `format: ['esm']`, `noExternal: ['@logic-md/core']` (same pattern as CLI — core is a private workspace package, bundle it). The MCP package entry is `src/index.ts` (library) + `src/cli.ts` (bin entry for `npx @logic-md/mcp`). |

**tsup config for MCP package:**

```typescript
// packages/mcp/tsup.config.ts
import { defineConfig } from 'tsup'

export default defineConfig({
  entry: {
    index: 'src/index.ts',   // library export (for programmatic use)
    cli: 'src/cli.ts',       // bin entry (for npx @logic-md/mcp)
  },
  format: ['esm'],
  clean: true,
  shims: false,
  banner: { js: '#!/usr/bin/env node' },  // only needed for cli entry
  noExternal: ['@logic-md/core'],
})
```

Note: The `banner` shebang should only appear in the bin entry, not the library entry. If tsup
does not support per-entry banners, move the shebang into the `src/cli.ts` file as a comment or
use a postbuild step: `sed -i '1s/^/#!/usr/bin/env node\n/' dist/cli.js`.

### Testing MCP Tools Programmatically

**Recommended: Vitest + SDK's built-in `InMemoryTransport` + `Client`**

No additional test libraries are needed. The SDK ships `InMemoryTransport` specifically for
in-process testing without spawning a child process:

```typescript
// packages/mcp/src/__tests__/tools.test.ts
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { createServer } from '../server.js'  // your McpServer factory

describe('parse tool', () => {
  let client: Client
  let cleanup: () => Promise<void>

  beforeEach(async () => {
    const server = createServer()
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()

    client = new Client({ name: 'test-client', version: '1.0.0' })
    await Promise.all([
      server.connect(serverTransport),
      client.connect(clientTransport),
    ])

    cleanup = async () => {
      await client.close()
    }
  })

  afterEach(() => cleanup())

  it('parses a valid LOGIC.md string', async () => {
    const result = await client.callTool({
      name: 'parse',
      arguments: { content: '---\nstrategy: chain-of-thought\n---' },
    })
    expect(result.isError).toBeFalsy()
    expect(result.content[0].type).toBe('text')
  })
})
```

`InMemoryTransport.createLinkedPair()` returns two transports wired together in memory — one for
the client, one for the server. No network, no subprocess, no port conflicts in CI. This is the
standard pattern used in the official SDK's own test suite.

**Vitest configuration:** The MCP package tests inherit the root `vitest.config.ts`. No separate
vitest config needed unless the package requires different globals or coverage settings.

### Package Structure

```
packages/mcp/
  src/
    cli.ts          # bin entry — parses --stdio / --sse flags, starts server
    server.ts       # McpServer factory — registers all tools and resources
    tools/
      parse.ts
      validate.ts
      lint.ts
      compile-step.ts
      compile-workflow.ts
      init.ts
      list-templates.ts
    resources/
      json-schema.ts
      spec-summary.ts
    config.ts       # env var parsing (LOGIC_MD_TEMPLATES_DIR, LOGIC_MD_MAX_FILE_SIZE)
  package.json
  tsconfig.json
  tsup.config.ts
  __tests__/
    tools.test.ts
    resources.test.ts
```

The `server.ts` factory is exported from the library entry so integration tests can import it
directly without spawning a process.

### package.json for @logic-md/mcp

```json
{
  "name": "@logic-md/mcp",
  "version": "0.1.0",
  "type": "module",
  "bin": {
    "logic-md-mcp": "./dist/cli.js"
  },
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "import": "./dist/index.js"
    }
  },
  "files": ["dist"],
  "scripts": {
    "build": "tsup",
    "dev": "tsup --watch"
  },
  "dependencies": {
    "@logic-md/core": "*",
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

**Note on `zod` in dependencies vs peerDependencies:** Declare `zod` as a regular dependency pinned
to the v4 range the monorepo uses. This avoids the peer dependency warning during install while
ensuring the same Zod instance is used across the workspace. If the package is consumed outside the
monorepo (standalone npm install), npm will install zod v4 alongside the SDK.

---

## New Dependencies for MCP Package — Installation

```bash
# From packages/mcp/ workspace root (or run from repo root with -w flag)
npm install @modelcontextprotocol/sdk@^1.29.0 --workspace=packages/mcp
npm install zod@^4.3.6 --workspace=packages/mcp

# Dev dependencies for MCP package
npm install -D tsup@^8.0.0 @types/node@^22.0.0 typescript@^5.7.0 --workspace=packages/mcp
```

Note: `@logic-md/core` is a workspace package declared as `"*"` — the npm workspace resolution
handles this without a separate install step.

---

## What NOT to Add (MCP Package)

| Avoid | Why | Use Instead |
|-------|-----|-------------|
| express / hono for HTTP transport | Not needed for the basic SSE mode. Node's built-in `http.createServer()` is sufficient for `NodeStreamableHTTPServerTransport` integration. Express adds ~200KB to the bundle and a dependency surface that requires security updates. | Node.js built-in `http` module |
| SSEServerTransport (legacy) | Deprecated as of MCP spec 2025-03-26. Existing hosts may still use SSE but new implementations should not start with a deprecated transport. | `NodeStreamableHTTPServerTransport` with `enableJsonResponse: false` |
| zod@^3.x | Would create a second Zod instance in node_modules alongside the workspace's v4 install. McpServer.registerTool() type inference would break because tool schema types would not match the workspace Zod version. | `zod@^4.3.6` (already in workspace root) |
| fastmcp | Third-party framework over the official SDK. Adds an abstraction layer not needed for 7 tools. The official SDK's McpServer is already the high-level API. | `@modelcontextprotocol/sdk` McpServer directly |
| @modelcontextprotocol/sdk v2.0.0-alpha | Unstable, API changes weekly, not adopted by any MCP host yet as of April 2026. | `@modelcontextprotocol/sdk@^1.29.0` |
| Separate test library for MCP protocol | `InMemoryTransport` + `Client` from the SDK covers full protocol-level testing without subprocess overhead. No mocking framework needed for tool calls. | SDK's own InMemoryTransport |
| stdin/stdout mocking for stdio tests | Tests using InMemoryTransport bypass stdin/stdout entirely — no need to mock process.stdin or capture process.stdout in unit tests. Reserve subprocess-spawning tests for integration smoke tests only. | InMemoryTransport + Client pattern |

---

## Version Compatibility (MCP Package)

| Package | Compatible With | Notes |
|---------|-----------------|-------|
| @modelcontextprotocol/sdk@1.29.0 | Node.js 18+ | Requires Node 18+ for `fetch` globals. Monorepo runs Node 25 — fully compatible. |
| @modelcontextprotocol/sdk@1.29.0 | zod@^4.3.6 | Zod v4 compatibility added in SDK v1.23.0. SDK v1.29.0 supports both v3.25+ and v4.x. |
| @modelcontextprotocol/sdk@1.29.0 | TypeScript 5.x | SDK ships its own type declarations. TypeScript 5.x is required for `NodeNext` moduleResolution to work correctly with the SDK's package exports. |
| tsup@8.x | @logic-md/core (ESM workspace package) | Same `noExternal: ['@logic-md/core']` pattern as the CLI package — verified working. |
| InMemoryTransport | vitest@3.x | No known incompatibilities. Async/await pattern maps cleanly to vitest's test runner. |

---

## Alternatives Considered (MCP Package)

| Recommended | Alternative | When to Use Alternative |
|-------------|-------------|-------------------------|
| @modelcontextprotocol/sdk McpServer | fastmcp | fastmcp if you need automatic type coercion from LLM string inputs or a decorator-based registration API. For this package, McpServer is sufficient and avoids an unnecessary abstraction layer. |
| StdioServerTransport (primary) + NodeStreamableHTTPServerTransport (secondary) | SSEServerTransport | Never for new implementations — SSE is deprecated. |
| Node.js built-in http | express / hono for HTTP mode | Use express/hono only if the HTTP MCP server needs authentication middleware, rate limiting, or CORS handling. For the basic SSE mode, these are out of scope. |
| tsup (match CLI) | tsdown | Switch when the CLI package migrates to tsdown. Do both together to avoid a mixed build system. |
| InMemoryTransport tests | Subprocess stdio tests | Subprocess tests are appropriate as final smoke tests in CI (e.g., `echo '{"method":"tools/list"}' \| npx @logic-md/mcp`) but should not be the primary test strategy — they are slow and harder to debug. |

---

## MCP Server Sources

- [@modelcontextprotocol/sdk npm — v1.29.0 latest stable](https://www.npmjs.com/package/@modelcontextprotocol/sdk) (HIGH confidence — version confirmed from search result snippet "last published 5 days ago" relative to April 2026)
- [MCP TypeScript SDK GitHub — McpServer API, transport imports](https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/server.md) (HIGH confidence — official source, fetched directly)
- [MCP TypeScript SDK GitHub — InMemoryTransport source](https://github.com/modelcontextprotocol/typescript-sdk/blob/main/src/inMemory.ts) (HIGH confidence — official source)
- [MCP server E2E testing example — InMemoryTransport + Client pattern](https://github.com/mkusaka/mcp-server-e2e-testing-example) (MEDIUM confidence — community example, pattern matches official SDK design)
- [Why MCP Deprecated SSE — SSE deprecation rationale and timeline](https://blog.fka.dev/blog/2025-06-06-why-mcp-deprecated-sse-and-go-with-streamable-http/) (HIGH confidence — matches official spec changelog)
- [MCP Transport Protocols comparison](https://mcpcat.io/guides/comparing-stdio-sse-streamablehttp/) (MEDIUM confidence — multiple sources confirm same content)
- [MCP SDK Zod v4 incompatibility issue](https://github.com/modelcontextprotocol/modelcontextprotocol/issues/1429) (HIGH confidence — official repo issue, fix confirmed in v1.23.0)
- [MCP SDK Zod peer dependency discussion](https://github.com/modelcontextprotocol/typescript-sdk/issues/802) (HIGH confidence — confirms Zod v4 backwards compat added)
- [MCP SDK ESM module resolution issue — .js extension fix](https://github.com/modelcontextprotocol/typescript-sdk/issues/218) (HIGH confidence — official repo, fix confirmed in v1.20.0+)

---

## CLI Package Stack (v1.2 Additions — `packages/cli/`)

This section documents the stack additions required for the new `packages/cli/` package.
It does NOT restate existing platform dependencies. See the Platform Stack section below for those.

### Integration Contract with @logic-md/core

`@logic-md/core` is published as ESM-only (`"type": "module"` in package.json, exports via `.js`
file extensions). Every CLI dependency must be ESM-compatible. Avoid any library that is CJS-only
or requires `.cjs` interop hacks. Node.js v25 is in use (verified from `.nvmrc` equivalent), which
means all ESM-only packages work without flags.

### CLI Framework

**Recommended: Commander.js v14.0.3**

| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| commander | 14.0.3 | CLI command parsing, subcommands, options, help text | Zero dependencies. 500M+ weekly downloads — the de facto standard. v14 supports dual CJS/ESM consumers. v15 (May 2026) will be ESM-only but v14 covers the milestone window. Startup time is ~18ms vs yargs ~35ms vs oclif ~85ms — important for a developer-facing tool used in watch loops and pre-commit hooks. Hand-rolled subcommand structure (`validate`, `lint`, `compile`, `init`, `test`, `watch`, `fmt`, `diff`) maps directly to Commander's subcommand pattern. No plugin system needed — oclif's main differentiator is irrelevant here. |

**Why not yargs:** More features (typo suggestions, built-in type coercion) but ~7 dependencies
and 2x the startup overhead. For a tool running in watch mode, that overhead compounds.

**Why not oclif:** ~30 dependencies, ~85ms startup, and adds scaffolding overhead designed for
Salesforce-scale CLIs. Overkill for 8 well-defined commands.

**Why not citty:** The unjs ecosystem choice (v0.2.1, ~18M weekly downloads). Elegant TypeScript-first
API, but still pre-1.0 semantics. Commander's 20-year stability record is more appropriate for
developer tooling with shell completion requirements.

### Interactive Prompts

**Recommended: @clack/prompts v1.2.0**

| Library | Version | Purpose | Why Recommended |
|---------|---------|---------|-------------|
| @clack/prompts | 1.2.0 | Interactive init scaffolding (template selection, project name, options) | 4KB gzipped — vs inquirer's significantly larger footprint. ESM-native. Ships opinionated beautiful output with zero configuration: automatic vertical step lines, intro/outro wrappers, grouped prompts. API is purely functional (no class instantiation, no event emitters): `intro()`, `text()`, `select()`, `multiselect()`, `confirm()`, `spinner()`, `outro()`. The `group()` function chains prompts and allows each step to reference previous answers — exactly the pattern needed for `logic-md init`. v1.2.0 released 2 days ago (2026-04-01), now ESM-only. |

**Why not inquirer:** `@inquirer/prompts` (modular v7+ form) is solid but ships heavier. The API
requires class instantiation and a configuration object per prompt. @clack/prompts is described as
"Inquirer in jQuery vs React world" — same capability, modern functional DX.

**Why not prompts:** Unmaintained since 2022, CJS-only, no ESM exports.

### File Watching

**Recommended: chokidar v5.0.x**

| Library | Version | Purpose | Why Recommended |
|---------|---------|---------|-------------|
| chokidar | ^5.0.0 | Watch mode (`logic-md watch`) — validate-on-save with auto-fix | The industry standard for file watching in Node.js tooling. Used by Vite, webpack, Vitest, and virtually every major Node.js CLI that does watch mode. v5 (Nov 2025) is ESM-only, requires Node 20+, reduced from 13 dependencies to 1, and dropped from ~150KB to ~80KB on disk. Cross-platform (macOS native fsevents, Linux inotify, Windows FSEvents). v5 drops glob support from the API (pass explicit paths or handle globs yourself with `fast-glob`) — for watching `*.logic.md` or `LOGIC.md` in a project directory, this is fine. |

**Why not fs.watch:** Node.js native but unreliable — misses events on macOS without polling, no
recursive watch on Linux before Node 22, inconsistent event payloads across platforms.

**Why not nodemon:** A process runner, not a library. Cannot be integrated into a CLI package's
`watch` command programmatically.

**Glob companion (for v5 path discovery):**

| Library | Version | Purpose | Why Recommended |
|---------|---------|---------|-------------|
| fast-glob | ^3.3.3 | Resolve `**/*.logic.md` patterns into explicit file paths before passing to chokidar v5 | chokidar v5 removed built-in glob support. fast-glob is the fastest ESM-compatible glob resolver available. Used as a one-time call at watch startup, not in the hot path. |

### Terminal Output

**Recommended: picocolors v1.x + ora v9.3.0**

| Library | Version | Purpose | Why Recommended |
|---------|---------|---------|-------------|
| picocolors | ^1.1.1 | ANSI color and style for terminal output (errors in red, success in green, warnings in yellow) | 7KB. Dual CJS/ESM support. Supports both `import` and `require`. Fastest startup in the category (0.47ms load time). For a CLI tool used in watch loops and pre-commit hooks, startup time matters. API is identical to chalk: `pc.red()`, `pc.green()`, `pc.bold()`. Handles NO_COLOR env var correctly. |
| ora | ^9.3.0 | Spinner for long operations: compilation, DAG resolution during `logic-md test` | ESM-only since v6 (2021), currently v9.3.0 (Feb 2026). 41K+ dependents. Integrates cleanly with @clack/prompts — use ora for single-operation spinners outside of prompt flows (e.g., `logic-md compile` running a compilation), use @clack/prompts' built-in spinner for init flows. |

**Why not chalk v5:** chalk v5 is ESM-only (matches our requirement) and has a richer API
(multi-line text handling, chaining). However at 101KB vs picocolors' 7KB with a longer load time,
the overhead is unjustified for the CLI use case here. Use chalk only if multi-line styled text
blocks become necessary — at that point the trade-off is worth it.

**Why not ansis:** Excellent library (CJS/ESM, 3KB), but picocolors is more universally known and
has higher ecosystem compatibility. Either works; picocolors has more adoption evidence.

### Shell Tab Completion

**Recommended: omelette v0.4.17**

| Library | Version | Purpose | Why Recommended |
|---------|---------|---------|-------------|
| omelette | ^0.4.17 | Tab completion for bash, zsh, and fish | Template-based completion API. Supports `setupShellInitFile()` for automatic installation into `~/.bash_profile`, `~/.zshrc`, or `~/.config/fish/config.fish`. Works with async functions for dynamic completion (e.g., listing available templates). Pure Node.js — no native modules. Low maintenance surface. |

**Why not tabtab:** Several forks exist (mklabs, MarshallOfSound, pnpm) with unclear maintenance
status. The pnpm fork (`@pnpm/tabtab`) is the most active but is pnpm-internal. Original
`tabtab` npm package last published 2019.

**Why not commander-completion-carapace:** Requires Carapace (a separate Go binary) to be installed.
Not appropriate for a zero-dependency developer tool installation path.

**Alternative — manual shell script generation:** For each shell, generate a static completion script
as a file and print instructions for sourcing it. This is what the Go ecosystem (cobra) does. If
omelette proves unmaintained or problematic, fall back to this approach — it requires no npm
dependency and is trivially testable.

### Build Tooling for the CLI Package

**Recommended: tsdown v0.20.3**

| Tool | Version | Purpose | Why Recommended |
|------|---------|---------|-------------|
| tsdown | ^0.20.3 | Bundle `packages/cli/` TypeScript into ESM output with bin entry point | tsup (the prior standard) is no longer actively maintained; maintainers recommend migrating to tsdown. tsdown is built on Rolldown (Rust-based bundler) and is significantly faster. API is tsup-compatible with a migration path. Outputs clean ESM, generates `.d.ts`, handles the `#!/usr/bin/env node` shebang in the CLI entry point. For the CLI package specifically, output target is `node20` (minimum required by chokidar v5). |

**Why not tsup v8.5.1:** tsup is in maintenance mode. No new features, and the official recommendation
is to migrate to tsdown. Starting new packages on tsup means inheriting that migration debt.

**Why not tsc directly:** tsc does not bundle dependencies or handle the `bin` entry shebang correctly
without additional tooling. For a distributable CLI package, bundling is required.

### Testing

The existing monorepo uses Vitest. The CLI package should use the same test runner.

| Tool | Version | Purpose | Notes |
|------|---------|---------|-------|
| vitest | (workspace — inherits root) | Unit tests for command logic, template rendering, diff algorithm | Already in the monorepo; no new dependency needed. CLI tests mock fs operations and @logic-md/core's exported functions. |

---

## New Dependencies — Installation

```bash
# From packages/cli/ workspace root
npm install commander@^14.0.3
npm install @clack/prompts@^1.2.0
npm install chokidar@^5.0.0
npm install fast-glob@^3.3.3
npm install picocolors@^1.1.1
npm install ora@^9.3.0
npm install omelette@^0.4.17

# Dev dependencies for CLI package
npm install -D tsdown@^0.20.3
```

The `packages/cli/package.json` should include:
```json
{
  "name": "@logic-md/cli",
  "type": "module",
  "bin": {
    "logic-md": "./dist/cli.js"
  },
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "import": "./dist/index.js"
    }
  },
  "dependencies": {
    "@logic-md/core": "*"
  }
}
```

---

## What NOT to Add

| Avoid | Why | Use Instead |
|-------|-----|-------------|
| inquirer / @inquirer/prompts | Heavier API surface, class-based instantiation, larger bundle. @clack/prompts covers all init use cases with less code. | @clack/prompts@1.2.0 |
| prompts | Unmaintained since 2022, CJS-only, no ESM path. | @clack/prompts@1.2.0 |
| chalk v5 | 101KB vs picocolors 7KB. Functionally equivalent for this use case. | picocolors@1.x |
| nodemon | Process runner, not a library. Cannot be integrated into programmatic watch. | chokidar@5.x |
| tabtab | Multiple unmaintained forks, unclear ownership. | omelette or manual script generation |
| oclif | 30+ dependencies, 85ms startup, plugin architecture irrelevant to 8 fixed commands. | commander@14.x |
| yargs | ~7 dependencies, 2x startup overhead vs Commander for no material gain at this CLI's complexity. | commander@14.x |
| tsup | No longer actively maintained; maintainers recommend tsdown. | tsdown@0.20.3 |
| fs.watch (native) | Unreliable cross-platform — misses events on macOS, no recursive Linux watch pre-Node 22. | chokidar@5.x |
| glob (older npm package) | `glob` v10+ is ESM-only but superseded by `fast-glob` for performance. The older `glob` v9 API is inconsistent. | fast-glob@3.x |
| ora in clack prompt flows | Mixing ora and @clack/prompts spinner creates visual conflicts (both write to stdout with ANSI escape codes). | Use @clack/prompts' built-in `spinner()` for prompt flows; reserve ora for standalone operations. |

---

## Version Compatibility

| Package | Compatible With | Notes |
|---------|-----------------|-------|
| commander@14.0.3 | Node.js 16+ | v14 supports both CJS and ESM consumers. v15 (May 2026) will be ESM-only. |
| @clack/prompts@1.2.0 | Node.js 18+ | v1.x is ESM-only; CJS consumers on Node v20+ can use `require()` of ESM via Node's loader. |
| chokidar@5.0.x | Node.js 20+ | v5 is ESM-only, requires Node 20 minimum. Monorepo runs Node 25 — fully compatible. |
| fast-glob@3.3.3 | Node.js 14+ | Dual CJS/ESM. Works in any modern Node environment. |
| picocolors@1.1.1 | Node.js 6+ | Dual CJS/ESM, broadest compatibility in the category. |
| ora@9.3.0 | Node.js 18+ | ESM-only since v6. v9.x requires Node 18+. |
| omelette@0.4.17 | Node.js 12+ | CJS. In an ESM package, import via `import { createRequire } from 'module'` or wrap in dynamic `require`. |
| tsdown@0.20.3 | Node.js 20.19+ | Rolldown-based; requires Node 20.19 as minimum for the build tool (not the output). |
| @logic-md/core@* | Node.js 18+ | ESM-only (`"type": "module"`). CLI package inherits this minimum. |

**Critical compatibility note on omelette:** omelette is CJS. In an ESM package (`"type": "module"`),
use `createRequire` from Node's built-in `module` package to import it, or isolate the completion
logic in a `.cjs` helper file. This is a known pattern and does not require changing the package type.

---

## Stack Patterns for CLI Commands

**For `logic-md init` (interactive scaffolding):**
- Use `@clack/prompts` for the entire prompt flow: `intro()` → `text()` (project name) → `select()` (template) → `multiselect()` (options) → `outro()`
- Use Commander to register the `init` subcommand and parse `--template` flag for non-interactive (CI) usage
- Templates stored as `.md` files in `packages/cli/src/templates/`

**For `logic-md watch` (validate-on-save):**
- Use `chokidar.watch()` to watch project directory for `*.logic.md` changes
- Use `fast-glob` at startup to resolve the initial file list
- Use `picocolors` for colored output (green = valid, red = error, yellow = warning)
- Call `@logic-md/core`'s `validate()` on each change event
- Use `ora` spinner during initial bulk validation on startup

**For `logic-md test` (dry-run DAG simulation):**
- Use `ora` spinner while DAG resolves
- Call `@logic-md/core`'s `resolve()` (DAG resolver) and `compileWorkflow()`
- Output with `picocolors` — node execution order, gate evaluations, pass/fail

**For `logic-md fmt` and `logic-md diff`:**
- No additional runtime dependencies beyond `@logic-md/core` and `picocolors`
- `fmt` calls `parse()` → normalizes → re-serializes via `gray-matter` (already in core's deps)
- `diff` compares two parsed LOGIC.md ASTs; output uses picocolors red/green for changes

**For shell completion:**
- Register with omelette using the top-level command name `logic-md`
- Define completions for: subcommands, `--template` values (dynamic, reads templates dir), file paths for commands that accept a file argument

---

## Alternatives Considered

| Recommended | Alternative | When to Use Alternative |
|-------------|-------------|-------------------------|
| commander@14 | citty | citty if you want TypeScript-first API with less boilerplate. Currently pre-1.0 — appropriate for internal tooling but not a public developer tool with shell completion requirements. |
| @clack/prompts | inquirer@9 | inquirer if you need highly customizable prompt rendering or have existing team knowledge. For a greenfield CLI, @clack/prompts is objectively smaller and more ergonomic. |
| chokidar@5 | Vite's built-in watcher (uses chokidar internally) | Never — this is a CLI tool, not a build system plugin. |
| picocolors | chalk@5 | chalk if you need multi-line text with style breaks correctly handled, or if you're composing complex nested styles with template literals. |
| omelette | Manual static completion scripts | If omelette's CJS interop in ESM becomes a maintenance burden, or if you want zero runtime dependency for completion. Static scripts are more portable. |
| tsdown | tsup@8.5.1 | tsup if tsdown's Rolldown-based beta status causes build issues. tsup is stable and will receive security fixes until at least 2027. |

---

## Sources

- [commander npm — v14.0.3 current, v15 ESM-only announced May 2026](https://www.npmjs.com/package/commander) (HIGH confidence — verified via jsDocs.io)
- [Commander.js GitHub releases](https://github.com/tj/commander.js/releases) — v15 ESM-only timeline confirmed (HIGH confidence)
- [npm trends: commander vs oclif vs yargs](https://npmtrends.com/commander-vs-oclif-vs-yargs) — download volumes, startup benchmarks (MEDIUM confidence — from npm-compare.com analysis)
- [@clack/prompts npm — v1.2.0 ESM-only, published 2026-04-01](https://www.npmjs.com/package/@clack/prompts) (HIGH confidence)
- [@clack/prompts changelog](https://github.com/bombshell-dev/clack/blob/main/packages/prompts/CHANGELOG.md) — v1.x ESM-only confirmation (HIGH confidence)
- [DEV: @clack/prompts the modern alternative to Inquirer](https://dev.to/chengyixu/clackprompts-the-modern-alternative-to-inquirerjs-1ohb) — size comparison, API ergonomics (MEDIUM confidence)
- [chokidar npm — v5.x ESM-only, Node 20+](https://www.npmjs.com/package/chokidar) (HIGH confidence)
- [DEV: Migrating from chokidar 3.x to 4.x](https://dev.to/43081j/migrating-from-chokidar-3x-to-4x-5ab5) — glob removal context (MEDIUM confidence)
- [picocolors GitHub](https://github.com/alexeyraspopov/picocolors) — 7KB, dual CJS/ESM, NO_COLOR support (HIGH confidence)
- [DEV: Comparison of Node.js color libraries](https://dev.to/webdiscus/comparison-of-nodejs-libraries-to-colorize-text-in-terminal-4j3a) — size and performance benchmarks (MEDIUM confidence)
- [ora npm — v9.3.0 current, ESM-only since v6](https://www.npmjs.com/package/ora) (HIGH confidence)
- [omelette GitHub](https://github.com/f/omelette) — bash/zsh/fish support, setupShellInitFile() (MEDIUM confidence — last major release 0.4.17, update cadence unclear)
- [tsdown introduction](https://tsdown.dev/guide/) — tsup successor, Rolldown-based, v0.20.3 current (HIGH confidence)
- [tsup GitHub — maintenance note](https://github.com/egoist/tsup) — maintainer recommendation to migrate to tsdown (HIGH confidence)

---

## Platform Stack (v1.0–v1.1 — Existing, Do Not Re-research)

*The full platform stack is documented below for reference. The CLI package is additive — it does
not replace or modify any of these.*

### Core Technologies

| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| Next.js | 16.1.6 | Full-stack React framework | The only framework with both RSC for server-rendered plugin browsing/auth pages AND client interactivity needed for the canvas. App Router + Turbopack (now default bundler in v16) eliminates Webpack config overhead. Self-host via Docker is trivial with `output: 'standalone'`. |
| React | 19.x (bundled with Next.js 16) | UI rendering | Required for React Flow v12 and Vercel AI SDK's streaming hooks. RSC enables zero-JS plugin sidebar with client islands for interactive canvas. |
| TypeScript | 5.x | Type safety | Non-negotiable for a platform where agent schemas, plugin manifests, and LLM call signatures must be validated end-to-end. Zod schemas co-locate with types. |
| @xyflow/react | 12.10.1 | Visual canvas (node-based UI) | The standard choice for node-based UIs in React — used by n8n itself and dozens of SaaS flow editors. v12 adds full SSR support, dark mode, and EdgeToolbar. Custom nodes render arbitrary React so each "specialist node" becomes a self-contained React component with Plugin/Skill/Model tabs, IN/OUT ports, and look-ahead ports. |
| ai (Vercel AI SDK) | 6.0.97 | Multi-provider LLM unification, agent execution, streaming | v6 (released Dec 2025) is the standard TypeScript LLM interface. One API for OpenAI, Anthropic, Google, OpenRouter, HuggingFace, NVIDIA. Supports: agentic loops, MCP tool calls, streaming SSE, typed messages, subagents. BYOK is native — user supplies keys, SDK routes to provider. Eliminates 6 separate provider SDKs. |
| @ai-sdk/openai | 3.0.31 | OpenAI direct-connection provider | Required when bypassing Vercel AI Gateway for user BYOK keys — routes directly using user's OpenAI API key. |
| @ai-sdk/anthropic | 3.0.46 | Anthropic direct-connection provider | Same pattern as above for Claude models. |
| @ai-sdk/google | 3.0.30 | Google Gemini direct-connection provider | Same pattern for Gemini family. |
| @ai-sdk/openai-compatible | 2.0.30 | OpenRouter, HuggingFace, NVIDIA adapter | OpenRouter, HuggingFace Inference, and NVIDIA NIM all expose OpenAI-compatible APIs. This single adapter covers all three without separate packages. |
| @modelcontextprotocol/sdk | 1.27.0 | MCP server + client for node tool connections | Official Anthropic SDK for MCP. Enables each plugin node to declare tool connections (`.mcp.json`) that are wired at runtime. |
| Zod | 4.3.6 | Schema validation for plugin manifests, API inputs, LLM structured outputs | v4 released mid-2025 with 14x faster string parsing and native JSON Schema export. |

### API and State Layer

| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| tRPC | 11.10.0 | Type-safe API layer between Next.js frontend and backend | v11 supports RSC natively, TanStack Query integration. |
| @tanstack/react-query | 5.90.21 | Client-side data fetching and cache | Required by tRPC v11 client. |
| Zustand | 5.0.11 | Canvas state (nodes, edges, execution state) | Standard for complex client-side state in 2025–2026. |

### Database

| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| PostgreSQL | 16.x | Primary database | Production standard for SaaS. JSONB for workflow graphs. |
| Drizzle ORM | 0.45.1 | Database access layer | Tiny bundle, SQL-first TypeScript API, serverless-safe. |
| drizzle-kit | 0.31.9 | Schema migration tooling | Required companion to drizzle-orm. |

### Queue and Background Execution

| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| BullMQ | 5.70.1 | Workflow execution job queue | Self-hostable, runs on Redis, supports job priority and retries. |
| ioredis | 5.9.3 | Redis client for BullMQ | BullMQ's recommended Redis client. |

### Authentication

| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| better-auth | 1.4.19 | User authentication and session management | Self-hostable, MIT-licensed, supports OAuth, email/password, MFA, RBAC. |

---

*Stack research for: Agentic Visual Scripting SaaS Platform (Modular9) — MCP server addition*
*Original research: 2026-02-24*
*CLI additions researched: 2026-04-03*
*MCP server additions researched: 2026-04-04*
