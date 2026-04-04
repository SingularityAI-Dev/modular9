# Project Research Summary

**Project:** @logic-md/mcp — MCP Server Package (v1.3 milestone)
**Domain:** Model Context Protocol server wrapping @logic-md/core as agentic tools
**Researched:** 2026-04-04
**Confidence:** HIGH

## Executive Summary

The v1.3 milestone adds a new `packages/mcp/` package to the existing monorepo that exposes `@logic-md/core` functions (`parse`, `validate`, `compileStep`, `compileWorkflow`, lint rules) as MCP tools over stdio and Streamable HTTP transports. This is a thin protocol adapter — not a new product. All business logic stays in `@logic-md/core`; the MCP layer is exclusively responsible for JSON-RPC framing, Zod input validation, error shaping, and transport management. Experts build MCP servers as stateless, one-file-per-tool modules with a shared server factory, no I/O in content-processing tools, and strict separation between tool registration and transport setup. The entire package is additive — `@logic-md/core` and `packages/cli/` are not modified.

The recommended approach is `@modelcontextprotocol/sdk v1.29.0` with `McpServer` (high-level API), `StdioServerTransport` as default, and `NodeStreamableHTTPServerTransport` as the secondary HTTP mode. The package must be ESM-only (`"type": "module"`, `format: ['esm']` in tsup), bundle `@logic-md/core` via `noExternal` (private workspace package not on npm), and keep the SDK as an external `dependency` — never bundled. Tool input schemas use Zod v4.3.6 from the workspace; SDK v1.29.0 supports Zod v4 since v1.23.0. Integration tests must use the SDK's built-in `InMemoryTransport` for full protocol round-trips, not direct handler function calls.

The dominant risks are operational, not architectural, and all concentrate in Phase 1. Corrupting the stdio stream with `console.log` breaks every MCP host silently with a misleading "connection closed" error. Path traversal in the `init` tool (the only file-writing tool) requires a two-step guard using `path.resolve()` followed by `fs.realpath()` — string-only normalization was the exact attack vector of CVE-2025-53109 and CVE-2025-53110 against Anthropic's own filesystem MCP server. Bundling the SDK or using the deprecated `SSEServerTransport` both produce hard-to-diagnose production failures. All of these are scaffold-time decisions that must be locked before any tool implementation begins.

---

## Key Findings

### Recommended Stack

The MCP package adds exactly one new runtime dependency to the monorepo: `@modelcontextprotocol/sdk v1.29.0`. Everything else already exists. Zod v4.3.6 (workspace), tsup v8.x (CLI precedent), TypeScript 5.7 with `NodeNext` module resolution — all carry over unchanged. Node.js v25 is the runtime; no ESM flags required.

**Core technologies:**
- `@modelcontextprotocol/sdk ^1.29.0`: MCP server framework — provides `McpServer`, both transport classes, `InMemoryTransport` for testing, and `Client` for integration tests. The only new runtime dependency. The platform already uses v1.27.0; bumping to v1.29.0 is a minor upgrade with no breaking changes.
- `@logic-md/core` (bundled via `noExternal`): source of all business logic — `parse()`, `validate()`, `compileStep()`, `compileWorkflow()`, `getSchema()`. Pure functions, zero I/O. Must be bundled because it is a private workspace package not published to npm.
- `zod v4.3.6` (workspace, external): tool input schema construction via `z.object()`. SDK v1.29.0 supports Zod v4; do not introduce a separate Zod v3 install or run `npm ls zod` showing two resolved versions.
- `tsup v8.x`: matches the CLI build pattern. `format: ['esm']` only; `noExternal: ['@logic-md/core']`. SDK and Zod are NOT in `noExternal`.
- `node:http`, `node:path`, `node:fs`, `node:crypto`: built-in Node.js modules — zero additional runtime dependencies for HTTP server, path security, and file operations.

**Critical version notes:**
- SDK v2.0.0-alpha exists but is pre-release with changing package names. Do not use — no MCP host tools have adopted it yet.
- SDK must NOT be added to tsup `noExternal`. It is a 500KB+ public package; bundling it creates duplicate Zod instances causing `w._parse is not a function` errors.
- `NodeNext` module resolution is required — all SDK imports need `.js` extension suffixes even in TypeScript source.

### Expected Features

The MVP for v1.3 is fully defined. Seven tools and two resources form the complete surface area. The feature set is verified against the official MCP spec (2025-06-18), direct inspection of `@logic-md/core` type definitions, and reference MCP servers (filesystem, git).

**Must have (table stakes — all P1):**
- `parse` tool — inline content string, returns `LogicSpec` as JSON text
- `validate` tool — inline content string, returns `ValidationError[]` with line/column numbers
- `lint` tool — inline content string, returns `LintIssue[]` advisory array
- `list_templates` tool — returns string array of available template names
- `init` tool — template name + output path, scaffolds a LOGIC.md file (the only file-writing tool)
- `compile_step` tool — content string + step name, returns `CompiledStep` as JSON text
- `compile_workflow` tool — content string, returns `CompiledWorkflow` with DAG ordering
- Resource: `logic-md://schema` — LOGIC.md JSON Schema as `application/json`
- Resource: `logic-md://spec` — spec summary markdown as `text/markdown`
- stdio transport (default), Streamable HTTP transport (`--sse` flag, secondary)
- `isError: true` error handling on all tools; tool annotations (`readOnlyHint: true` on read-only tools)
- Working directory path scoping on `init`; `LOGIC_MD_TEMPLATES_DIR` and `LOGIC_MD_MAX_FILE_SIZE` env vars
- Integration tests using `InMemoryTransport` for every tool (not direct handler calls)

**Should have (competitive — P2, post-v1.3):**
- `outputSchema` on `compile_step` and `compile_workflow` tools — once compiled types stabilize
- `structuredContent` field in compile tool results — when major MCP clients broadly support it
- One workflow prompt `analyze-logic-md` — guides LLM through validate → lint → compile sequence

**Defer (v2+):**
- `diff` tool — CLI handles this; evaluate MCP demand after v1.3
- DAG simulation tool — complex context requirements; CLI `test` command covers it
- Dynamic resource subscriptions — editor plugin scenario only

**Critical dependency note on lint tool:** `runAllRules()` currently lives in `packages/cli/src/rules/lint-rules.ts`. The MCP package must either re-implement or copy the rules into `packages/mcp/`. Moving to core is cleanest but expands core scope. Copying is acceptable for v1.3 since the rules are small. This decision must be resolved before Phase 2 begins.

**Anti-features confirmed (do not build):** auto-format tool that writes back to files (destructive, breaks human-in-the-loop principle), file watching tool (MCP tools are stateless request/response — not long-running), interactive `init` wizard (TTY is meaningless in MCP; `process.stdin` is the protocol transport), arbitrary file system reads as resources (`logic-md://files/{path}` resource template), prompt templates for every tool (one high-value prompt is sufficient).

### Architecture Approach

The architecture is a flat, one-file-per-tool adapter pattern. `src/server.ts` calls all `register*()` functions and returns a transport-agnostic `McpServer`. `src/index.ts` inspects `process.argv` and connects the server to the correct transport. Tool handlers are pure adapters: validate input with Zod, call one `@logic-md/core` function, serialize result to `content[0].text`. The `init` tool is the sole exception — it writes a file and requires the `assertWithinRoot()` security guard.

**Major components:**
1. `src/server.ts` — `createServer()` factory: constructs `McpServer`, registers all 7 tools and 2 resources, returns transport-agnostic instance. Testable without any I/O or transport setup.
2. `src/tools/` (7 files, one per tool) — each file owns its Zod input schema, handler function, and `server.tool()` registration. Independently testable by calling the handler directly for unit tests, or via `InMemoryTransport` for protocol tests.
3. `src/resources/` (2 files) — `schema.ts` calls `getSchema()` once at startup; `spec.ts` is a static string. Computed at registration time, not per-request.
4. `src/transport/stdio.ts` and `src/transport/http.ts` — 3-line wrappers. `stdio.ts` connects `StdioServerTransport`; `http.ts` creates `http.createServer()` and connects `NodeStreamableHTTPServerTransport`.
5. `src/security.ts` — `assertWithinRoot(userPath, root)` using `path.resolve()` + `startsWith()` with trailing path separator to prevent prefix-attack. Only `init` calls this.
6. `src/config.ts` — all `process.env` access centralized here with validated defaults. No tool or transport reads `process.env` directly.

**Key patterns:**
- Content-processing tools accept `content: string` (inline file text), not `file_path: string`. The host reads the file; the tool processes the string. This eliminates path traversal risk from 5 of 7 tools entirely.
- The compile tool pipeline is 3 internal steps: `readFileContent → parse() → validate() → compileStep/compileWorkflow()`. Both compiler functions require `LogicSpec` (not raw string) and a `WorkflowContext`. Define sensible synthetic defaults for the context since MCP tool use is structural compilation, not runtime execution.
- Templates are copied from `packages/cli/templates/` via a `prepack` script. They live in `packages/mcp/templates/` and are resolved at runtime via `fileURLToPath(import.meta.url)` relative to `dist/`.

**Build story:** tsup with `noExternal: ['@logic-md/core']`. SDK and Zod are external. Build order: `logic-md-core` first, then `mcp`. Templates copied via `prepack`. Package ships with `files: ["dist", "templates"]`.

### Critical Pitfalls

Research identified 9 pitfalls with HIGH-confidence sources (official SDK issue tracker, CVE advisories, confirmed production failures in named production systems).

1. **stdout logging corrupts the stdio protocol stream** — Any `console.log()` during startup or tool execution emits a non-JSON line that breaks the MCP session immediately. The MCP host reports "connection closed" — not a logging error — making root cause diagnosis difficult. Prevention: redirect all logging to `console.error` from day one. Add an ESLint rule banning `console.log` in `packages/mcp/src/`. Confirmed production incidents: azure-devops-mcp #147, claude-flow #835. Address in Phase 1 before any implementation.

2. **SSE transport is deprecated — use StreamableHTTP** — `SSEServerTransport` was deprecated in spec 2025-03-26. It has a confirmed bug where `server.connect()` silently overwrites `_transport`, breaking multi-client sessions (SDK issue #1405). Import from `streamableHttp.js`, not `sse.js`. Address in Phase 1 transport selection.

3. **Bundling SDK via `noExternal` causes duplicate Zod instances** — The SDK must stay external. Bundling it creates two Zod module instances; `instanceof` checks fail with `w._parse is not a function`. tsup `noExternal` must be `['@logic-md/core']` only. Validate by checking tarball size `<2MB` after pack. Address in Phase 1.

4. **Path traversal in file-writing tools via symlink bypass** — String-only `path.resolve()` is bypassable by creating a symlink inside the allowed directory pointing to a sensitive path outside it. This is the exact attack vector of CVE-2025-53109 and CVE-2025-53110 against Anthropic's own filesystem MCP server. Two-step validation required: `path.resolve()` followed by `fs.realpath()`. Only `init` needs this — content-processing tools have no file I/O. Address in Phase 2 before `init` implementation.

5. **Testing without protocol round-trips misses registration bugs** — Unit tests calling handler functions directly cannot catch tool name mismatches in `tools/list`, schema registration errors, or malformed `content[]` block format. The SDK's `InMemoryTransport` enables full round-trip tests without subprocess overhead. Establish this harness before writing the first tool; never ship without it.

6. **Zod version conflict between SDK and project** — `npm ls zod` must show exactly one resolved version. SDK v1.29.0 supports Zod v4; do not introduce Zod v3. Symptom if wrong: `w._parse is not a function` at tool call time despite correct TypeScript compilation. Check at Phase 1 dependency install.

7. **Process orphaning after client disconnect** — `process.stdin.resume()` without a `process.stdin.on('close', ...)` handler leaves orphaned processes after the client exits. Orphans accumulate and prevent new clean server instances. Add stdin close handler, SIGTERM/SIGINT handlers, and `unhandledRejection` handler in the entry point. Confirmed production issue: anthropics/claude-code #1935. Address in Phase 1 entry point.

8. **`@logic-md/core` must be bundled; SDK must not be** — If core is left external, installation outside the monorepo fails with `Cannot find module '@logic-md/core'`. If SDK is bundled, it inflates the tarball to 500KB+ and creates duplicate module instances. The only correct config is `noExternal: ['@logic-md/core']` with SDK in `dependencies`. Verify with a clean-environment install test in CI.

9. **ESM-only output required — CJS bundling fails at SDK auth boundary** — The SDK uses top-level `await` in auth/SSE code and depends on `pkce-challenge` (ESM-only). CJS output fails with `ERR_REQUIRE_ESM`. `format: ['esm']` only in tsup; `"type": "module"` in package.json; `NodeNext` in tsconfig. Address in Phase 1 package scaffold.

---

## Implications for Roadmap

Based on combined research, the recommended phase structure is 3 phases. The entire work is a single new package with clear internal dependency ordering: scaffold before tools, tools before integration, integration before release.

### Phase 1: Package Scaffold and Server Skeleton

**Rationale:** All Phase 2 tool work depends on getting the package configuration, module format, transport selection, bundling config, and process lifecycle right. The 5 most common MCP server failures (stdout corruption, ESM errors, duplicate Zod, deprecated SSE transport, process orphaning) are all scaffold-time decisions. Fixing them after tools are written requires touching every file. No tool should be written until `initialize` and `tools/list` respond correctly over both transports.

**Delivers:** A runnable `packages/mcp/` package that responds to `initialize` and `tools/list` via both stdio and Streamable HTTP. No tools implemented yet — just the server skeleton proving the scaffold is sound.

**Addresses:** `tools/list` and `resources/list` capability declarations, stdio transport, Streamable HTTP transport (`--sse` flag), env var configuration shell (`LOGIC_MD_TEMPLATES_DIR`, `LOGIC_MD_MAX_FILE_SIZE`), process lifecycle (stdin close handler, SIGTERM/SIGINT, unhandledRejection).

**Avoids:** stdout corruption (console.error-only convention and ESLint rule established here), ESM-only CJS bundling failure (`format: ['esm']`, `"type": "module"`), SDK bundling via `noExternal`, deprecated `SSEServerTransport`, process orphaning, Zod version conflict (`npm ls zod` verified).

**Verification:** `echo '{"jsonrpc":"2.0","id":1,"method":"initialize",...}' | node dist/index.js` — first output line is valid JSON-RPC. `npm ls zod` shows one version. `npm pack` tarball `<2MB`.

### Phase 2: Tool and Resource Implementations

**Rationale:** With a sound scaffold, each tool can be added independently. Content-processing tools (`parse`, `validate`, `lint`, `compile_step`, `compile_workflow`) have no file I/O and are straightforward thin adapters — establish the `InMemoryTransport` test harness with these first. `list_templates` and `init` require template directory access and path security. Resources are simpler than tools and can be wired after tools are complete.

**Delivers:** All 7 tools and 2 resources implemented and covered by protocol-level integration tests using `InMemoryTransport`. The server passes `mcp-inspector` tool listing and tool calling for every tool.

**Addresses:** `parse`, `validate`, `lint`, `compile_step`, `compile_workflow` tools (inline content input, `isError` error handling, `readOnlyHint: true` annotations), `init` tool (path security guard, template loading, synthetic `WorkflowContext` defaults), `list_templates` tool, `logic-md://schema` resource, `logic-md://spec` resource.

**Avoids:** Path traversal via symlink bypass (two-step guard with `fs.realpath()` in `security.ts`, written before `init` tool), testing without protocol round-trips (`InMemoryTransport` harness established first, before first tool), file path arguments on content-processing tools (accept `content: string` instead), business logic in handlers (call one core function per handler, no re-implementation).

**Design decisions to resolve before starting Phase 2:**
- Lint rules extraction: copy `runAllRules()` from CLI package or move to core. Copying is acceptable for v1.3.
- Synthetic `WorkflowContext` defaults for compile tools: inspect `packages/logic-md-core/dist/index.d.ts` to determine minimum required fields.

### Phase 3: Packaging, Publishing, and Integration Verification

**Rationale:** MCP server packages have packaging-specific failure modes that only surface in clean-environment installs. The bundling split (`@logic-md/core` bundled, SDK external) must be verified outside the monorepo. Template synchronization from CLI must be confirmed. The binary entry must be executable. This phase also produces the Claude Desktop and Cursor configuration snippets that make the package usable.

**Delivers:** Published `@logic-md/mcp` package installable via `npm install -g @logic-md/mcp` or `npx @logic-md/mcp`. Clean-environment install test passes in CI. Claude Desktop and Cursor `mcpServers` config snippet documented.

**Addresses:** `files: ["dist", "templates"]` in package.json, `prepack` template copy from CLI (`cp -r ../cli/templates ./templates`), `chmod +x dist/index.js` in postbuild, npm publish workflow, `engines: { node: ">=20" }` guard.

**Avoids:** Bundling mismatch (core bundled, SDK external — verified with clean install test), missing templates in published tarball (verify with `npm pack --dry-run` listing), binary not executable after global install (CI test with `npm pack && npm install -g *.tgz` in fresh directory).

### Phase Ordering Rationale

- Phase 1 must come before everything. All pitfalls classified as "Phase 1" in PITFALLS.md are scaffold decisions that cannot be retroactively fixed without touching every tool file. stdout logging, ESM format, transport selection, bundling config, and process lifecycle must be locked before any tool is written.
- Content-processing tools before `init` in Phase 2. Content tools have no file I/O and establish the `InMemoryTransport` test harness pattern. `init` is the only tool with file writes and path security requirements — build it after the pattern is established.
- `security.ts` written before `init` tool. The path traversal guard must exist before the first file-writing tool is implemented.
- Packaging last. The package cannot be published until tools are complete. But clean-environment install verification must be a discrete phase, not an afterthought — the bundling split only fails outside the monorepo.

### Research Flags

Phases with well-documented patterns (skip research-phase):
- **Phase 1:** All decisions resolved by this research. SDK version, transport class, tsup config, ESM format, process lifecycle patterns are all documented with exact code examples. No additional research needed.
- **Phase 2 (content tools):** Thin adapter pattern is trivially documented. Core functions are already typed and tested. No research needed.
- **Phase 3:** Standard npm packaging workflow; well-documented.

Targeted clarification needed before Phase 2 begins (not full research — 30 minutes each):
- **Lint rules extraction decision:** Inspect `packages/cli/src/rules/lint-rules.ts` to confirm the rules are small enough to copy. Decide: copy into `packages/mcp/src/` or move to `@logic-md/core`. Document the decision in the implementation plan.
- **Compile tool `WorkflowContext` defaults:** Inspect `packages/logic-md-core/dist/index.d.ts` to map the minimum fields required by `compileStep()` and `compileWorkflow()` for a synthetic structural-only context (no LLM calls).

---

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | HIGH | All versions verified via npm registry. SDK v1.29.0 + Zod v4 compatibility confirmed via SDK changelog (v1.23.0 added Zod v4 support). tsup config verified against existing CLI package in the monorepo. |
| Features | HIGH | Feature set verified against official MCP spec (2025-06-18), direct inspection of `@logic-md/core` type definitions, and CLI source code. Anti-features reasoned against MCP protocol constraints with reference to official spec and reference server implementations. |
| Architecture | HIGH | Component boundaries verified against official SDK docs and monorepo structure. Code examples verified to compile with NodeNext + ESM constraints. Path security pattern verified against CVE advisories and Snyk research. |
| Pitfalls | HIGH | All 9 pitfalls sourced from official SDK issue tracker (issues #217, #213, #906, #925, #1405), CVE advisories (CVE-2025-53109, -53110, -67364, -5273), or confirmed production incidents (azure-devops-mcp #147, claude-flow #835, anthropics/claude-code #1935). No pitfall is theoretical. |

**Overall confidence:** HIGH

### Gaps to Address

- **`runAllRules()` extraction strategy:** The lint tool requires this function which currently lives in `packages/cli/src/rules/lint-rules.ts`. Options: (a) copy into `packages/mcp/src/` — acceptable for v1.3 since rules are small; (b) move to `@logic-md/core` — cleanest but expands core scope; (c) add CLI package as a dependency — creates a coupling that doesn't otherwise exist. Resolve before Phase 2 kick-off.
- **Synthetic `ExecutionContext` defaults for compile tools:** `compileStep` and `compileWorkflow` require context objects. Inspect `packages/logic-md-core/dist/index.d.ts` to determine the minimum required fields for a structural-only compilation context. Low-effort; resolve at the start of Phase 2.
- **Per-entry tsup banner handling:** The shebang (`#!/usr/bin/env node`) must appear in the bin entry but not the library entry. tsup's `banner` applies globally. Workaround: add shebang as a first-line comment in `src/cli.ts` (tsup preserves it) or use a `postbuild` sed step. Resolve in Phase 1.

---

## Sources

### Primary (HIGH confidence)
- [MCP TypeScript SDK docs — server.md](https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/server.md) — SDK API, transport classes, InMemoryTransport pattern
- [MCP Tools Specification (2025-06-18)](https://modelcontextprotocol.io/specification/2025-06-18/server/tools) — tool annotations, isError pattern, content block format
- [MCP Resources Specification (2025-06-18)](https://modelcontextprotocol.io/specification/2025-06-18/server/resources) — resource registration, URI patterns
- [MCP Transports Specification (2025-03-26)](https://modelcontextprotocol.io/specification/2025-03-26/basic/transports) — StreamableHTTP vs deprecated SSE rationale
- [@modelcontextprotocol/sdk npm page](https://www.npmjs.com/package/@modelcontextprotocol/sdk) — version history, v1.29.0 latest stable
- `packages/logic-md-core/dist/index.d.ts` (direct monorepo inspection) — core function signatures and return types
- `packages/cli/src/commands/*.ts` and `packages/cli/tsup.config.ts` (direct monorepo inspection) — lint rules location, init template loading, tsup config precedent
- [EscapeRoute CVE-2025-53109/53110 — Cymulate](https://cymulate.com/blog/cve-2025-53109-53110-escaperoute-anthropic/) — symlink bypass in Anthropic's filesystem MCP server
- [CVE-2025-67364 — SentinelOne](https://www.sentinelone.com/vulnerability-database/cve-2025-67364/) — path traversal in fast-filesystem-mcp
- [@modelcontextprotocol/sdk issue #217](https://github.com/modelcontextprotocol/typescript-sdk/issues/217) — ERR_REQUIRE_ESM failure
- [@modelcontextprotocol/sdk issue #925](https://github.com/modelcontextprotocol/typescript-sdk/issues/925) — Zod v4 incompatibility
- [@modelcontextprotocol/sdk issue #1405](https://github.com/modelcontextprotocol/typescript-sdk/issues/1405) — connect() overwrites transport (SSEServerTransport bug)
- [anthropics/claude-code issue #1935](https://github.com/anthropics/claude-code/issues/1935) — process orphaning on stdin close
- [azure-devops-mcp issue #147](https://github.com/microsoft/azure-devops-mcp/issues/147) — startup version log corrupts stdio
- [MCP Tool Annotations Blog (2026-03-16)](https://blog.modelcontextprotocol.io/posts/2026-03-16-tool-annotations/) — readOnlyHint behavior in MCP hosts

### Secondary (MEDIUM confidence)
- [Snyk — Path Traversal in MCP Servers](https://snyk.io/articles/preventing-path-traversal-vulnerabilities-in-mcp-server-function-handlers/) — two-step path security pattern
- [Snyk — Building Secure MCP Servers](https://snyk.io/articles/building-secure-mcp-servers/) — defense-in-depth for file-reading servers
- [MCPcat — Unit Testing MCP Servers](https://mcpcat.io/guides/writing-unit-tests-mcp-servers/) — InMemoryTransport test harness pattern
- [fka.dev — Why MCP Deprecated SSE](https://blog.fka.dev/blog/2025-06-06-why-mcp-deprecated-sse-and-go-with-streamable-http/) — StreamableHTTP rationale
- [MCP Prompts for Automation (2025-07-29)](https://blog.modelcontextprotocol.io/posts/2025-07-29-prompts-for-automation/) — prompt template patterns
- [TypeScript in 2025 with ESM — Liran Tal](https://lirantal.com/blog/typescript-in-2025-with-esm-and-cjs-npm-publishing) — NodeNext tsconfig, ESM/CJS publishing constraints

---
*Research completed: 2026-04-04*
*Ready for roadmap: yes*
