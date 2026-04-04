# Feature Research

**Domain:** MCP Server (`@logic-md/mcp`) — wrapping @logic-md/core as MCP tools
**Researched:** 2026-04-04
**Confidence:** HIGH (spec verified via modelcontextprotocol.io official docs + direct core inspection)

---

## MCP Protocol Primer (Context for Feature Decisions)

MCP uses JSON-RPC 2.0 over stdio or HTTP transports. A server exposes three primitive
types to any compatible host (Claude Desktop, Cursor, Copilot, custom agents):

- **Tools** — executable functions the LLM calls (`tools/list`, `tools/call`)
- **Resources** — read-only data exposed via URIs (`resources/list`, `resources/read`)
- **Prompts** — reusable parameterized message templates (`prompts/list`, `prompts/get`)

Tool results use a `content[]` array of typed content items:
- `{ type: "text", text: string }` — most common
- `{ type: "image", data: string, mimeType: string }` — base64 encoded
- `{ type: "resource_link", uri: string, ... }` — link to a resource
- `{ type: "resource", resource: { uri, mimeType, text } }` — embedded resource

Tool execution errors use `{ isError: true, content: [{ type: "text", text: "..." }] }`
in the result body — NOT a JSON-RPC protocol error — so the LLM can read the error
message and self-correct.

Tool annotations added in the Nov 2025 spec (`readOnlyHint`, `destructiveHint`,
`idempotentHint`) affect whether clients auto-approve or prompt for confirmation.
Read-only tools with `readOnlyHint: true` from trusted servers are typically auto-approved.

---

## Context: What Already Exists

`@logic-md/core` exports these pure functions (no I/O, all accept/return typed data):

- `parse(fileContent: string): ParseResult` — extracts YAML frontmatter into `LogicSpec`
- `validate(fileContent: string): ValidationResult` — JSON Schema validation with `ValidationError[]` (path + line + column)
- `compileStep(spec: LogicSpec, stepName: string, context: ExecutionContext): CompiledStep` — compiles a single named step
- `compileWorkflow(spec: LogicSpec, context: WorkflowContext): CompiledWorkflow` — compiles full workflow with DAG ordering
- `estimateTokens(text: string): number` — pure token estimation
- `getSchema(): object` — returns the full LOGIC.md JSON Schema object
- `createValidator(): AjvValidator` — creates a reusable validator instance

The CLI lint rules (`packages/cli/src/rules/lint-rules.ts`) expose `runAllRules(spec: LogicSpec, filePath: string): LintIssue[]`.
This function is currently in the CLI package — the MCP package will need either to
extract it to a shared location or re-implement it.

Template files live in the CLI package at `packages/cli/src/templates/*.logic.md` (12 templates).

The MCP server's job is to wrap these functions with the MCP protocol: stdio/SSE
transport, `tools/list` response, `tools/call` dispatch, `resources/list`, `resources/read`.

---

## Feature Landscape

### Table Stakes (Users Expect These)

Features MCP host integrators assume exist. Missing these means the server fails basic
integration tests or Claude Desktop won't load it.

| Feature | Why Expected | Complexity | Core Dependency |
|---------|--------------|------------|-----------------|
| `parse` tool — accepts file path or inline content, returns `LogicSpec` JSON | Entry gate for all LOGIC.md operations; every MCP tool server processing content has a parse step | LOW | `parse()` from `@logic-md/core` — already returns discriminated union |
| `validate` tool — full schema validation with error paths + line numbers | Primary use case: Claude validating LOGIC.md it just generated before telling user it's ready | LOW | `validate()` from `@logic-md/core` — already returns `ValidationResult` |
| `lint` tool — advisory rule checks beyond schema | Developers using Claude to author LOGIC.md need style/quality feedback as a second pass | LOW | `runAllRules()` from CLI rules — needs extraction from CLI package |
| Structured `isError: true` responses for all tool failures | MCP spec requirement; LLMs use error text to self-correct without human intervention | LOW | Protocol pattern — no library dependency |
| `tools/list` capability declaration | Required for MCP handshake; host client won't connect without this | LOW | `@modelcontextprotocol/sdk` Server class |
| stdio transport (default) | Local tool use (Claude Desktop, Cursor, VS Code Copilot) — the dominant deployment pattern | LOW | `StdioServerTransport` from `@modelcontextprotocol/sdk` |
| JSON Schema `inputSchema` on every tool | LLM uses this to know what arguments to construct; missing = malformed calls | LOW | Zod schema definitions using `z.object()` |
| Tool annotations (`readOnlyHint: true`) on read-only tools | Prevents Claude Desktop from showing a confirmation dialog for every parse/validate call | LOW | `annotations` field on tool definition |
| Graceful file-not-found errors | Every file-accepting tool must handle missing files cleanly with `isError: true` | LOW | `fs.existsSync()` guard before `readFileSync` |
| Working directory path scoping | Security: tools MUST reject `../` traversal paths outside allowed scope | MEDIUM | `path.resolve()` comparison against allowed root |
| `list_templates` tool — returns available archetype names | Claude needs to discover what templates exist before calling `init` | LOW | `readdirSync(TEMPLATES_DIR)` — same pattern as CLI `init.ts` |
| `init` tool — scaffold LOGIC.md from a template | Core scaffolding use case: Claude creates a LOGIC.md file for the user's use case | MEDIUM | Template loading + frontmatter patching already in CLI `init.ts` |
| Resources capability declaration | Required if exposing any resources; clients check for `resources` capability | LOW | Capability flag in `serverInfo` |
| `resources/list` response | Clients discover available resources; empty list is valid but schema + spec resources have clear value | LOW | Static resource definitions |

### Differentiators (Competitive Advantage)

Features that make `@logic-md/mcp` more useful than a minimal MCP wrapper.

| Feature | Value Proposition | Complexity | Core Dependency |
|---------|-------------------|------------|-----------------|
| `compile_step` tool — compile single named step into executable `CompiledStep` | Agents can preview what a LOGIC.md step resolves to at runtime — system prompt segment, quality gates, retry policy — without executing. Useful when Claude is building a Modular9 workflow. | MEDIUM | `compileStep(spec, stepName, context)` from `@logic-md/core` — pure function, accepts LogicSpec |
| `compile_workflow` tool — compile entire workflow DAG | Agents building Modular9 workflows validate DAG ordering and token budgets before execution; catches dependency errors early | MEDIUM | `compileWorkflow(spec, context)` from `@logic-md/core` — pure function |
| Inline content input on ALL tools (not just file path) | Claude can validate/parse LOGIC.md it just generated without writing a temp file; reduces roundtrips | LOW | All core functions accept `string` — no file I/O needed for inline path |
| `outputSchema` on compile tools | Enables strict schema validation of tool results in capable clients; type guidance for LLM consuming compiled output | LOW | JSON Schema derived from `CompiledStep` / `CompiledWorkflow` TypeScript types |
| `structuredContent` field alongside text content | Clients supporting structured content get typed JSON; text fallback for others. Forward-compatible with MCP spec evolution. | LOW | MCP spec `structuredContent` result field |
| SSE / Streamable HTTP transport option | Enables remote deployment (CI pipelines, hosted agent runners, GitHub Actions) | MEDIUM | `StreamableHTTPServerTransport` from `@modelcontextprotocol/sdk` |
| `LOGIC_MD_TEMPLATES_DIR` env var override | Operators running private Modular9 instances point at custom template packs; enterprise use case | LOW | `process.env` read at startup, passed to init tool |
| `LOGIC_MD_MAX_FILE_SIZE` env var | Prevents abuse in shared/hosted scenarios; bounded memory usage | LOW | Guard before `readFileSync` |
| Resource: `logic-md://schema` | LLM can inspect the full LOGIC.md JSON Schema to understand all valid fields when generating LOGIC.md; grounding for generation | LOW | `getSchema()` from `@logic-md/core` — already returns the schema object |
| Resource: `logic-md://spec` | LLM reads a human-friendly spec overview to generate valid LOGIC.md files; better than hallucinating the format | LOW | Static markdown file bundled in package |
| `listChanged` capability on tools | Future-proofs server for dynamic tool registration scenarios | LOW | Capability flag — `tools: { listChanged: true }` |

### Anti-Features (Commonly Requested, Often Problematic)

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|-----------------|-------------|
| `fmt` / auto-format tool that writes back to file | Developers want canonical YAML key ordering from Claude | MCP tools that write files are destructive; the MCP human-in-the-loop principle means file writes should be explicit user actions, not automatic LLM behavior. The CLI `fmt` command already handles this. | Return formatted content as `text` in tool result; let the host/user decide whether to write |
| `watch` / file watching tool | Continuous validation feels useful in an agentic context | Long-running operations don't fit the request/response MCP tool model; MCP tools must return a result synchronously. SSE is for server-push notifications, not polling loops. | Use the CLI `watch` command for local dev; MCP tools are stateless request/response |
| `diff` tool | Semantic diff feels relevant for agent workflows | Requires two inputs with file I/O; complex edge cases; adds scope without a clear MCP use case. CLI `diff` handles this well in the correct venue. | CLI `diff` command is the right tool; MCP is for per-file operations |
| Interactive `init` wizard via MCP | Init has an interactive wizard in the CLI | MCP tools are called by LLMs with structured arguments; TTY interaction is meaningless in the MCP context. The `init` MCP tool takes direct structured args instead. | `init` tool accepts `{ template, name }` as structured input — non-interactive by design |
| `test` / dry-run DAG simulation tool | DAG simulation seems useful in MCP context | Requires file system traversal, complex WorkflowContext construction, token budget estimation — adds scope without clear benefit over CLI `test`. The compile_workflow tool covers the structural validation. | CLI `test` command covers DAG simulation; defer to v1.x if demand arises |
| Exposing arbitrary file system reads | Hosts might want Claude to browse LOGIC.md files freely | Path traversal security risk. The filesystem MCP server is the correct primitive for file browsing; @logic-md/mcp should only accept explicit file paths. | Scope all file inputs to explicit paths passed by the LLM; no directory listing or glob expansion |
| Prompt templates for every tool | Prompts feel like a natural MCP extension | Adds surface area with low return; LLMs don't need prompt templates to call well-described tools. The tool descriptions plus the spec resource provide sufficient grounding. | One high-value prompt (`analyze-logic-md`) is sufficient for v1.x; don't pad the prompts list |
| `logic-md://files/{path}` resource template for arbitrary files | Resources can expose parameterized URIs | This would make the MCP server a general-purpose file reader, which is the filesystem server's job and a security risk | Resources stay static (`logic-md://schema`, `logic-md://spec`); file reading via tool arguments |

---

## Feature Dependencies

```
[validate tool]
    └──requires──> parse() from @logic-md/core
    └──requires──> validate() from @logic-md/core

[lint tool]
    └──requires──> parse() from @logic-md/core
    └──requires──> runAllRules() — currently in CLI package, needs extraction

[compile_step tool]
    └──requires──> parse() from @logic-md/core (raw content → LogicSpec)
    └──requires──> validate() from @logic-md/core (must be valid before compileStep)
    └──requires──> compileStep() from @logic-md/core

[compile_workflow tool]
    └──requires──> parse() from @logic-md/core
    └──requires──> validate() from @logic-md/core
    └──requires──> compileWorkflow() from @logic-md/core

[init tool]
    └──requires──> list_templates (to enumerate valid template names for input validation)
    └──requires──> template files (bundled in MCP package or pointed to by LOGIC_MD_TEMPLATES_DIR)

[list_templates tool]
    └──requires──> TEMPLATES_DIR accessible at runtime

[resource: logic-md://schema]
    └──requires──> getSchema() from @logic-md/core

[resource: logic-md://spec]
    └──requires──> static spec summary markdown file bundled in package

[SSE transport]
    └──enhances──> stdio transport (parallel, not replacing)
    └──requires──> HTTP server port configuration (env var or startup arg)

[inline content input]
    └──enhances──> [parse, validate, lint, compile_step, compile_workflow]
    └──note──> inline content must also respect LOGIC_MD_MAX_FILE_SIZE byte limit

[path scoping / security]
    └──requires──> working directory established at server startup
    └──blocks──> all file-reading tools (must validate path before readFileSync)
```

### Dependency Notes

- **lint tool requires runAllRules() extraction:** This function lives in the CLI package (`packages/cli/src/rules/lint-rules.ts`). The MCP package must either (a) depend on the CLI package, (b) move `runAllRules` to `@logic-md/core`, or (c) duplicate the rules. Moving to core is cleanest but expands core scope. Option (c) is acceptable for v1 since the rules are small.
- **compile_step/compile_workflow require a LogicSpec:** Both compiler functions accept `LogicSpec` (already parsed + validated), not raw string content. The MCP tool pipeline must be: `readFileContent → parse() → validate() → compileStep/compileWorkflow()`. This is three internal steps per tool call, not one.
- **init tool requires templates at runtime:** Templates are currently in the CLI package. The MCP package needs its own bundled copy. The `LOGIC_MD_TEMPLATES_DIR` env var provides an operator override. Templates should be copied/bundled into `packages/mcp/src/templates/` during build.
- **compile tools need a WorkflowContext:** `compileStep` and `compileWorkflow` require `ExecutionContext` / `WorkflowContext` objects. For MCP tool use, a synthetic/default context is appropriate — the tool's purpose is structural compilation, not runtime execution. Define sensible defaults in the tool implementation.

---

## MVP Definition

### Launch With (v1 — this milestone)

- [ ] `parse` tool — inline content or file path, returns `LogicSpec` as JSON text
- [ ] `validate` tool — inline content or file path, returns `ValidationError[]` with line numbers
- [ ] `lint` tool — inline content or file path, returns `LintIssue[]` advisory array
- [ ] `compile_step` tool — file path + step name, returns `CompiledStep` as JSON text
- [ ] `compile_workflow` tool — file path, returns `CompiledWorkflow` as JSON text
- [ ] `init` tool — template name + agent name, returns generated LOGIC.md content as text (does not write file)
- [ ] `list_templates` tool — returns string array of available template names
- [ ] Resource: `logic-md://schema` — JSON Schema for LOGIC.md v1.0 as `application/json`
- [ ] Resource: `logic-md://spec` — spec summary as `text/markdown`
- [ ] stdio transport (default, Claude Desktop / Cursor compatible)
- [ ] SSE transport (secondary, HTTP-based, for CI/remote use)
- [ ] `isError: true` error handling on all tools
- [ ] Tool annotations (`readOnlyHint: true` on parse/validate/lint/list_templates; `readOnlyHint: false` on init)
- [ ] Working directory path scoping — reject `../` traversal
- [ ] `LOGIC_MD_TEMPLATES_DIR` env var
- [ ] `LOGIC_MD_MAX_FILE_SIZE` env var
- [ ] Integration tests: each of the 7 tools via MCP protocol (use `@modelcontextprotocol/sdk` client in tests)

### Add After Validation (v1.x)

- [ ] `outputSchema` on compile_step and compile_workflow tools — add once `CompiledStep`/`CompiledWorkflow` types stabilize
- [ ] `structuredContent` field in compile tool results — add when major MCP clients support it broadly
- [ ] One workflow prompt: `analyze-logic-md` — guides LLM through validate → lint → compile sequence on a file

### Future Consideration (v2+)

- [ ] `diff` tool — CLI handles this; evaluate MCP demand after v1
- [ ] DAG simulation tool — complex context requirements; CLI `test` covers it
- [ ] Dynamic resource subscriptions (`subscribe: true`) — useful if LOGIC.md files change during a session (editor plugin scenario)
- [ ] `listChanged` notifications — if tool set becomes dynamic based on registered plugins

---

## Feature Prioritization Matrix

| Feature | User Value | Implementation Cost | Priority |
|---------|------------|---------------------|----------|
| `validate` tool | HIGH | LOW | P1 |
| `parse` tool | HIGH | LOW | P1 |
| `lint` tool | HIGH | LOW-MEDIUM (runAllRules extraction) | P1 |
| `list_templates` tool | HIGH | LOW | P1 |
| `init` tool | HIGH | MEDIUM | P1 |
| `compile_step` tool | MEDIUM | MEDIUM (3-step internal pipeline) | P1 |
| `compile_workflow` tool | MEDIUM | MEDIUM (3-step internal pipeline) | P1 |
| Resource: schema | MEDIUM | LOW (`getSchema()` already exists) | P1 |
| Resource: spec summary | MEDIUM | LOW (static markdown file) | P1 |
| stdio transport | HIGH | LOW (SDK provides transport) | P1 |
| SSE transport | MEDIUM | MEDIUM (HTTP binding, port config) | P1 |
| Tool annotations | MEDIUM | LOW (metadata fields) | P1 |
| Path scoping / security | HIGH | LOW (`path.resolve()` guard) | P1 |
| Env var configuration | MEDIUM | LOW (`process.env` reads at startup) | P1 |
| Integration tests | HIGH | MEDIUM (MCP client test harness) | P1 |
| Inline content input | HIGH | LOW (core functions accept strings) | P1 |
| `outputSchema` on compile tools | LOW | LOW | P3 |
| `analyze-logic-md` prompt | MEDIUM | LOW | P2 |
| `diff` tool | LOW | HIGH | P3 |
| DAG simulation tool | LOW | HIGH | P3 |

**Priority key:**
- P1: Must have for v1.3 MCP milestone launch
- P2: Add after v1.3 ships if feedback requests it
- P3: Future consideration, post v1.3

---

## Competitor Feature Analysis

No direct MCP competitors for LOGIC.md-specific tooling exist. Reference comparison
against official MCP reference servers to understand table-stakes patterns:

| Feature | Filesystem MCP Server | Git MCP Server | @logic-md/mcp Approach |
|---------|----------------------|----------------|------------------------|
| Input type | File paths (strings) | Repo path + git commands | File path OR inline content string |
| Transport | stdio | stdio | stdio + SSE |
| Resources | None | None | 2 static resources (schema + spec) |
| Prompts | None | None | 1 workflow prompt in v1.x |
| Tool annotations | `readOnlyHint` on reads | `readOnlyHint` on reads | Same pattern; all read-only tools annotated |
| Security | Path traversal guard (known CVE in v1.0) | Sandboxed to repo | Working directory scope with `path.resolve()` comparison |
| Error format | `isError: true` | `isError: true` | `isError: true` + structured JSON in text for LLM recovery |
| Config | CLI args (allowed paths) | None | Env vars (`LOGIC_MD_TEMPLATES_DIR`, `LOGIC_MD_MAX_FILE_SIZE`) |
| Published as | `@modelcontextprotocol/server-filesystem` | `@modelcontextprotocol/server-git` | `@logic-md/mcp` |

---

## Sources

- [MCP Tools Specification (2025-06-18)](https://modelcontextprotocol.io/specification/2025-06-18/server/tools) — HIGH confidence
- [MCP Resources Specification (2025-06-18)](https://modelcontextprotocol.io/specification/2025-06-18/server/resources) — HIGH confidence
- [MCP Transports Specification](https://modelcontextprotocol.io/specification/2025-06-18/basic/transports) — HIGH confidence
- [MCP Tool Annotations Blog (2026-03-16)](https://blog.modelcontextprotocol.io/posts/2026-03-16-tool-annotations/) — HIGH confidence
- [MCP Example Servers](https://modelcontextprotocol.io/examples) — HIGH confidence
- [MCP Prompts Automation (2025-07-29)](https://blog.modelcontextprotocol.io/posts/2025-07-29-prompts-for-automation/) — MEDIUM confidence
- [Path Traversal in MCP Servers (Snyk)](https://snyk.io/articles/preventing-path-traversal-vulnerabilities-in-mcp-server-function-handlers/) — MEDIUM confidence
- [MCP Error Handling Best Practices](https://mcpcat.io/guides/error-handling-custom-mcp-servers/) — MEDIUM confidence
- [MCP Zod Validation Guide](https://www.byteplus.com/en/topic/541200) — MEDIUM confidence
- @logic-md/core type definitions (`packages/logic-md-core/dist/*.d.ts`) — HIGH confidence (direct inspection)
- CLI lint implementation (`packages/cli/src/commands/lint.ts`) — HIGH confidence (direct inspection)
- CLI init implementation (`packages/cli/src/commands/init.ts`) — HIGH confidence (direct inspection)

---

*Feature research for: MCP Server (@logic-md/mcp) — LOGIC.md tooling over Model Context Protocol*
*Researched: 2026-04-04*
