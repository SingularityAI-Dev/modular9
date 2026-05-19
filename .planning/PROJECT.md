# Modular9

## What This Is

An agentic visual scripting SaaS platform where each node is a full AI specialist — not a simple operation. Users chain domain-specialist agents (Marketing, Sales, Data Analyst, etc.) on a visual canvas, with AI-powered look-ahead intelligence filtering data between nodes. The platform targets technically savvy users ("vibe coders") who find tools like n8n too complex and need powerful AI workflows without writing code or JSON expressions.

## Core Value

Users can build sophisticated multi-agent AI workflows by wiring together specialist nodes on a visual canvas — each node is a complete AI agent with domain skills, commands, and tool connections — without touching code.

## Current Milestone: v1.5 Knowledge Base

**Goal:** Complete the half-built Knowledge Base feature so users can upload documents, persist them as vector-searchable memory, and use KB nodes on canvas to ground specialist outputs in their own content.

**Target features:**
- Ingest engine alignment — schema migrates `vector(1536)` → `vector(1024)` to match existing NVIDIA NIM `nv-embedqa-e5-v5` embedder; keep existing chunker (2048/200); add extractors for PDF/DOCX/MD/TXT; transactional `ingestDocument()`
- Queue + worker — new `kb-ingest` BullMQ queue, new `kb_documents` table with status tracking, worker ingestion handler, SSE progress channel
- REST API — CRUD on `/api/knowledge-bases`, multipart upload (4MB cap per Vercel Hobby), URL ingest via Firecrawl, status + SSE endpoints, MCP read-only tools + slash command
- Canvas + UI — KB canvas node component, `src/app/settings/knowledge-bases/` pages (bootstrapped from scratch), node config (KB selector, topK, threshold), SSE status badges
- Templates + hardening — "Knowledge Q&A Assistant" + "Research with Memory" templates, rate limits, feature flag `ENABLE_KNOWLEDGE_BASE`, observability, docs

**Key context:**
- Starts at **Phase 25** (continues numbering from v1.4)
- Migrations: `0007_kb_dim_1024.sql` (schema fix + existing-row wipe), `0008_kb_documents.sql` (new table)
- NO OpenAI embedding rewrite — keeps NVIDIA NIM
- Vercel Hobby 4.5MB body cap → 4MB upload limit documented, streaming >4MB deferred to v1.6
- **Phase 20** (`@logic-md/mcp` npm publish) carries over from v1.3 as **parallel track** — NOT blocking v1.5 closure

## Current State

**Latest shipped:** v1.4 Connector Hardening (2026-04-17)
**Latest hotfix:** Phase 28.1 SSE Polling Efficiency + Worker Quota Cleanup (closed 2026-05-19) — tiered SSE backoff (500ms→2s→10s→30s) + KB short-circuit + worker heartbeat removal + SSE `retry: 60000` directive on idle-close. Server-side LRANGE burn fix verified live; full Upstash dashboard delta tracking in HUMAN-UAT (quota-window gated).
**Latest gap closure:** Phase 27 verified PASSED 5/5 (2026-05-13) — Plan 27-11 closed two open gaps: EVIDENCE_1_6 psql zero-orphan cascade proof for SC #1 captured against Neon prod, and `advanced-settings-dialog.tsx` migrated from deleted singular `/api/knowledge-base` to plural `/api/knowledge-bases` endpoint (lines 1237 + 1250).

- Two MCP servers shipped: `@logic-md/mcp` (7 tools, local-only) and `@modular9/mcp` (8 tools, live in Claude Code via `.claude/settings.json`)
- API-key auth system with `apiKeys` table, `/settings/api-keys` UI, dual Bearer+session auth on API routes
- 5 slash commands (`/modular9:*`) and natural-language skill for Claude Code
- **Known gap:** Phase 20 (`@logic-md/mcp` npm publish) deferred to v1.5

**What's live:**
- Full visual canvas with 120+ specialist plugins across 11 packs
- Hybrid execution engine (AI reasoning + deterministic code) with BullMQ worker + Vercel inline executor
- @logic-md/core reasoning middleware: scaffold injection, contract validation, quality gates, circuit breaker
- Visual LOGIC.md editor in node config: strategy selector, contracts, gates, raw YAML, import/export
- Real-time execution trace with TraceInspector in run inspector

## Requirements

### Validated

- ✓ Visual hybrid canvas with drag-and-drop node placement — v1.0 Phase 2
- ✓ Node component: specialist plugins with Plugin, Skill, Model selectors — v1.0 Phase 2
- ✓ AI-powered look-ahead intelligence filtering data between nodes — v1.0 Phase 4
- ✓ Hybrid execution engine: AI reasoning + deterministic code — v1.0 Phase 3
- ✓ Plugin system: markdown + JSON, skills, commands, MCP connectors — v1.0 Phase 2
- ✓ 120 specialist plugins across 11 packs — M2
- ✓ Sidebar plugin library with search, drag-to-canvas — v1.0 Phase 2
- ✓ Global settings: BYOK API keys, default LLM, connected accounts — v1.0 Phase 1
- ✓ Workflow manager: save, load, duplicate — v1.0 Phase 2
- ✓ Execution monitor: live node status, data flow, logs — v1.0 Phase 3
- ✓ All trigger types: manual Run, chat, cron, webhook — v1.0 Phase 3, M2
- ✓ User authentication (email/password, Google, GitHub OAuth) — v1.0 Phase 1
- ✓ Hosted SaaS on Vercel + Docker self-host — v1.0 Phase 5
- ✓ Multi-provider LLM: OpenAI, Anthropic, NVIDIA NIM — v1.0 Phase 3
- ✓ LogicMiddleware with reasoning scaffold injection and three-layer merge cascade — v1.1 Phase 8
- ✓ Plugin SDK: optional LOGIC.md per plugin with backward compatibility — v1.1 Phase 8
- ✓ Post-call contract validation and quality gate runners with retry/escalate/fallback — v1.1 Phase 9
- ✓ Circuit breaker for LLM call protection — v1.1 Phase 9
- ✓ Visual LOGIC.md editor (strategy, contracts, gates, raw YAML, import/export) — v1.1 Phase 10
- ✓ Real-time execution trace with TraceInspector in run inspector — v1.1 Phase 11
- ✓ CLI package with 9 commands (validate, lint, compile, fmt, init, test, watch, diff, completion) — v1.2
- ✓ Interactive init scaffolding with 12 archetype templates — v1.2
- ✓ Dry-run DAG simulation with token budgets and contract checks — v1.2
- ✓ Watch mode with auto-fix and debounced validate+lint — v1.2
- ✓ Format/normalize command with canonical YAML key ordering — v1.2
- ✓ Semantic structural diff across 11 LOGIC.md sections — v1.2
- ✓ Shell tab completion for bash/zsh/fish — v1.2
- ✓ Standalone global install via `npm install -g logic-md` — v1.2
- ✓ @logic-md/mcp server: McpServer factory + stdio/StreamableHTTP transports + 7 tools + 2 resources + 12 integration tests — v1.3 (Phases 17-19)
- ✓ Path traversal hardening (two-step resolve + realpath guard) — v1.3 Phase 18
- ✓ @modular9/mcp server: 8 HTTP-wrapper tools exposing workflow engine to Claude Code — v1.3 Phase 21
- ✓ API key auth system: apiKeys table, SHA-256 hashed storage, /api/api-keys CRUD, /settings/api-keys UI — v1.3 Phase 21
- ✓ Dual Bearer+session auth on /api/workflows, /api/executions, /api/templates, /api/plugins — v1.3 Phase 21
- ✓ Claude Code plugin: 5 slash commands + natural-language skill + settings.json MCP registration — v1.3 Phase 21
- ✓ Migration 0004 applied to prod, api_keys table live — v1.4 Phase 22
- ✓ Orphan execution reaper (daily cron, CRON_SECRET gated) — v1.4 Phase 22
- ✓ Sentinel userId fail-closed in production — v1.4 Phase 22
- ✓ StoryForge connector auth fix + error attribution (failed_node_id) — v1.4 Phase 23
- ✓ MCP clean-room build verified, UI carryover fixes confirmed — v1.4 Phase 23
- ✓ Shared auth helpers (resolveAuthenticatedUserId/resolveSessionUserId) on all API routes — v1.4 Phase 24.1
- ✓ All Phase 21 HUMAN-UAT items closed (MCP round trip, API keys UI, dual-auth regression) — v1.4 Phase 24
- ✓ REST API for knowledge bases — full CRUD `/api/knowledge-bases`, multipart upload (4MB cap), URL ingest via Firecrawl + SSRF guard, document status poll, reindex, SSE progress events, MCP read-only tools (`list_knowledge_bases` + `get_knowledge_base`), `/modular9:knowledge-bases` slash command — v1.5 Phase 27 (verified passed 5/5, gap closure 27-11)

### Active (v1.5 candidates)

- Ingest engine alignment — schema migrate `vector(1536)` → `vector(1024)` with existing-row wipe (`0007_kb_dim_1024.sql`); keep NVIDIA NIM embedder; add PDF/DOCX/MD/TXT extractors; transactional `ingestDocument()`
- Document ingestion queue + worker — new `kb-ingest` BullMQ queue, `kb_documents` table with status tracking (`0008_kb_documents.sql`), SSE progress channel
- Canvas + settings UI — KB canvas node component, `src/app/settings/knowledge-bases/` pages (list + detail + upload + chunk viewer), node config panel (KB selector, topK, threshold)
- Launch hardening — "Knowledge Q&A Assistant" + "Research with Memory" templates, rate limits (20 uploads/hour, 100/day), observability, feature flag `ENABLE_KNOWLEDGE_BASE`, docs
- Parallel track: Phase 20 — publish `@logic-md/mcp` on npm with bin entry + Claude Desktop/Cursor/Windsurf config examples (PUB-01..04) — NOT blocking v1.5 closure

### Out of Scope

- Community plugin marketplace — defer until platform has traction
- Plugin Management Plugin (build-your-own) — post-MVP, requires stable plugin spec first
- Mobile app — web-first
- Real-time collaboration (multiple users editing same workflow) — v2
- Billing/subscription system — MVP is pre-revenue or invite-only
- New reasoning strategies beyond @logic-md/core — extend in core, not Modular9
- LLM-based contract validation — must be < 50ms, pure schema comparison only
- Cross-node reasoning context sharing — v2 (AR-02)
- KB: multi-dim embedding support (OpenAI 1536, Voyage, Cohere) — deferred v1.6 (schema locks to 1024 for v1.5)
- KB: hybrid search (BM25 + vector) — deferred v1.6
- KB: re-ranking (NV-RerankQA, Cohere Rerank) — deferred v1.6
- KB: OCR for scanned PDFs — out of scope for v1.5
- KB: streaming upload > 4MB — deferred v1.6 (Vercel Hobby body cap)
- KB: sharing between users, versioning, citation highlighting — v2
- KB: modifier-stack-on-specialist overlay — revisit in v1.7+ only if users request it

## Context

### What's Live
- Full visual canvas with 120+ specialist plugins across 12 packs (WebDevPack added post-v1.2)
- Hybrid execution engine (AI reasoning + deterministic code) with BullMQ worker + Vercel inline executor
- @logic-md/core reasoning middleware: scaffold injection, contract validation, quality gates, circuit breaker
- Visual LOGIC.md editor in node config: strategy selector, contracts, gates, raw YAML, import/export
- Real-time execution trace with TraceInspector in run inspector
- `logic-md` CLI (v1.2): 9 commands, 12 templates, DAG simulation, watch mode, semantic diff, shell completion
- Standalone npm package: `npm install -g logic-md`
- `@logic-md/mcp` MCP server: 7 tools + 2 resources, local-only (npm publish pending)
- `@modular9/mcp` MCP server: 8 tools live in Claude Code via `.claude/settings.json`; 5 `/modular9:*` slash commands + skill
- API key auth: hashed `api_keys` table, `/settings/api-keys` UI, dual Bearer+session auth across API routes

### Competitive Landscape
- **n8n**: Closest competitor — TypeScript/Vue.js, 400+ integrations, LangChain AI. But nodes are simple operations, not specialists. Requires JSON expressions, complex for target audience. Has security vulnerabilities (sandbox escape CVEs).
- **Kestra**: Java backend, YAML workflows, MCP integration, AI Copilot/Agents. Enterprise-focused, not targeting "vibe coders."
- **Node-RED**: Node.js, visual drag-and-drop, strong in IoT. Limited AI integration.

### Key Differentiators
1. **Nodes are specialists, not operations** — each node contains an entire AI agent with skills, commands, and tool connections (vs n8n's simple function nodes)
2. **AI-powered look-ahead** — LLM filters/summarizes data between nodes, reducing noise and token waste
3. **No code exposure** — plugin structure is markdown + JSON, no TypeScript classes or execute() methods
4. **Domain-specific plugins** — Marketing, Sales, Data Analyst, etc. with pre-wired tool connections (HubSpot, Canva, Snowflake, etc.)

### Existing Assets
- Plugin specifications in `docs/cowork-plugins/` — Marketing, Sales, Data Analyst, Customer Support, Productivity, Finance/Accounting, Legal, Bio Research, Enterprise Search, Product Management, Plugin Management
- Visual scripting competitive research in `docs/visual-scripting-research.pdf`
- Architecture discussion transcription in `docs/Modular_SaaS_Architecture.md`
- Initial development plan in `docs/Development_Plan.md`
- Marketing node UI mockup in `docs/marketing-node.png`

### Plugin Architecture (from cowork-plugins)
Each plugin is file-based:
- `plugin.json` — manifest (name, version, author)
- `.mcp.json` — tool connections
- `commands/` — explicit slash commands user triggers
- `skills/` — domain knowledge AI draws on automatically

A plugin = Skills (auto-activated domain knowledge) + Commands (explicit actions) + Connectors (MCP tool wiring). The plugin makes the AI a specialist for a specific role.

### Node UI Anatomy
- **JSON button** (top-left): edit plugin/skill JSON configuration
- **Settings gear** (top-right): advanced node settings
- **IN port** (left): incoming data from previous node
- **OUT port** (right): outgoing data to next node
- **Look-ahead ports** (hidden): bottom-right outgoing, top-left receiving — AI intelligence layer between nodes
- **Three tabs** (bottom): Plugin selector | Skill selector | Model selector (BYOK from settings)

## Constraints

- **Timeline**: 2-week MVP — aggressive, requires ruthless scope prioritization
- **Execution model**: Hybrid — AI for reasoning/decisions, code for deterministic steps (API calls, data transforms)
- **Deployment**: Must support both hosted SaaS and Docker self-host from launch
- **LLM Provider**: BYOK (Bring Your Own Key) — provider-agnostic, user configures in settings
- **Plugin format**: Markdown + JSON files, no compiled code — must remain accessible to non-developers

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Nodes are full AI specialists, not simple operations | Core differentiator from n8n — chain agents, not functions | ✓ Good — 120+ specialist plugins shipped |
| AI-powered look-ahead (not schema-based) | Smarter filtering justifies latency/cost trade-off for the target audience | ✓ Good — shipped in Phase 4 |
| Hybrid execution (AI + deterministic code) | Pure AI is slow/expensive for simple steps; pure code loses the AI advantage | ✓ Good — agent-runner + inline executor |
| Both SaaS and self-host from day one | Maximizes addressable market; Docker makes self-host feasible | ✓ Good — Vercel + Docker Compose |
| BYOK model selection | Avoids provider lock-in; users bring their own API keys | ✓ Good — OpenAI, Anthropic, NVIDIA NIM |
| 4 MVP plugins → 120+ plugins | Expanded far beyond initial 4 in M2 | ✓ Good — 11 packs, broad coverage |
| Hybrid canvas (linear default + branching) | Clean UX for simple flows, flexibility for power users | ✓ Good — React Flow canvas |
| @logic-md/core as external dependency | Compiler is separate package — reuse, don't modify | ✓ Good — clean separation |
| LogicMiddleware wraps agent-runner, doesn't replace it | Minimal integration surface, backward compatible | ✓ Good — SDK-03 verified |
| Visual editor in existing advanced settings dialog | Reuses existing UI pattern, not a new route | ✓ Good — consistent UX |
| ESM-only CLI from first commit | NodeNext tsconfig, no CJS baggage | ✓ Good — clean module resolution |
| Static .logic.md template files | No code generation, purely declarative | ✓ Good — simple, auditable |
| Static shell completion scripts (not omelette) | Zero deps, avoids abandoned CoffeeScript CJS package | ✓ Good — reliable across shells |
| Bundle @logic-md/core via tsup noExternal | Private workspace package not on npm registry | ✓ Good — standalone global install works |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd-transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd-complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-05-19 after Phase 28.1 closed via gap-closure plan 28.1-05; HUMAN-UAT items (T5 Upstash dashboard delta) deferred to post-quota-reset evidence capture*
