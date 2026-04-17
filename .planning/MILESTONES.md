# Milestones: Modular9

## v1.4 Connector Hardening (Shipped: 2026-04-17)

**Phases completed:** 4 phases, 10 plans, 17 tasks

**Key accomplishments:**

- File:
- Hardened `getSessionUserId()` to throw `UnauthenticatedError` in production instead of silently returning the `GUEST_USER_ID` sentinel, updated three insert-site routes to return HTTP 401/403 on unauth, and added a runtime assertion guard plus unit tests (9 cases passing).
- Fixed render_url source mismatch between testConnectorAuth and executeStoryForgeRenderer -- execution path now reads auth.render_url (canonical) with params fallback
- Clean-room MCP build confirmed (shebang + 8/8 tools), orphan model auto-clear intact, composer bar toggle intact -- zero regressions found
- Standalone UAT runbook created for v1.4 close — covers MCP-to-prod round trip, API key settings UI lifecycle, and 9-check dual-auth matrix across three API routes
- Findings:
- Duration:
- Duration:

---

## v1.3 MCP Server (Shipped: 2026-04-14)

**Phases completed:** 4 phases (17, 18, 19, 21), 13 plans, 15 tasks
**Requirements:** 29/33 complete
**Timeline:** 2026-04-04 → 2026-04-14

### Delivered

Two MCP servers shipped in one milestone:

**@logic-md/mcp** (Phases 17-19) — 7 MCP tools (parse, validate, lint, compile_step, compile_workflow, init, list_templates) + 2 resources (schema, spec). Built, tested with 12 integration tests, path traversal hardened. NOT YET PUBLISHED to npm.

**@modular9/mcp** (Phase 21) — 8 HTTP-wrapper tools exposing Modular9 workflow engine to Claude Code. API key auth system (apiKeys table, SHA-256 hashed), dual Bearer+session auth on API routes, `/settings/api-keys` UI, 5 slash commands (`/modular9:*`), natural-language skill. Registered in `.claude/settings.json`.

### Key accomplishments

- @logic-md/mcp ESM workspace package with McpServer factory, env-config module, dual stdio/StreamableHTTP transports — builds to 2.21 KB via tsup with @logic-md/core bundled
- 7 MCP tools registered and tested end-to-end: parse, validate, lint, compile_step, compile_workflow, init, list_templates — plus 2 resources (schema, spec)
- Path traversal hardening: two-step guard (resolve + realpath) defeats `../` and symlink attacks
- 12 passing MCP integration tests via InMemoryTransport, with bundling fixes for CJS dependencies
- @modular9/mcp package: 8 thin HTTP-wrapper tools (list_workflows, get_workflow, run_workflow, get_execution_status, list_templates, load_template, list_packs, list_plugins) reading `MODULAR9_BASE_URL` + `MODULAR9_API_KEY` from env
- API key auth system: `apiKeys` table (migration 0004), SHA-256 hashed storage, `resolveApiKeyUserId` utility, `/api/api-keys` CRUD
- Dual Bearer+session auth on `/api/workflows`, `/api/executions`, `/api/templates`, `/api/plugins` — additive, preserves existing session paths
- Settings UI at `/settings/api-keys` with one-time plaintext display and revoke
- Claude Code plugin: 5 slash commands + natural-language skill + MCP registration

### Known Gaps

**Phase 20 (`@logic-md/mcp` npm publish) was never planned or executed.** Deferred to a later milestone. 4 requirements remain unchecked:

- **PUB-01**: Package published as `@logic-md/mcp` on npm with bin entry for npx execution
- **PUB-02**: README includes Claude Desktop mcpServers config example
- **PUB-03**: README includes Cursor and Windsurf config examples
- **PUB-04**: Templates copied from `packages/cli/templates/` via prepack script

The `@logic-md/mcp` package is functional locally (builds, passes tests) but not discoverable via `npx`.

**Phase 21 human UAT pending (5 items):** live MCP CLI call, apply migration 0004 to prod DB, UI flow at `/settings/api-keys`, dual-auth regression, clean-room build. Tracked in `.planning/phases/21-.../21-HUMAN-UAT.md`.

**M9-* requirement IDs** referenced in Phase 21 plan frontmatter but never formalized in REQUIREMENTS.md — doc hygiene issue.

---

## v1.0 — Core Platform (2026-02-24 to 2026-03-01)

**Goal:** Ship the full MVP — visual canvas, plugin system, execution engine, AI look-ahead, Docker self-host, and launch hardening.

**Phases:** 6 (31 plans executed)

- Phase 1: Foundation (auth, DB, settings, shell)
- Phase 2: Canvas & Plugin System (React Flow, plugin registry, specialist nodes, sidebar)
- Phase 3: Execution Engine, LLM Gateway & Triggers (agent-runner, BullMQ worker, SSE, cron/webhook/chat)
- Phase 4: AI Look-Ahead System (filter edges, cache, timeline)
- Phase 5: Docker Self-Host Packaging & Deployment (Compose, Traefik, setup gate, export/import)
- Phase 6: Launch Hardening & Validation (lint, CSP, audit, stress test, tests, launch checklist)

**Last phase number:** 6

## M2 — AI Orchestration & UI (2026-03-03 to 2026-03-31)

**Goal:** AI agent chat system, plugin marketplace expansion (45 → 120 plugins), Vercel inline executor, Knowledge Base RAG, Composer entry point, trigger rework, connector system, and UI polish.

**Key deliverables:**

- AI-powered workflow builder (Llama 3.3 70B via NVIDIA NIM)
- 120 specialist plugins, 11 packs, 20 connectors, 17 templates
- Vercel-compatible inline executor (bypasses BullMQ on serverless)
- Knowledge Base node with pgvector RAG
- Composer as default entry point
- Canvas-native trigger nodes with settings dialog
- Custom skill modifier injection stack

**Note:** M2 was ad-hoc development (not GSD-managed). No phase numbering.

---
*Last updated: 2026-04-02*

## v1.1 — Logic-MD Reasoning Middleware (2026-04-02 to 2026-04-03)

**Goal:** Integrate @logic-md/core into the agent-runner as a structured reasoning middleware layer, with visual editor support and execution tracing.

**Phases:** 4 (9 plans executed)

- Phase 8: Plugin SDK & Middleware Engine Core (manifest schema, registry loader, LogicMiddleware class, agent-runner integration)
- Phase 9: Contract Validation, Quality Gates & Circuit Breaker (output schema validation, gate runners, retry/escalate/fallback, circuit breaker)
- Phase 10: Visual LOGIC.md Editor (strategy selector, contract editor, quality gate builder, raw YAML tab, import/export)
- Phase 11: Execution Trace (TraceCollector, node:trace SSE events, TraceInspector UI in run inspector)

**Requirements:** 23/23 complete (MW-01..09, SDK-01..04, VE-01..06, TR-01..04)

**Key accomplishments:**

- LogicMiddleware wraps LLM calls with reasoning scaffold injection via three-layer merge cascade (workflow → plugin → node)
- Post-call contract validation with ajv schema checking and node:contract-violation SSE events
- Quality gate runners with expression engine, retry/escalate/fallback actions, and circuit breaker state machine
- Visual LOGIC.md editor in node advanced settings: strategy selector, contract editor, quality gate builder, raw YAML, import/export
- Real-time execution trace via node:trace SSE events with TraceInspector showing step breakdown, branch decisions, gate results, and confidence scores

**Last phase number:** 11

---

## v1.2 — CLI Extension — Developer Experience (2026-04-03 to 2026-04-04)

**Goal:** Build `packages/cli/` as the primary developer interface for LOGIC.md files — init scaffolding, dry-run testing, watch mode, formatting, semantic diff, 10+ templates, and shell completion.

**Phases:** 5 (13 plans executed)

- Phase 12: Package Scaffold and Core Validation Commands (validate, lint, --json, --fix, exit codes)
- Phase 13: Compile, Format, Init, and Templates (compile, fmt, init wizard, 12 archetype templates)
- Phase 14: Test Command — DAG Simulation (dry-run execution plan, token budgets, contract compatibility)
- Phase 15: Watch Mode and Semantic Diff (watch with auto-fix, structural diff with section grouping)
- Phase 16: Shell Completion, Packaging, and Release (bash/zsh/fish completion, npm global install)

**Requirements:** 38/38 complete (PKG-01..06, VAL-01..06, CMP-01..02, FMT-01..03, INIT-01..06, TEST-01..06, DIFF-01..03, WATCH-01..04, COMP-01..02)

**Key accomplishments:**

- ESM-only CLI package (`logic-md`) with 9 commands: validate, lint, compile, fmt, init, test, watch, diff, completion
- 12 built-in agent archetype templates (analyst, researcher, reviewer, planner, classifier, generator, validator, summarizer, orchestrator, debugger, extractor, minimal)
- Dry-run DAG simulation with step ordering, token budget estimates, and contract compatibility checks — no LLM calls ("terraform plan for AI")
- Watch mode with debounced validate+lint, clear-repaint terminal, and --fix auto-formatting
- Semantic structural diff comparing 11 LOGIC.md sections with human-readable labels
- Static bash/zsh/fish shell completion scripts with macOS bash 3.x fallback
- Standalone global install via `npm install -g logic-md` with bundled @logic-md/core

**Stats:** 2,477 LOC TypeScript, 67 files changed, +18,593 lines, 2-day sprint

**Last phase number:** 16

---

## v1.3 — MCP Server (2026-04-04 to —)

**Goal:** Build an MCP server (@logic-md/mcp) exposing logic-md's core capabilities as tools — enabling any MCP-compatible host (Claude Desktop, Cursor, Windsurf) to parse, validate, compile, and lint LOGIC.md files.

**Phases:** 4 (planned)

- Phase 17: Package Scaffold and Server Skeleton (ESM package, tsup, stdio/HTTP transports, env config)
- Phase 18: Security, Read-Only Tools, and Resources (path guard, parse/validate/lint/list_templates, schema/spec resources)
- Phase 19: Compile Pipeline and Init Tool (compile_step, compile_workflow, init with realpath security)
- Phase 20: Packaging and Publishing (npm publish, template copy, README configs)

**Requirements:** 33 defined (PKG-01..08, TOOL-01..11, RES-01..02, CFG-01..02, SEC-01..02, TEST-01..04, PUB-01..04)

**Last phase number:** 20

---
