# Roadmap

> Last updated: 2026-04-09 (quick-3 docs, quick-4 SSE reconnect, quick-5 Render worker, Vercel→Render wiring, Shiki code rendering, error-visibility fixes)

## Vision

Enable anyone to build sophisticated multi-agent AI workflows by wiring together specialist nodes on a visual canvas — without writing code.

## Milestones

- ✅ **v1.0 Core Platform** — Phases 1-6 (shipped 2026-03-01)
- ✅ **M2 AI Orchestration & UI** — Phase 7 (shipped 2026-03-31)
- ✅ **v1.1 Logic-MD Reasoning Middleware** — Phases 8-11 (shipped 2026-04-03)
- ✅ **v1.2 CLI Extension** — Phases 12-16 (shipped 2026-04-04)
- 🚧 **v1.3 MCP Server** — Phases 17-19 complete, Phase 20 pending
- ✅ **M6 Claude Code Plugin** — Slash commands + MCP integration (shipped 2026-04-05)
- ✅ **quick-3 In-App Docs** — `/docs` route, Getting Started / Core Concepts / Guides content (shipped 2026-04-07)
- ✅ **quick-4 SSE Reconnection** — event IDs, `/state` + `/events` catch-up endpoints, visibility-aware reconnect (shipped 2026-04-07)
- ✅ **quick-5 Render Worker Deployment** — Upstash TLS config, HTTP keepalive, `render.yaml` blueprint, BullMQ error surfacing (shipped 2026-04-08)

## Near-Term Backlog (Not Yet Phased)

- [ ] **Phase 20: `@logic-md/mcp` npm publish** — bin entry, template copy in prepack, README config examples for Claude Desktop / Cursor / Windsurf, `npx @logic-md/mcp` smoke test
- [ ] **Error normalizer: NVIDIA / NIM branch** — currently any NVIDIA API error (401, 429, model not found, raw fetch failure) falls through to the generic "An unexpected error occurred" string because `normalizeError` only recognizes `openai` and `anthropic` providers and only extracts `status` from a `.status` field that string-thrown errors lack
- [ ] **Artifacts Builder: stop wrapping the whole output in one code fence** — system prompt currently produces output where markdown narrative and code are all inside a single unclosed ``` block, which defeats per-block syntax highlighting and mangles headings. Needs a targeted prompt revision to fence only the code sections.
- [ ] **Orphan `running` rows in `execution_history`** — a few rows from early Render worker builds never transitioned to a terminal state because the worker crashed mid-run on `ERR_PACKAGE_PATH_NOT_EXPORTED`. Clutters monitor history until reaped.
- [ ] **Orphaned env vars on Render worker** — `OPENAI_API_KEY` (currently holds an `nvapi-…` value), `ANTHROPIC_API_KEY`, `STORYFORGE_API_KEY` are declared in `render.yaml` and set on the service but no code path reads them. The LLM gateway loads keys from `encryptedCredentials` in Postgres keyed by user + provider. Safe to delete in a future cleanup.
- [ ] **Session user `00000000-0000-0000-0000-000000000000`** — recent runs show this sentinel userId. Either the demo/anon path is leaking into auth-gated routes or `getSessionUserId()` is returning a placeholder in some code path. Worth confirming it's intentional.

## Phases

<details>
<summary>✅ v1.0 Core Platform (Phases 1-6) — SHIPPED 2026-03-01</summary>

- [x] **Phase 1: Foundation** — Auth, DB, settings, shell
- [x] **Phase 2: Canvas & Plugin System** — React Flow, plugin registry, specialist nodes, sidebar
- [x] **Phase 3: Execution Engine, LLM Gateway & Triggers** — Agent-runner, BullMQ worker, SSE, cron/webhook/chat
- [x] **Phase 4: AI Look-Ahead System** — Filter edges, cache, timeline
- [x] **Phase 5: Docker Self-Host Packaging & Deployment** — Compose, Traefik, setup gate, export/import
- [x] **Phase 6: Launch Hardening & Validation** — Lint, CSP, audit, stress test, tests, launch checklist

</details>

<details>
<summary>✅ M2 AI Orchestration & UI (Phase 7) — SHIPPED 2026-03-31</summary>

- [x] **Phase 7: AI Orchestration & UI** — AI chat, 120 plugins, Vercel executor, Knowledge Base, Composer, connectors

</details>

<details>
<summary>✅ v1.1 Logic-MD Reasoning Middleware (Phases 8-11) — SHIPPED 2026-04-03</summary>

- [x] **Phase 8: Plugin SDK & Middleware Engine Core** — Manifest schema, registry loader, LogicMiddleware, agent-runner integration
- [x] **Phase 9: Contract Validation, Quality Gates & Circuit Breaker** — Output schema validation, gate runners, retry/escalate/fallback, circuit breaker
- [x] **Phase 10: Visual LOGIC.md Editor** — Strategy selector, contract editor, quality gate builder, raw YAML, import/export
- [x] **Phase 11: Execution Trace** — TraceCollector, node:trace SSE events, TraceInspector UI

</details>

<details>
<summary>✅ v1.2 CLI Extension (Phases 12-16) — SHIPPED 2026-04-04</summary>

- [x] **Phase 12: Package Scaffold and Core Validation** — ESM-only CLI, validate, lint, --json, --fix, exit codes
- [x] **Phase 13: Compile, Format, Init, and Templates** — compile, fmt, init wizard, 12 archetype templates
- [x] **Phase 14: Test Command — DAG Simulation** — dry-run execution plan, token budgets, contract compatibility
- [x] **Phase 15: Watch Mode and Semantic Diff** — watch with auto-fix, structural diff with section grouping
- [x] **Phase 16: Shell Completion, Packaging, and Release** — bash/zsh/fish completion, npm global install

</details>

### 🚧 v1.3 MCP Server (3/4 Phases Complete)

**Milestone Goal:** Expose @logic-md/core capabilities as MCP tools — any MCP-compatible host (Claude Desktop, Cursor, Windsurf) can parse, validate, compile, and lint LOGIC.md files via the `@logic-md/mcp` package.

- [x] **Phase 17: Package Scaffold and Server Skeleton** — ESM package, tsup config, stdio/HTTP transports, process lifecycle, env config, server init test (completed 2026-04-04)
- [x] **Phase 18: Security, Read-Only Tools, and Resources** — path traversal guard, parse/validate/lint/list_templates tools, resources, annotations, error handling, integration tests (completed 2026-04-04)
- [x] **Phase 19: Compile Pipeline and Init Tool** — compile_step/compile_workflow/init tools, parse→validate→compile pipeline, path security on init, path traversal tests (completed 2026-04-05)
- [ ] **Phase 20: Packaging and Publishing** — prepack template copy, bin entry, README config examples, npm publish

### ✅ M6 Claude Code Plugin (shipped 2026-04-05)

- [x] 5 slash commands: `/logic:status`, `/logic:apply`, `/logic:validate`, `/logic:init`, `/logic:compile`
- [x] MCP server config in `.claude/settings.json`
- [x] 4 Claude Code workflow templates (code-review, debug-workflow, refactor, architecture)
- [x] Plugin documentation at `docs/claude-code-plugin.md`

## Phase Details

### Phase 17: Package Scaffold and Server Skeleton
**Goal**: A runnable `packages/mcp/` package that responds correctly to `initialize`, `tools/list`, and `resources/list` over both stdio and Streamable HTTP transports — all scaffold-time risks eliminated before any tool is written
**Depends on**: Phase 16 (v1.2 complete)
**Requirements**: PKG-01, PKG-02, PKG-03, PKG-04, PKG-05, PKG-06, PKG-07, PKG-08, CFG-01, CFG-02, TEST-04
**Success Criteria** (what must be TRUE):
  1. `echo '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"test","version":"0"}}}' | node packages/mcp/dist/index.js` responds with valid JSON-RPC on stdout (nothing else on stdout)
  2. `npm ls zod` in the monorepo shows exactly one resolved Zod version with no duplicates
  3. `npm pack --dry-run` in `packages/mcp/` produces a tarball under 2MB with SDK not bundled
  4. Sending SIGTERM or closing stdin causes the server process to exit cleanly (no orphaned processes)
  5. `LOGIC_MD_TEMPLATES_DIR=/tmp LOGIC_MD_MAX_FILE_SIZE=500000 node packages/mcp/dist/index.js` starts without errors and picks up the env var overrides
**Plans:** 2 plans
Plans:
- [ ] 17-01-PLAN.md — Package scaffold, build config, server factory, and env config
- [ ] 17-02-PLAN.md — Transports, entry point, lifecycle, and integration test

### Phase 18: Security, Read-Only Tools, and Resources
**Goal**: All five read-only tools (parse, validate, lint, compile_step for content, list_templates) and both resources are implemented, annotated correctly, and covered by full MCP protocol integration tests — security guard written before any file-reading path is possible
**Depends on**: Phase 17
**Requirements**: SEC-01, SEC-02, TOOL-01, TOOL-02, TOOL-03, TOOL-07, TOOL-09, TOOL-10, RES-01, RES-02, TEST-01, TEST-02
**Success Criteria** (what must be TRUE):
  1. An MCP client calling `logic_md_parse` with `{ content: "..." }` receives a `{ success, spec }` response with `readOnlyHint: true` in the tool listing
  2. An MCP client calling `logic_md_validate` with invalid LOGIC.md content receives `{ valid: false, errors: [...] }` with line/column numbers — not a JSON-RPC error
  3. An MCP client calling `logic_md_list_templates` returns the full template array; calling `logic_md_lint` returns `{ issues[], summary }` — both via `InMemoryTransport` round-trip
  4. Reading `logic-md://schema` resource returns valid JSON Schema; reading `logic-md://spec` resource returns markdown text
  5. A file path containing `../` passed to any tool that accepts `file_path` is rejected with a clear "outside working directory" error and `isError: true`
**Plans**: TBD

### Phase 19: Compile Pipeline and Init Tool
**Goal**: The two compile tools and the init tool are fully implemented — compile tools internally pipeline parse → validate → compile so callers pass raw content, and the init tool writes files safely using the two-step realpath security guard
**Depends on**: Phase 18
**Requirements**: TOOL-04, TOOL-05, TOOL-06, TOOL-08, TOOL-11, TEST-03
**Success Criteria** (what must be TRUE):
  1. An MCP client calling `logic_md_compile_step` with raw LOGIC.md content and a step name receives `{ systemPromptSegment, qualityGates[], tokenEstimate }` without the caller needing to parse first
  2. An MCP client calling `logic_md_compile_workflow` with raw LOGIC.md content receives `{ executionPlan[], globalGates[], fallbackPolicy? }` — the pipeline (parse → validate → compile) runs internally
  3. An MCP client calling `logic_md_init` with `{ template: "analyst", name: "my-agent" }` returns `{ content, template_used }` — no file is written outside the working directory
  4. A symlink inside the working directory pointing to a path outside it is rejected by the security guard when passed as `file_path` (realpath check catches it, not just string normalization)
  5. A `../` path traversal attempt via `file_path` to any file-reading tool is rejected with `isError: true` and does not read the file
**Plans**: TBD

### Phase 20: Packaging and Publishing
**Goal**: `@logic-md/mcp` is published to npm, installable via `npx @logic-md/mcp` or `npm install -g @logic-md/mcp`, with templates included in the tarball and README config examples for Claude Desktop, Cursor, and Windsurf
**Depends on**: Phase 19
**Requirements**: PUB-01, PUB-02, PUB-03, PUB-04
**Success Criteria** (what must be TRUE):
  1. `npx @logic-md/mcp` in a clean environment (outside the monorepo) starts the server and responds to `initialize` without errors
  2. Claude Desktop `mcpServers` config with `"command": "npx", "args": ["@logic-md/mcp"]` connects successfully and lists all 7 tools
  3. `npm pack --dry-run` confirms the `templates/` directory is included in the tarball alongside `dist/`
  4. README contains copy-paste ready `mcpServers` config blocks for Claude Desktop, Cursor, and Windsurf
**Plans**: TBD

## Progress

**Execution Order:** 17 → 18 → 19 → 20

| Phase | Milestone | Plans Complete | Status | Completed |
|-------|-----------|----------------|--------|-----------|
| 1. Foundation | v1.0 | 5/5 | Complete | 2026-03-01 |
| 2. Canvas & Plugin System | v1.0 | 7/7 | Complete | 2026-03-01 |
| 3. Execution Engine & Triggers | v1.0 | 6/6 | Complete | 2026-03-01 |
| 4. AI Look-Ahead | v1.0 | 5/5 | Complete | 2026-03-01 |
| 5. Docker Self-Host | v1.0 | 4/4 | Complete | 2026-03-01 |
| 6. Launch Hardening | v1.0 | 4/4 | Complete | 2026-03-01 |
| 7. AI Orchestration & UI | M2 | 1/1 | Complete | 2026-03-31 |
| 8. Plugin SDK & Middleware Core | v1.1 | 2/2 | Complete | 2026-04-03 |
| 9. Contract Validation & Gates | v1.1 | 2/2 | Complete | 2026-04-03 |
| 10. Visual LOGIC.md Editor | v1.1 | 3/3 | Complete | 2026-04-03 |
| 11. Execution Trace | v1.1 | 2/2 | Complete | 2026-04-03 |
| 12. Package Scaffold & Validation | v1.2 | 3/3 | Complete | 2026-04-04 |
| 13. Compile, Format, Init, Templates | v1.2 | 4/4 | Complete | 2026-04-04 |
| 14. Test Command — DAG Simulation | v1.2 | 2/2 | Complete | 2026-04-04 |
| 15. Watch Mode & Semantic Diff | v1.2 | 2/2 | Complete | 2026-04-04 |
| 16. Shell Completion & Release | v1.2 | 2/2 | Complete | 2026-04-04 |
| 17. Package Scaffold & Server Skeleton | v1.3 | 2/2 | Complete | 2026-04-04 |
| 18. Security, Read-Only Tools & Resources | v1.3 | 3/3 | Complete | 2026-04-04 |
| 19. Compile Pipeline & Init Tool | v1.3 | 3/3 | Complete | 2026-04-05 |
| 20. Packaging & Publishing | v1.3 | 0/? | Planned | — |
