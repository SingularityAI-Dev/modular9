# Roadmap: Modular9

## Overview

Modular9 ships in six phases, ordered by architectural dependency. The foundation (auth, data layer, encrypted credential storage) comes first because every other feature is gated on user identity and durable storage. The visual canvas and plugin system come second because the plugin interface contract must be stable before the execution engine builds against it. The execution engine, LLM gateway, and triggers come third because they activate the canvas into a working product. The AI look-ahead layer comes fourth because it requires both the plugin system and execution engine beneath it. Docker self-host packaging comes fifth to formalize parity between hosted and self-host targets. Pre-launch hardening and security validation come last as a verification gate before any external user touches the system.

## Milestones

- ✅ **v1.0 Core Platform** — Phases 1-6 (shipped 2026-03-01)
- ✅ **M2 AI Orchestration & UI** — Phase 7 + ad-hoc (shipped 2026-03-31)
- ✅ **v1.1 Logic-MD Reasoning Middleware** — Phases 8-11 (shipped 2026-04-03)
- ✅ **v1.2 CLI Extension — Developer Experience** — Phases 12-16 (shipped 2026-04-04)

## Phases

**Phase Numbering:**
- Integer phases (1, 2, 3): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with INSERTED)

Decimal phases appear between their surrounding integers in numeric order.

<details>
<summary>✅ v1.0 Core Platform (Phases 1-6) — SHIPPED 2026-03-01</summary>

- [x] **Phase 1: Foundation** — Auth, encrypted BYOK credential storage, data layer, and project scaffold (completed 2026-02-26)
- [x] **Phase 2: Canvas, Plugin System, and Workflow Manager** — Visual canvas with specialist nodes, plugin registry, 4 MVP plugins, plugin library sidebar, and workflow save/load (completed 2026-02-27)
- [x] **Phase 3: Execution Engine, LLM Gateway, and Triggers** — Queue-backed DAG execution, multi-provider LLM calls, all four trigger types, and live execution monitor (completed 2026-03-01)
- [x] **Phase 4: AI Look-Ahead System** — LLM-powered inter-node filter with token ceiling, caching, schema normalization, and per-edge cost visibility (completed 2026-03-01)
- [x] **Phase 5: Docker Self-Host Packaging and Deployment** — Production Docker Compose, first-run secret bootstrap, Traefik HTTPS, and SaaS/self-host parity verification (completed 2026-03-01)
- [x] **Phase 6: Launch Hardening and Validation** — Security audit, performance profiling, execution engine correctness tests, and human-readable error mapping (completed 2026-03-01)

</details>

<details>
<summary>✅ M2 AI Orchestration & UI (Phase 7) — SHIPPED 2026-03-31</summary>

- [x] **Phase 7: AI Orchestration** — AI-powered workflow building via chat, NVIDIA NIM precision routing, and visual trigger nodes (completed 2026-03-04)

**Post-M1 enhancements (ad-hoc):** Specialist node UI overhaul, 120+ plugins across 11 packs, Vercel inline executor, Knowledge Base RAG, Composer entry point, trigger rework, 20 connectors, 17 templates, canvas UX polish.

</details>

<details>
<summary>✅ v1.1 Logic-MD Reasoning Middleware (Phases 8-11) — SHIPPED 2026-04-03</summary>

- [x] **Phase 8: Plugin SDK and Middleware Engine Core** — Plugin manifest schema extension for LOGIC.md, LogicMiddleware class with three-layer merge cascade, agent-runner integration (completed 2026-04-02)
- [x] **Phase 9: Contract Validation, Quality Gates, and Circuit Breaker** — Post-call output validation, expression-based quality gate evaluation, retry/escalate/fallback loop with circuit breaker (completed 2026-04-02)
- [x] **Phase 10: Visual LOGIC.md Editor** — Logic tab in node config panel with strategy selector, contract editor, quality gate builder, raw YAML view, and file import/export (completed 2026-04-03)
- [x] **Phase 11: Execution Trace** — Per-run reasoning trace emitted as SSE events and surfaced in the run inspector with step-by-step breakdown (completed 2026-04-03)

</details>

### Known Gaps (Remaining)

- Gemini and OpenRouter LLM gateway support (user has keys saved but gateway doesn't route them)
- Filter card shows node IDs instead of human-readable names
- Custom/community plugin system (placeholders in advanced settings, not yet functional)
- Plugin skill system prompts are templates — not yet wired to actual MCP server tools
- OAuth flow implementation for social connectors

<details>
<summary>✅ v1.2 CLI Extension — Developer Experience (Phases 12-16) — SHIPPED 2026-04-04</summary>

- [x] **Phase 12: Package Scaffold and Core Validation Commands** — ESM-only CLI package with `logic-md validate` and `logic-md lint` (completed 2026-04-03)
- [x] **Phase 13: Compile, Format, Init, and Templates** — `logic-md compile`, `logic-md fmt`, `logic-md init` wizard with 12 archetype templates (completed 2026-04-03)
- [x] **Phase 14: Test Command (DAG Simulation)** — `logic-md test` dry-run DAG execution simulation (completed 2026-04-04)
- [x] **Phase 15: Watch Mode and Semantic Diff** — `logic-md watch` validate-on-save and `logic-md diff` structural comparison (completed 2026-04-04)
- [x] **Phase 16: Shell Completion, Packaging, and Release** — `logic-md completion` for bash/zsh/fish, npm global install verified (completed 2026-04-04)

</details>

### v1.3 MCP Server (Phases 17-20)

### Phase 17: Package Scaffold and Server Skeleton
ESM-only packages/mcp/, tsup bundling, McpServer factory, stdio + StreamableHTTP transports, env config
**Goal:** Runnable MCP server scaffold that responds to initialize, tools/list, and resources/list
**Requirements:** PKG-01..08, CFG-01..02, TEST-04
**Status:** Complete (2026-04-04)

### Phase 18: Security, Read-Only Tools, and Resources
Path traversal guard, parse/validate/lint/list_templates tools, schema/spec resources
**Goal:** Ship 4 read-only tools and 2 resources with path security hardened
**Requirements:** SEC-01, SEC-02, TOOL-01, TOOL-02, TOOL-03, TOOL-07, TOOL-09, TOOL-10, RES-01, RES-02, TEST-01, TEST-02

### Phase 19: Compile Pipeline and Init Tool
compile_step, compile_workflow, init tool with realpath security
**Goal:** Complete the tool suite with compile pipeline and scaffolding
**Requirements:** TOOL-04, TOOL-05, TOOL-06, TOOL-08, TOOL-11, TEST-03
**Plans:** 3/3 plans complete

Plans:
- [ ] 19-01-PLAN.md -- compile_step and compile_workflow tools with parse->validate->compile pipeline
- [ ] 19-02-PLAN.md -- init tool with template loading and frontmatter patching
- [ ] 19-03-PLAN.md -- Wire all tools into index, integration tests, TEST-03 path traversal tests

### Phase 20: Packaging and Publishing
npm publish, template copy, README with Claude Desktop/Cursor/Windsurf configs
**Goal:** Published @logic-md/mcp package installable via npx
**Requirements:** PUB-01, PUB-02, PUB-03, PUB-04

## Progress

**Execution Order:**
Phases execute in numeric order: 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10 → 11 → 12 → 13 → 14 → 15 → 16 → 17 → 18 → 19 → 20 → 21

| Phase | Milestone | Plans Complete | Status | Completed |
|-------|-----------|----------------|--------|-----------|
| 1. Foundation | v1.0 | 6/6 | Complete | 2026-02-26 |
| 2. Canvas, Plugin System, and Workflow Manager | v1.0 | 5/5 | Complete | 2026-02-27 |
| 3. Execution Engine, LLM Gateway, and Triggers | v1.0 | 8/8 | Complete | 2026-03-01 |
| 4. AI Look-Ahead System | v1.0 | 4/4 | Complete | 2026-03-01 |
| 5. Docker Self-Host Packaging and Deployment | v1.0 | 4/4 | Complete | 2026-03-01 |
| 6. Launch Hardening and Validation | v1.0 | 4/4 | Complete | 2026-03-01 |
| 7. AI Orchestration | M2 | 1/1 | Complete | 2026-03-04 |
| 8. Plugin SDK and Middleware Engine Core | v1.1 | 2/2 | Complete | 2026-04-02 |
| 9. Contract Validation, Quality Gates, and Circuit Breaker | v1.1 | 2/2 | Complete | 2026-04-02 |
| 10. Visual LOGIC.md Editor | v1.1 | 3/3 | Complete | 2026-04-03 |
| 11. Execution Trace | v1.1 | 2/2 | Complete | 2026-04-03 |
| 12. Package Scaffold and Core Validation Commands | v1.2 | 3/3 | Complete | 2026-04-03 |
| 13. Compile, Format, Init, and Templates | v1.2 | 4/4 | Complete | 2026-04-03 |
| 14. Test Command (DAG Simulation) | v1.2 | 2/2 | Complete | 2026-04-04 |
| 15. Watch Mode and Semantic Diff | v1.2 | 2/2 | Complete | 2026-04-04 |
| 16. Shell Completion, Packaging, and Release | v1.2 | 2/2 | Complete | 2026-04-04 |
| 17. Package Scaffold and Server Skeleton | v1.3 | 2/2 | Complete | 2026-04-04 |
| 18. Security, Read-Only Tools, and Resources | 3/3 | Complete    | 2026-04-04 | — |
| 19. Compile Pipeline and Init Tool | 3/3 | Complete    | 2026-04-05 | — |
| 20. Packaging and Publishing | v1.3 | 0/? | Planned | — |
| 21. Build Modular9 MCP server + Claude Code plugin | — | 5/5 | Complete    | 2026-04-14 |

### Phase 21: Build Modular9 MCP server + Claude Code plugin
Modular9 MCP server package, API key auth system, missing API routes, 8 MCP tools, Claude Code slash commands + skill
**Goal:** Expose Modular9's workflow engine to Claude Code via a thin MCP server that proxies API routes with Bearer token auth, plus 5 slash commands and a natural language skill
**Requirements:** M9-AUTH-01..05, M9-API-01..04, M9-PKG-01..02, M9-TOOL-01..08, M9-CC-01..03
**Depends on:** Phase 20
**Plans:** 5/5 plans complete

Plans:
- [x] 21-01-PLAN.md — API key system: Drizzle schema, migration, auth utility, CRUD route
- [x] 21-02-PLAN.md — MCP package scaffold: package.json, tsup, server, transports
- [x] 21-03-PLAN.md — API routes + dual auth: workflows, templates, existing route modifications, Settings UI
- [x] 21-04-PLAN.md — MCP tools: 8 fetch-wrapper tools registered in server
- [x] 21-05-PLAN.md — Claude Code plugin: 5 slash commands, SKILL.md, settings.json registration

---
*Roadmap created: 2026-02-24*
*Last updated: 2026-04-10 — Phase 21 planned (5 plans, 3 waves)*
