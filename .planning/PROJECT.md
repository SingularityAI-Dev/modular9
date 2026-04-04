# Modular9

## What This Is

An agentic visual scripting SaaS platform where each node is a full AI specialist — not a simple operation. Users chain domain-specialist agents (Marketing, Sales, Data Analyst, etc.) on a visual canvas, with AI-powered look-ahead intelligence filtering data between nodes. The platform targets technically savvy users ("vibe coders") who find tools like n8n too complex and need powerful AI workflows without writing code or JSON expressions.

## Core Value

Users can build sophisticated multi-agent AI workflows by wiring together specialist nodes on a visual canvas — each node is a complete AI agent with domain skills, commands, and tool connections — without touching code.

## Current Milestone: v1.3 MCP Server

**Goal:** Build an MCP server (`@logic-md/mcp`) that exposes logic-md's core capabilities as tools — enabling any MCP-compatible host to parse, validate, compile, and lint LOGIC.md files.

**Target features:**
- MCP server with stdio (default) and SSE transports
- 7 tools: parse, validate, lint, compile_step, compile_workflow, init, list_templates
- 2 resources: JSON Schema, spec summary
- Environment variable configuration (templates dir, max file size)
- Integration tests via MCP protocol
- Published as @logic-md/mcp on npm

## Current State

**Latest shipped:** v1.2 CLI Extension (2026-04-04)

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

### Active

- MCP server with stdio and SSE transports via @modelcontextprotocol/sdk
- 7 MCP tools wrapping @logic-md/core (parse, validate, lint, compile_step, compile_workflow, init, list_templates)
- 2 MCP resources (JSON Schema, spec summary)
- Environment configuration (LOGIC_MD_TEMPLATES_DIR, LOGIC_MD_MAX_FILE_SIZE)
- File access scoped to working directory (security)
- Integration tests: each tool via MCP protocol
- Published as @logic-md/mcp on npm

### Out of Scope

- Community plugin marketplace — defer until platform has traction
- Plugin Management Plugin (build-your-own) — post-MVP, requires stable plugin spec first
- Mobile app — web-first
- Real-time collaboration (multiple users editing same workflow) — v2
- Billing/subscription system — MVP is pre-revenue or invite-only
- New reasoning strategies beyond @logic-md/core — extend in core, not Modular9
- LLM-based contract validation — must be < 50ms, pure schema comparison only
- Cross-node reasoning context sharing — v2 (AR-02)

## Context

### What's Live
- Full visual canvas with 120+ specialist plugins across 11 packs
- Hybrid execution engine (AI reasoning + deterministic code) with BullMQ worker + Vercel inline executor
- @logic-md/core reasoning middleware: scaffold injection, contract validation, quality gates, circuit breaker
- Visual LOGIC.md editor in node config: strategy selector, contracts, gates, raw YAML, import/export
- Real-time execution trace with TraceInspector in run inspector
- `logic-md` CLI (v1.2): 9 commands, 12 templates, DAG simulation, watch mode, semantic diff, shell completion
- Standalone npm package: `npm install -g logic-md`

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

---
*Last updated: 2026-04-04 after v1.3 MCP Server milestone started*
