# Pitfalls Research

**Domain:** MCP server added to existing ESM-only TypeScript monorepo (@logic-md/core + packages/cli)
**Researched:** 2026-04-04
**Confidence:** HIGH (multi-source: official SDK issue tracker, CVE advisories, community verified production failures)

---

## Critical Pitfalls

### Pitfall 1: console.log / process.stdout.write Corrupts the stdio Protocol Stream

**What goes wrong:**
Any write to stdout that is not a valid JSON-RPC message corrupts the MCP protocol stream for stdio transport. A single `console.log('Server started')` emitted during startup causes the client (Claude Desktop, cursor, any MCP host) to receive a non-JSON line before the first protocol message, which breaks the session immediately with a JSON parse error. The client typically reports a cryptic "connection closed" or "invalid response" error — not a logging error — making the root cause hard to diagnose.

**Why it happens:**
Node.js `console.log()` writes to stdout by default. Developers habitually use it for startup messages, debug output, and progress indicators. The MCP SDK does not intercept or redirect stdout — it is the developer's responsibility. The failure mode is well-documented but still one of the most common production MCP bugs, with confirmed incidents in the Azure DevOps MCP server (startup version log) and Claude-flow (initialization messages).

**How to avoid:**
- Redirect ALL logging to stderr: replace every `console.log` with `console.error` in the MCP server entry point and throughout any module it imports.
- Set up a logger instance at the start of the entry file: `const log = (...args) => console.error(...args)` and use it everywhere.
- Add an ESLint rule (`no-restricted-syntax` or a custom rule) banning `console.log` in `packages/mcp/src/`.
- Test with: `node dist/server.js | head -1` — the first line must be valid JSON-RPC, not a log message.

**Warning signs:**
- Any `console.log(...)` in `packages/mcp/src/`
- Import of a logger that writes to stdout by default
- Third-party dependency that logs to stdout on initialization (verify with `node -e "require('./dep')" | cat`)

**Phase to address:** Phase 1 (package scaffold + server skeleton) — establish the `console.error`-only convention before any implementation work.

---

### Pitfall 2: @modelcontextprotocol/sdk Requires ESM — CJS Bundling Fails

**What goes wrong:**
The `@modelcontextprotocol/sdk` is ESM-only. Its auth module (`auth.js`) uses `require()` to import `pkce-challenge`, which is itself ESM-only, causing `ERR_REQUIRE_ESM` at runtime when the MCP package is bundled or loaded in a CJS context (issues #217, #213 on the SDK repo). Additionally, `SSEClientTransport` and related auth code use top-level `await`, which esbuild and tsup cannot handle when targeting CJS output.

For the `@logic-md/mcp` package, which will be bundled with tsup using `noExternal` (same pattern as the CLI), this means the output format **must** be ESM only. Attempting to output CJS — even for compatibility — will fail at the auth/pkce-challenge boundary.

**Why it happens:**
The SDK was designed from the ground up as ESM. The `pkce-challenge` dependency, used for OAuth PKCE flow in auth, is a pure ESM package with no CJS entrypoint. This is not a bug — it is intentional, and the SDK maintainers have confirmed they will not add CJS support. Developers who copy the CLI's tsup config and add `format: ['cjs', 'esm']` discover this only when the CJS output crashes.

**How to avoid:**
- Set `format: ['esm']` only in tsup config for `packages/mcp/`. Do not add `'cjs'`.
- Set `"type": "module"` in `packages/mcp/package.json`.
- Set `"module": "NodeNext"`, `"moduleResolution": "NodeNext"` in `packages/mcp/tsconfig.json` — same as the CLI.
- Do NOT add `@modelcontextprotocol/sdk` to tsup's `noExternal` array (see Pitfall 3 — keep SDK as an external peerDependency).
- Verify: `node dist/server.js` on a clean install must not produce `ERR_REQUIRE_ESM`.

**Warning signs:**
- `format: ['cjs', 'esm']` or `format: ['cjs']` in tsup config
- `"type"` field missing or set to `"commonjs"` in `packages/mcp/package.json`
- Any `require('@modelcontextprotocol/sdk')` in the output dist

**Phase to address:** Phase 1 (package scaffold) — module format must be locked before any SDK imports are written.

---

### Pitfall 3: Bundling @modelcontextprotocol/sdk via noExternal Causes Duplicate Module Instances

**What goes wrong:**
If `@modelcontextprotocol/sdk` is added to tsup's `noExternal` list (bundling it into the output), and the host application that loads the MCP server also has `@modelcontextprotocol/sdk` installed, there will be two separate instances of the SDK module loaded. MCP's internal schema validation uses Zod schemas with `instanceof` checks — two separately bundled Zod schema instances will not pass each other's `instanceof` checks, causing silent validation failures or "schema is not a ZodObject" errors.

More importantly, `@modelcontextprotocol/sdk` is 500KB+ in its full form. Bundling it unnecessarily inflates the package for a tool that is always installed alongside the SDK.

**Why it happens:**
The CLI used `noExternal: ['@logic-md/core']` because `@logic-md/core` is a private workspace package not published to npm. `@modelcontextprotocol/sdk` IS published to npm and should be a declared dependency (not bundled). Developers who copy the CLI's tsup config and add the SDK to `noExternal` hit this issue.

**How to avoid:**
- Keep `@modelcontextprotocol/sdk` in `dependencies` (not `devDependencies`), not in `noExternal`.
- Add `@logic-md/core` to `noExternal` (same as CLI) because it is a private workspace package.
- The tsup config for the MCP server should be: `noExternal: ['@logic-md/core']`, all other packages external.
- Validate the published package size — if the tarball is >2MB, something is being bundled that shouldn't be.

**Warning signs:**
- `noExternal: ['@modelcontextprotocol/sdk', ...]` in tsup config
- Published package tarball >2MB
- Zod "instanceof" errors in integration tests

**Phase to address:** Phase 1 (package scaffold + build config) — set tsup config correctly before writing any tool implementations.

---

### Pitfall 4: Path Traversal in File-Reading Tools

**What goes wrong:**
MCP tools that accept a file path parameter (`parse`, `validate`, `lint`, `compile_step`, `compile_workflow`) and read from the filesystem are vulnerable to path traversal attacks. A caller can supply `../../../../etc/passwd` or `../../../.env` as the `filePath` parameter and the tool will read and return the contents of arbitrary files outside the working directory. This is not theoretical — multiple CVEs were issued in 2025 for production MCP file servers (CVE-2025-5273, CVE-2025-53109, CVE-2025-53110, CVE-2025-67364) using exactly this attack vector.

**Why it happens:**
The naive validation approach — `path.resolve(userInput).startsWith(allowedDir)` — has two bypasses: (1) string-only resolution does not follow symlinks, so a symlink inside the allowed directory pointing to `/etc` passes the prefix check; (2) path normalization using `path.normalize()` alone still allows `%2e%2e/` and Unicode normalization bypasses on some platforms. Anthropic's own filesystem MCP server was vulnerable to the symlink bypass (CVE-2025-53110).

**How to avoid:**
Two-step validation is required — both string normalization AND filesystem resolution:

```typescript
import { resolve, normalize } from 'path';
import { realpath } from 'fs/promises';

async function safePath(userInput: string, allowedDir: string): Promise<string> {
  // Step 1: normalize string-level path traversal sequences
  const normalized = resolve(allowedDir, normalize(userInput));
  // Step 2: resolve symlinks to their real filesystem target
  const real = await realpath(normalized);
  // Step 3: verify the real path is within the allowed directory
  if (!real.startsWith(resolve(allowedDir) + '/') && real !== resolve(allowedDir)) {
    throw new Error(`Path outside allowed directory: ${userInput}`);
  }
  return real;
}
```

Additionally: enforce a max file size before reading (use `LOGIC_MD_MAX_FILE_SIZE` env var); reject absolute paths that do not start within the working directory; never return raw OS error messages (they leak path information).

**Warning signs:**
- `path.resolve(userInput)` without a subsequent `fs.realpath()` call
- `path.normalize(userInput).startsWith(cwd)` used as the sole validation
- No max file size check before `fs.readFile()`
- Error messages returned to the client that include full OS paths

**Phase to address:** Phase 2 (tool implementations) — the safe path helper must be the first utility written, before any tool that reads a file.

---

### Pitfall 5: SSE Transport Is Deprecated — Build StreamableHTTP from the Start

**What goes wrong:**
The SSE transport (`SSEServerTransport`) was deprecated in MCP spec version `2025-03-26` in favour of `StreamableHTTPServerTransport`. If the MCP server is built targeting the old SSE transport class, it will require a rewrite to support modern MCP clients. The SSE transport also has a stateful connection management bug: `Server.connect(transport)` silently overwrites `this._transport`, breaking the first session's ability to receive responses when a second client connects (SDK issue #1405).

**Why it happens:**
Most MCP tutorials and blog posts written before Q2 2025 use SSE. Copy-pasted examples from these sources target the deprecated transport. The SSE class still exists in the SDK and works for the `2024-11-05` protocol version, so it does not fail at startup — it just becomes a compatibility dead-end and a maintenance burden.

For the `@logic-md/mcp` milestone, the requirement specifies "stdio (default) and SSE transports" — but the correct modern pair is **stdio and StreamableHTTP** (not SSE). The milestone spec should be read as "HTTP-based transport" meaning StreamableHTTP, not the deprecated SSE transport.

**How to avoid:**
- Use `StdioServerTransport` for the default (process-spawned) mode.
- Use `StreamableHTTPServerTransport` for the HTTP-based mode — NOT `SSEServerTransport`.
- Import from the correct subpath: `@modelcontextprotocol/sdk/server/streamableHttp.js` (not `sse.js`).
- Verify against current SDK docs — the `SSEServerTransport` class may be removed in a future SDK version.

**Warning signs:**
- `import { SSEServerTransport } from '@modelcontextprotocol/sdk/server/sse.js'` in the codebase
- Examples sourced from tutorials dated before June 2025
- Transport class named `SSEServerTransport` anywhere in the implementation

**Phase to address:** Phase 1 (package scaffold) — choose transport classes before writing any server setup code.

---

### Pitfall 6: Zod Version Conflict Between SDK and Project

**What goes wrong:**
The `@modelcontextprotocol/sdk` internally uses Zod for schema validation of tool/resource definitions. If the project also installs Zod (directly or via `@logic-md/core`), npm may resolve two different Zod versions. When the project uses Zod v4 and the SDK internally uses Zod v3 (or vice versa), tool execution fails with `w._parse is not a function` or `keyValidator._parse is not a function` because the Zod schema instances created by each version are not interoperable (SDK issues #906, #925, #1429).

The SDK has evolved toward Standard Schema (supporting Zod v4, Valibot, ArkType) in more recent versions, but if the installed SDK version predates Standard Schema support, Zod v4 tool schemas will silently fail.

**Why it happens:**
npm's package hoisting can place either Zod v3 or Zod v4 as the top-level resolved version depending on install order and version ranges. The SDK's `peerDependencies` for Zod are loosely specified. Because both versions export the same function names, TypeScript does not warn about the mismatch — it only surfaces at runtime when `_parse` is called.

**How to avoid:**
- Do NOT import Zod directly in `packages/mcp/`. Use the SDK's own exported Zod instance or use plain TypeScript types for tool input definitions.
- If Zod is needed, import it from the SDK's re-export: `import { z } from '@modelcontextprotocol/sdk'` (if the SDK exposes this). Otherwise, specify an exact Zod version constraint that matches what the installed SDK version requires.
- Run `npm ls zod` after installation and verify there is exactly one version resolved.
- Check the installed SDK version's changelog to determine which Zod version it was tested against.

**Warning signs:**
- `npm ls zod` showing two separate resolved Zod versions
- `import { z } from 'zod'` AND `@modelcontextprotocol/sdk` both present in the same package
- Tool calls returning schema validation errors during integration tests despite correct inputs

**Phase to address:** Phase 1 (dependency installation) — run `npm ls zod` as part of the package setup verification step.

---

### Pitfall 7: Testing MCP Tools Directly vs Through the Protocol

**What goes wrong:**
Developers write unit tests that call the tool handler functions directly (e.g., `handleParse(args)`) without going through the MCP Client/Server protocol stack. These tests pass, but the server fails when a real MCP client connects because: (1) the tool was registered with an incorrect input schema that doesn't match the handler's expected types, (2) the response shape doesn't match the MCP content block format (`{ type: 'text', text: '...' }`), or (3) the tool name doesn't match what was advertised in `tools/list`. Direct function tests cannot catch any of these integration failures.

**Why it happens:**
Testing through the protocol requires spawning a subprocess or using the SDK's in-memory transport, both of which feel like "too much setup" for early development. Developers defer protocol-level tests until late in the milestone, at which point fixing schema mismatches requires changing all tool definitions.

**How to avoid:**
Use the SDK's `InMemoryTransport` for integration tests — it provides full protocol round-trips without subprocess overhead:

```typescript
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';

const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
const server = createLogicMdServer(); // your server factory
await server.connect(serverTransport);
const client = new Client({ name: 'test', version: '1.0.0' }, {});
await client.connect(clientTransport);

// Now test via protocol
const result = await client.callTool({ name: 'parse', arguments: { filePath: './test.md' } });
```

Write at least one integration test per tool using this pattern. Unit tests for the handler functions are still useful but cannot replace protocol-level tests.

**Warning signs:**
- Test files that import handler functions directly and call them without a Client/Server wrapper
- No `InMemoryTransport` usage in the test suite
- All tests pass but `mcp-inspector` fails to list tools or call them

**Phase to address:** Phase 2 (tool implementations) — establish the `InMemoryTransport` test harness before writing the first tool, not after.

---

### Pitfall 8: Process Keeps Running After Client Disconnects (stdio Lifecycle)

**What goes wrong:**
A stdio MCP server process started by a client (Claude Desktop, cursor) must exit when the client closes the connection — i.e., when stdin closes (EOF). If `process.stdin.resume()` is called without a corresponding cleanup handler, or if the server does not listen for `process.stdin.on('close', ...)`, the server process becomes orphaned after the client exits. Orphaned processes accumulate over time, consuming memory and preventing the client from starting a new clean server instance. This is a confirmed production issue in Claude Code (anthropics/claude-code issue #1935).

**Why it happens:**
Node.js exits when the event loop empties. `process.stdin.resume()` — commonly called to keep stdio servers alive — prevents the event loop from draining, which is the intended behavior during normal operation. But it also means the process does not exit on stdin EOF unless the developer explicitly adds a `process.stdin.on('end', ...)` handler that calls `process.exit(0)`.

**How to avoid:**
```typescript
// Keep process alive while server is running
process.stdin.resume();

// Exit cleanly when stdin closes (client disconnected)
process.stdin.on('close', () => process.exit(0));

// Handle graceful shutdown signals
process.on('SIGTERM', () => { transport.close(); process.exit(0); });
process.on('SIGINT', () => { transport.close(); process.exit(0); });

// Prevent unhandled rejections from silently corrupting stdout
process.on('unhandledRejection', (err) => {
  console.error('Unhandled rejection:', err);
  process.exit(1);
});
```

**Warning signs:**
- `process.stdin.resume()` without a paired `process.stdin.on('close', ...)` handler
- No SIGTERM/SIGINT handlers
- `unhandledRejection` not caught (can cause silent stdout writes on some Node versions)
- No test that verifies the process exits when stdin is closed

**Phase to address:** Phase 1 (server entry point) — lifecycle management must be in the first version of the entry point.

---

### Pitfall 9: MCP Server Package Bundled with @logic-md/core but SDK Left Unbundled (or Vice Versa)

**What goes wrong:**
The `packages/mcp` package needs `@logic-md/core` bundled (private workspace package, not on npm) but `@modelcontextprotocol/sdk` unbundled (public package, declared as a dependency). Getting this wrong in either direction causes problems:

- If `@modelcontextprotocol/sdk` is bundled via `noExternal`, the package ships with a 500KB+ SDK copy and duplicate Zod instances when the host environment also has the SDK installed.
- If `@logic-md/core` is left external (not bundled), the published package requires the user to have the private workspace package available, which is impossible outside the monorepo. Installation fails with `Cannot find module '@logic-md/core'`.

**Why it happens:**
The CLI's tsup config (`noExternal: ['@logic-md/core']`) is the correct pattern. Developers adding the MCP package may either copy this exactly (forgetting to keep the SDK external) or forget to include `@logic-md/core` in `noExternal` (assuming workspace resolution works at install time). Both mistakes are silent until the published package is tested in a clean environment.

**How to avoid:**
- tsup config for `packages/mcp/`: `noExternal: ['@logic-md/core']`, with `@modelcontextprotocol/sdk` as an explicit `external` or simply not in `noExternal`.
- Add `@modelcontextprotocol/sdk` to `packages/mcp/package.json` `dependencies` (not `devDependencies`).
- Test the published package with: `mkdir /tmp/mcp-test && cd /tmp/mcp-test && npm install @logic-md/mcp && node -e "import('@logic-md/mcp')"`.
- Run this clean-environment test in CI before any release.

**Warning signs:**
- `@logic-md/core` listed as a `dependency` in `packages/mcp/package.json` (it must be bundled, not declared)
- `@modelcontextprotocol/sdk` in `noExternal` array
- Published tarball larger than 3MB
- No clean-environment install test in CI

**Phase to address:** Phase 1 (package scaffold) and Phase 3 (packaging/release) — establish the bundling config at scaffold, verify at release.

---

## Technical Debt Patterns

Shortcuts that seem reasonable but create long-term problems.

| Shortcut | Immediate Benefit | Long-term Cost | When Acceptable |
|----------|-------------------|----------------|-----------------|
| `console.log` for MCP server startup messages | Familiar debugging habit | Corrupts stdio protocol stream; client fails to connect | Never — use `console.error` from day one |
| Testing tool handlers directly without the protocol | Simpler tests, faster to write | Misses schema registration bugs, response shape mismatches | Only for pure logic unit tests; always supplement with in-process protocol tests |
| Using `SSEServerTransport` instead of `StreamableHTTPServerTransport` | Existing tutorial examples | Deprecated in spec 2025-03-26; compatibility dead-end with modern clients | Never for new implementations |
| `path.resolve(input)` without `fs.realpath()` | Simpler validation code | Symlink bypass: CVE-2025-53109, CVE-2025-53110, CVE-2025-67364 | Never when the path is user-supplied |
| Bundling `@modelcontextprotocol/sdk` into the output | Single-file distribution | Duplicate Zod instances, 500KB+ size bloat, `_parse` errors | Never — keep SDK as external dependency |
| Skipping `engines` field in `packages/mcp/package.json` | Less friction to publish | Users on Node 18 get cryptic ESM/SDK errors | Only for monorepo-internal packages; never for published npm packages |
| Returning raw `Error.message` from tool handlers | Easy error propagation | Leaks internal paths, module names, stack frames to MCP clients | Only if the message is pre-sanitized |

---

## Integration Gotchas

Common mistakes when connecting the MCP server to `@logic-md/core` and the SDK.

| Integration | Common Mistake | Correct Approach |
|-------------|----------------|------------------|
| `@modelcontextprotocol/sdk` tool registration | Registering tool schemas using plain JSON Schema objects when the SDK version expects Zod | Use `z.object({...})` from Zod (matching the SDK's version) or use Standard Schema if the SDK version supports it |
| Tool response format | Returning `{ result: '...' }` from a tool handler | Must return `{ content: [{ type: 'text', text: '...' }] }` — the MCP protocol content block format |
| Tool error handling | Throwing an Error from a tool handler | Catch all errors and return `{ content: [...], isError: true }` — thrown errors crash the session, not individual tool calls |
| `@logic-md/core` parse errors | Passing the raw `ParseError` object to the MCP response | Serialize to a human-readable string: `result.error.message` — Zod/AJV error objects are not JSON-serializable in all Node versions |
| File path handling | Accepting `filePath` relative to the caller's CWD | The MCP server process has its own CWD — always resolve paths relative to the working directory passed by the caller, not `process.cwd()` of the server process |
| Resource registration | Defining resources with a static `uri` | Use `uriTemplate` for parameterized resources (e.g., schema for different LOGIC.md versions) |
| `init` tool writing files | Writing to arbitrary paths supplied by the caller | Scope all writes to a `targetDir` parameter validated the same way as file reads |

---

## Performance Traps

Patterns that work at small scale but fail as usage grows.

| Trap | Symptoms | Prevention | When It Breaks |
|------|----------|------------|----------------|
| Reading full file contents before size check | `validate` tool hangs or OOMs on 100MB file | Check `fs.stat().size` against `LOGIC_MD_MAX_FILE_SIZE` before any `fs.readFile()` call | Any file >10MB in a misconfigured workspace |
| Synchronous file I/O in tool handlers | MCP client times out; server appears frozen | All file operations must be `await`-ed with `fs/promises` — never use `fs.readFileSync` | Any file operation during a concurrent tool call |
| Re-initializing `@logic-md/core` on every tool call | Each tool call takes 50-200ms longer than necessary | Initialize the core parser/validator once at server startup, not inside each tool handler | First concurrent tool call |
| No timeout on `compile_workflow` for deeply nested DAGs | Client waits indefinitely; session appears hung | Add a 30-second abort signal to compilation calls; return a timeout error to the client | Workflows with 50+ steps or circular references |
| Serving both stdio and HTTP simultaneously in one process | Port conflicts; stdio corruption if HTTP error logs to stdout | Run as two separate commands (`server stdio` vs `server http`) with separate entry points | Any multi-transport production deployment |

---

## Security Mistakes

Domain-specific security issues for a file-reading MCP server.

| Mistake | Risk | Prevention |
|---------|------|------------|
| Path traversal via `../` sequences in `filePath` | Read arbitrary files on the system (`/etc/passwd`, `.env`, SSH keys) | `path.resolve` + `fs.realpath` two-step validation; verify result starts with allowed dir |
| Symlink bypass of directory restriction | Symlink in allowed dir pointing to `/etc` passes string-only check | Always call `fs.realpath()` to resolve symlinks before the directory prefix check |
| Returning full file contents on parse error | Error messages reveal file contents to MCP caller | Return only error summary, line/column info; never echo the raw file content in error responses |
| No max file size limit | 100MB file causes OOM; potential DoS | Check `LOGIC_MD_MAX_FILE_SIZE` env var before reading; default to 1MB max |
| `init` tool writing to arbitrary `targetDir` | Server writes files anywhere on the filesystem | Validate `targetDir` with the same two-step path check as file reads |
| Stack traces in MCP error responses | Exposes internal module paths, function names, dependency versions | Catch all errors at the tool boundary; log full stack to stderr; return only the message string to the client |
| Unbounded template directory path from env var | `LOGIC_MD_TEMPLATES_DIR=/etc/sensitive` would allow listing sensitive paths as templates | Validate env var values at startup: must be absolute path pointing to an existing directory |

---

## "Looks Done But Isn't" Checklist

Things that appear complete but are missing critical pieces.

- [ ] **stdio transport:** Appears done when server starts — verify with `echo '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2024-11-05","capabilities":{},"clientInfo":{"name":"test","version":"1.0"}}}' | node dist/server.js` — first line of output must be valid JSON-RPC, not a log message
- [ ] **Tool registration:** Appears done when `tools/list` returns results — verify each tool can actually be called with valid args via `client.callTool(...)` without an error response
- [ ] **Path security:** Appears done when `../../etc/passwd` is rejected — verify symlink bypass: create a symlink inside the test directory pointing to `/tmp`, call the tool with the symlink path, verify it is rejected
- [ ] **Error handling:** Appears done when tools return errors for bad input — verify no tool call can throw an unhandled exception (use a fuzzer input: empty string, null bytes, 10000-char string)
- [ ] **Process lifecycle:** Appears done when server starts and responds — verify the process exits when stdin is closed: `echo "" | node dist/server.js; echo "exit code: $?"`
- [ ] **Clean install:** Appears done when `npm link` works locally — test `npm pack && npm install -g *.tgz` in a fresh directory with no workspace packages available
- [ ] **Zod version:** Appears done when tools compile — run `npm ls zod` and verify only one Zod version is resolved
- [ ] **Integration tests:** Appears done when unit tests pass — verify tests use `InMemoryTransport` client/server round-trips, not direct handler function calls
- [ ] **SSE vs StreamableHTTP:** Appears done when HTTP transport works — verify the import path is `streamableHttp.js`, not `sse.js`

---

## Recovery Strategies

When pitfalls occur despite prevention, how to recover.

| Pitfall | Recovery Cost | Recovery Steps |
|---------|---------------|----------------|
| stdout logging corrupting stdio | LOW | Find and replace all `console.log` with `console.error`; patch release same day |
| Path traversal vulnerability discovered post-release | HIGH | Patch release immediately with `fs.realpath()` validation; publish security advisory; notify users via npm advisory |
| Bundled SDK causing duplicate Zod instances | MEDIUM | Move SDK to `external` in tsup config; re-publish; users must `npm update` |
| SSE transport deprecated, clients stop connecting | MEDIUM | Migrate to `StreamableHTTPServerTransport`; minor version bump; update docs |
| Zod version conflict breaking tool calls | MEDIUM | Pin exact Zod version matching SDK; add `npm ls zod` check to CI; patch release |
| Process orphaning after client disconnect | LOW | Add `process.stdin.on('close', ...)` handler; patch release; users kill orphans with `pkill -f logic-md-mcp` |
| Tool response format wrong (not returning content blocks) | LOW | Update all tool handlers to return `{ content: [{ type: 'text', text }] }`; schema tests catch this |

---

## Pitfall-to-Phase Mapping

How roadmap phases should address these pitfalls.

| Pitfall | Prevention Phase | Verification |
|---------|------------------|--------------|
| stdout logging corrupting stdio | Phase 1: server skeleton | `echo <init-msg> \| node dist/server.js \| head -1` is valid JSON-RPC |
| SDK ESM-only / CJS bundling fails | Phase 1: package scaffold | `format: ['esm']` only; `node dist/server.js` no ERR_REQUIRE_ESM |
| SDK bundled via noExternal (wrong) | Phase 1: tsup config | `npm ls` shows SDK as external; tarball <2MB |
| Zod version conflict | Phase 1: dependency install | `npm ls zod` shows single resolved version |
| SSE deprecated / using StreamableHTTP | Phase 1: transport selection | Import from `streamableHttp.js`, not `sse.js` |
| Process lifecycle (orphan on disconnect) | Phase 1: entry point | `echo "" \| node dist/server.js; echo $?` exits 0 |
| Path traversal (string-only normalize) | Phase 2: first file-reading tool | Fuzzing test + symlink bypass test in CI |
| Bundling mismatch (@logic-md/core vs SDK) | Phase 1 + Phase 3: scaffold + release | Clean-install test in CI; tarball size check |
| Testing without protocol round-trips | Phase 2: tool implementations | All integration tests use InMemoryTransport |
| Tool response format wrong | Phase 2: first tool | Integration test verifies `content[0].type === 'text'` |

---

## Sources

- [@modelcontextprotocol/sdk fails in CommonJS projects — SDK issue #217](https://github.com/modelcontextprotocol/typescript-sdk/issues/217) — HIGH confidence, official issue tracker
- [CJS Build Fails Due to Top-Level Await in SSEClientTransport — SDK issue #213](https://github.com/modelcontextprotocol/typescript-sdk/issues/213) — HIGH confidence, official issue tracker
- [MCP SDK v1.17.5 Incompatible with Zod v4 — SDK issue #925](https://github.com/modelcontextprotocol/typescript-sdk/issues/925) — HIGH confidence, official issue tracker
- [Zod version compatibility issue — SDK issue #906](https://github.com/modelcontextprotocol/typescript-sdk/issues/906) — HIGH confidence, official issue tracker
- [connect() silently overwrites transport — SDK issue #1405](https://github.com/modelcontextprotocol/typescript-sdk/issues/1405) — HIGH confidence, official issue tracker
- [Non-JSON stdio version log causes clients to fail — azure-devops-mcp issue #147](https://github.com/microsoft/azure-devops-mcp/issues/147) — HIGH confidence, official issue tracker
- [MCP server stdio mode corrupted by stdout log messages — claude-flow issue #835](https://github.com/ruvnet/claude-flow/issues/835) — HIGH confidence, official issue tracker
- [MCP servers not properly terminated — anthropics/claude-code issue #1935](https://github.com/anthropics/claude-code/issues/1935) — HIGH confidence, official issue tracker
- [EscapeRoute: Breaking Anthropic's Filesystem MCP Server (CVE-2025-53109, CVE-2025-53110) — Cymulate](https://cymulate.com/blog/cve-2025-53109-53110-escaperoute-anthropic/) — HIGH confidence, security advisory
- [CVE-2025-67364: fast-filesystem-mcp Path Traversal — SentinelOne](https://www.sentinelone.com/vulnerability-database/cve-2025-67364/) — HIGH confidence, CVE advisory
- [CVE-2025-5273: Markdownify MCP Path Traversal — Miggo](https://www.miggo.io/vulnerability-database/cve/CVE-2025-5273) — HIGH confidence, CVE advisory
- [Preventing Path Traversal Vulnerabilities in MCP Server Function Handlers — Snyk](https://snyk.io/articles/preventing-path-traversal-vulnerabilities-in-mcp-server-function-handlers/) — HIGH confidence, Snyk security research
- [Building Secure MCP Servers — Snyk](https://snyk.io/articles/building-secure-mcp-servers/) — HIGH confidence, Snyk security research
- [Why MCP Deprecated SSE and Went with Streamable HTTP — fka.dev](https://blog.fka.dev/blog/2025-06-06-why-mcp-deprecated-sse-and-go-with-streamable-http/) — MEDIUM confidence, practitioner analysis
- [TypeScript SDK server.md — official docs](https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/server.md) — HIGH confidence, official documentation
- [Unit Testing MCP Servers — MCPcat](https://mcpcat.io/guides/writing-unit-tests-mcp-servers/) — MEDIUM confidence, practitioner guide
- [Stop Vibe-Testing Your MCP Server — jlowin.dev](https://www.jlowin.dev/blog/stop-vibe-testing-mcp-servers) — MEDIUM confidence, practitioner guide
- [Build stdio MCP Servers — MCPcat](https://mcpcat.io/guides/building-stdio-mcp-server/) — MEDIUM confidence, practitioner guide
- [MCP SDK Debugging — Model Context Protocol official docs](https://modelcontextprotocol.io/docs/tools/debugging) — HIGH confidence, official documentation
- [TypeScript in 2025 with ESM and CJS publishing is still a mess — Liran Tal](https://lirantal.com/blog/typescript-in-2025-with-esm-and-cjs-npm-publishing) — HIGH confidence, practitioner analysis

---
*Pitfalls research for: MCP server added to @logic-md ESM monorepo*
*Researched: 2026-04-04*
