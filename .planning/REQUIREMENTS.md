# Requirements: @logic-md/mcp — MCP Server

**Defined:** 2026-04-04
**Core Value:** Expose logic-md's core capabilities as MCP tools — enabling any MCP-compatible host to parse, validate, compile, and lint LOGIC.md files

## v1.3 Requirements

Requirements for MCP Server milestone. Each maps to roadmap phases.

### Package Scaffold

- [x] **PKG-01**: packages/mcp/ exists as ESM-only TypeScript package with tsconfig, tsup bundling, and workspace dependency on @logic-md/core
- [x] **PKG-02**: Package bundles @logic-md/core via tsup noExternal (private workspace package not on npm)
- [x] **PKG-03**: McpServer factory creates server with name "logic-md", version from package.json, and tool/resource registrations
- [x] **PKG-04**: Server starts via stdio transport as default (`npx @logic-md/mcp`)
- [x] **PKG-05**: Server starts via StreamableHTTP transport with `--http` flag (replaces deprecated SSE)
- [x] **PKG-06**: Process lifecycle handles SIGINT/SIGTERM gracefully with transport cleanup
- [x] **PKG-07**: Server startup completes in <500ms
- [x] **PKG-08**: All logging uses stderr (never stdout — stdout is the JSON-RPC stream)

### MCP Tools

- [x] **TOOL-01**: `logic_md_parse` tool accepts { file_path?: string, content?: string } and returns { success, spec?, errors? }
- [x] **TOOL-02**: `logic_md_validate` tool accepts { file_path?: string, content?: string } and returns { valid, errors?, warnings? }
- [x] **TOOL-03**: `logic_md_lint` tool accepts { file_path?: string, content?: string } and returns { issues[], summary }
- [x] **TOOL-04**: `logic_md_compile_step` tool accepts { file_path?: string, content?: string, step_name, context? } and returns { systemPromptSegment, outputSchema?, qualityGates[], tokenEstimate }
- [x] **TOOL-05**: `logic_md_compile_workflow` tool accepts { file_path?: string, content?: string, context? } and returns { executionPlan[], globalGates[], fallbackPolicy? }
- [x] **TOOL-06**: `logic_md_init` tool accepts { template, name?, description? } and returns { content, template_used }
- [x] **TOOL-07**: `logic_md_list_templates` tool returns { templates: { name, description, strategy }[] }
- [x] **TOOL-08**: All tools that accept file_path read files scoped to working directory only (path traversal prevention)
- [x] **TOOL-09**: All read-only tools (parse, validate, lint, compile_step, compile_workflow, list_templates) have `readOnlyHint: true` annotation
- [x] **TOOL-10**: Tool execution errors return `isError: true` with descriptive text content (not JSON-RPC errors)
- [x] **TOOL-11**: Compile tools internally pipeline parse → validate → compile (callers send raw content, not pre-parsed specs)

### MCP Resources

- [x] **RES-01**: `logic-md://schema` resource returns the JSON Schema for LOGIC.md validation
- [x] **RES-02**: `logic-md://spec` resource returns LOGIC.md specification summary as markdown

### Configuration

- [x] **CFG-01**: LOGIC_MD_TEMPLATES_DIR environment variable overrides default templates directory
- [x] **CFG-02**: LOGIC_MD_MAX_FILE_SIZE environment variable sets max file size to parse (default 1MB)

### Security

- [x] **SEC-01**: File path resolution uses realpath + trailing path separator check to prevent traversal attacks
- [x] **SEC-02**: File operations reject paths outside the working directory with clear error message

### Testing

- [x] **TEST-01**: Each tool has integration test using InMemoryTransport (full MCP protocol round-trip)
- [x] **TEST-02**: Resource endpoints tested via MCP protocol
- [x] **TEST-03**: Path traversal prevention tested with symlink and ../ attack vectors
- [x] **TEST-04**: Server initialization test verifies tool and resource registration via tools/list and resources/list

### Publishing

- [ ] **PUB-01**: Package published as @logic-md/mcp on npm with bin entry for npx execution
- [ ] **PUB-02**: README includes Claude Desktop mcpServers config example
- [ ] **PUB-03**: README includes Cursor and Windsurf config examples
- [ ] **PUB-04**: Templates copied from packages/cli/templates/ via prepack script

## Future Requirements

Deferred to next milestone. Tracked but not in current roadmap.

### MCP Prompts

- **PROMPT-01**: Reusable prompt templates for common LOGIC.md authoring tasks
- **PROMPT-02**: Guided LOGIC.md creation prompt (interactive via MCP prompt protocol)

### Advanced Features

- **ADV-01**: File watching via MCP notifications (notify host when LOGIC.md changes)
- **ADV-02**: Multi-file workspace analysis (validate all LOGIC.md in project)

## Out of Scope

| Feature | Reason |
|---------|--------|
| LLM calls from MCP server | Server is purely a tool provider — no AI reasoning |
| Stateful sessions | Each tool call is independent; no session state |
| Legacy SSE transport | Deprecated in MCP spec 2025-03-26; use StreamableHTTP |
| Moving lint rules to @logic-md/core | Scope creep — duplicate minimal set needed for MCP lint tool |
| Authentication/authorization | MCP protocol handles auth at transport layer, not tool layer |

## Traceability

Which phases cover which requirements. Updated during roadmap creation.

| Requirement | Phase | Status |
|-------------|-------|--------|
| PKG-01 | Phase 17 | Complete |
| PKG-02 | Phase 17 | Complete |
| PKG-03 | Phase 17 | Complete |
| PKG-04 | Phase 17 | Complete |
| PKG-05 | Phase 17 | Complete |
| PKG-06 | Phase 17 | Complete |
| PKG-07 | Phase 17 | Complete |
| PKG-08 | Phase 17 | Complete |
| TOOL-01 | Phase 18 | Complete |
| TOOL-02 | Phase 18 | Complete |
| TOOL-03 | Phase 18 | Complete |
| TOOL-04 | Phase 19 | Complete |
| TOOL-05 | Phase 19 | Complete |
| TOOL-06 | Phase 19 | Complete |
| TOOL-07 | Phase 18 | Complete |
| TOOL-08 | Phase 19 | Complete |
| TOOL-09 | Phase 18 | Complete |
| TOOL-10 | Phase 18 | Complete |
| TOOL-11 | Phase 19 | Complete |
| RES-01 | Phase 18 | Complete |
| RES-02 | Phase 18 | Complete |
| CFG-01 | Phase 17 | Complete |
| CFG-02 | Phase 17 | Complete |
| SEC-01 | Phase 18 | Complete |
| SEC-02 | Phase 18 | Complete |
| TEST-01 | Phase 18 | Complete |
| TEST-02 | Phase 18 | Complete |
| TEST-03 | Phase 19 | Complete |
| TEST-04 | Phase 17 | Complete |
| PUB-01 | Phase 20 | Pending |
| PUB-02 | Phase 20 | Pending |
| PUB-03 | Phase 20 | Pending |
| PUB-04 | Phase 20 | Pending |

**Coverage:**
- v1.3 requirements: 33 total
- Mapped to phases: 33
- Unmapped: 0

Phase breakdown:
- Phase 17 (Package Scaffold & Server Skeleton): PKG-01..08, CFG-01..02, TEST-04 = 11 requirements
- Phase 18 (Security, Read-Only Tools & Resources): SEC-01..02, TOOL-01..03, TOOL-07, TOOL-09..10, RES-01..02, TEST-01..02 = 12 requirements
- Phase 19 (Compile Pipeline & Init Tool): TOOL-04..06, TOOL-08, TOOL-11, TEST-03 = 6 requirements
- Phase 20 (Packaging & Publishing): PUB-01..04 = 4 requirements

---
*Requirements defined: 2026-04-04*
*Last updated: 2026-04-04 after roadmap creation (all 33 requirements mapped)*
