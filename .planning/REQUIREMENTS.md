# Requirements: Vulpin Modular

**Defined:** 2026-02-24
**Core Value:** Users can build sophisticated multi-agent AI workflows by wiring together specialist nodes on a visual canvas — each node is a complete AI agent with domain skills, commands, and tool connections — without touching code.

## v1 Requirements

Requirements for initial release. Each maps to roadmap phases.

### Foundation

- [x] **FNDN-01**: User can create an account with email and password
- [x] **FNDN-02**: User session persists across browser refresh
- [x] **FNDN-03**: User can securely store BYOK API keys (AES-256-GCM encrypted at rest)
- [x] **FNDN-04**: User can configure API keys for OpenAI and Anthropic providers
- [x] **FNDN-05**: Platform runs via Docker Compose in development (Postgres + Redis + App)
- [x] **FNDN-06**: Database schema supports users, workflows, encrypted credentials, and execution history

### Canvas & Node

- [x] **CANV-01**: User can drag and drop specialist nodes onto a visual canvas
- [x] **CANV-02**: Canvas defaults to linear left-to-right layout with support for branching paths
- [x] **CANV-03**: User can wire nodes together by connecting output port to input port
- [x] **CANV-04**: User can delete nodes and connections from the canvas
- [x] **CANV-05**: Canvas remains performant with 30+ nodes (React.memo, selective state)
- [x] **CANV-06**: User can zoom, pan, and navigate the canvas fluidly

### Node Component

- [x] **NODE-01**: Each node displays a Plugin selector tab to choose the domain specialist
- [x] **NODE-02**: Each node displays a Skill selector tab showing available skills for the chosen plugin
- [x] **NODE-03**: Each node displays a Model selector tab to choose which LLM to use (from BYOK settings)
- [x] **NODE-04**: Each node has a JSON button for advanced plugin/skill configuration editing
- [x] **NODE-05**: Each node has a settings gear for advanced configuration
- [x] **NODE-06**: Each node visually shows IN/OUT ports for data flow
- [x] **NODE-07**: Each node displays its execution status in real-time (pending, running, complete, error)

### Plugin System

- [x] **PLUG-01**: Plugins are defined as markdown + JSON files (skills, commands, MCP connectors)
- [x] **PLUG-02**: Plugin manifests (plugin.json) are Zod-validated at load time with unknown key rejection
- [x] **PLUG-03**: Plugin registry loads plugins from filesystem and serves metadata via API
- [x] **PLUG-04**: Plugin skills are loaded as system prompt context for the AI agent (not executed as code)
- [x] **PLUG-05**: Plugin MCP connectors declared in .mcp.json spawn per-execution MCP clients with user credentials

### MVP Plugins

- [x] **MPLG-01**: Marketing plugin ships with content drafting, campaign planning, brand review, and SEO audit skills
- [x] **MPLG-02**: Sales plugin ships with prospecting, call prep, deal management, and follow-up skills
- [x] **MPLG-03**: Data Analyst plugin ships with query writing, data profiling, visualization, and validation skills
- [x] **MPLG-04**: Productivity plugin ships with task management, workplace memory, and morning sync skills
- [x] **MPLG-05**: Each MVP plugin includes pre-wired MCP connector declarations for its domain tools

### Plugin Library

- [x] **PLIB-01**: User can browse available plugins in a sidebar library panel
- [x] **PLIB-02**: User can search plugins by name or domain
- [x] **PLIB-03**: User can drag a plugin from the sidebar onto the canvas to create a new node

### Execution Engine

- [x] **EXEC-01**: Workflows execute as sequential node traversal with data passing between nodes
- [x] **EXEC-02**: Execution is queue-backed (BullMQ + Redis) — never in-memory state only
- [x] **EXEC-03**: Agent Runner loads plugin context (skills as system prompt, MCP tools) and calls user-selected LLM
- [x] **EXEC-04**: Deterministic execution limits enforced: max iterations, max tokens per run, max wall-clock time
- [x] **EXEC-05**: Each workflow run gets isolated LLM context with unique run ID (no cross-run bleed)
- [x] **EXEC-06**: All routing and state transitions are deterministic code — LLMs make bounded decisions only

### LLM Gateway

- [x] **LLMG-01**: Single unified adapter layer supports OpenAI and Anthropic via Vercel AI SDK
- [x] **LLMG-02**: BYOK keys resolved server-side per user per provider — never sent to browser after save
- [x] **LLMG-03**: Per-provider token counting tracked per execution

### AI Look-Ahead

- [x] **LOOK-01**: LLM-powered filter between connected nodes summarizes/filters upstream output for downstream needs
- [x] **LOOK-02**: Hard token ceiling (default 8K) on payload entering any look-ahead call
- [x] **LOOK-03**: Look-ahead results cached by content hash + user namespace in Redis
- [x] **LOOK-04**: Per-edge token cost surfaced in execution monitor
- [x] **LOOK-05**: Look-ahead performs schema normalization — maps upstream output to downstream input schema

### Triggers

- [x] **TRIG-01**: User can manually run a workflow by clicking a Run button
- [x] **TRIG-02**: User can trigger a workflow via chat interface (conversational prompt routes to first node)
- [x] **TRIG-03**: User can schedule a workflow to run on a cron/timer
- [x] **TRIG-04**: External events can trigger a workflow via webhook (HMAC-verified)

### Workflow Manager

- [x] **WFLW-01**: User can save a workflow (nodes, edges, configurations) to their account
- [x] **WFLW-02**: User can load a previously saved workflow
- [x] **WFLW-03**: User can duplicate an existing workflow

### Execution Monitor

- [x] **MNTR-01**: User can see which node is currently active during execution
- [x] **MNTR-02**: User can see what data is flowing between nodes in real-time (via SSE)
- [x] **MNTR-03**: User can view run logs with per-node status and errors
- [x] **MNTR-04**: User can see look-ahead filter activity and decisions
- [x] **MNTR-05**: Errors display as human-readable messages (not raw API stack traces)

### Settings & Config

- [x] **SETT-01**: User can access a global settings panel from the platform shell
- [x] **SETT-02**: User can add, edit, and remove BYOK API keys per provider
- [x] **SETT-03**: User can set a default LLM model for new nodes

### Deployment

- [x] **DEPL-01**: Platform deploys as hosted SaaS
- [x] **DEPL-02**: Platform deploys via Docker Compose for self-hosting (single `docker compose up`)
- [x] **DEPL-03**: Self-host generates random secrets on first run — refuses to start with defaults
- [x] **DEPL-04**: Environment parity maintained between SaaS and self-host deployments

## v2 Requirements

Deferred to future release. Tracked but not in current roadmap.

### Enhanced Workflow

- **EWFL-01**: User can view workflow version history and rollback to previous versions
- **EWFL-02**: User can start from a template gallery (4 domain starter workflows)
- **EWFL-03**: User can create branching/parallel execution paths
- **EWFL-04**: User can add human-in-the-loop approval step nodes
- **EWFL-05**: Failed nodes can auto-retry with configurable retry logic

### Extended LLM Support

- **ELLM-01**: Additional LLM providers: Google, OpenRouter, HuggingFace, NVIDIA API
- **ELLM-02**: Per-node model selection across all supported providers

### Advanced Features

- **ADVF-01**: JSON editor per node for power-user plugin configuration
- **ADVF-02**: Plugin format documentation published for community authoring
- **ADVF-03**: Workflow sharing via link

## Out of Scope

Explicitly excluded. Documented to prevent scope creep.

| Feature | Reason |
|---------|--------|
| Community plugin marketplace | Plugin spec must stabilize before review infrastructure; defer until traction |
| Plugin builder GUI | Dependent on stable plugin spec; build after spec solidifies |
| Real-time multi-user collaboration | CRDT/OT complexity doubles frontend effort; most users work solo in v1 |
| Billing and subscription system | Pre-traction billing is wasted complexity; ship invite-only |
| Mobile app | Canvas-based scripting is fundamentally a desktop task; touch targets unsolved |
| AI-generated complete workflows | Quality too low for trust; produces workflows that fail silently |
| Enterprise SSO / SAML | Target is individual "vibe coders" not enterprise IT departments |
| Built-in vector database / RAG | Let users connect external vector stores via MCP; don't own the DB layer |
| Unlimited graph topology (loops) | Target audience finds complexity painful; linear + branching is enough for v1 |

## Traceability

Which phases cover which requirements. Updated during roadmap creation.

| Requirement | Phase | Status |
|-------------|-------|--------|
| FNDN-01 | Phase 1 | Complete |
| FNDN-02 | Phase 1 | Complete |
| FNDN-03 | Phase 1 | Complete |
| FNDN-04 | Phase 1 | Complete |
| FNDN-05 | Phase 1 | Complete (01-02) |
| FNDN-06 | Phase 1 | Complete (01-02) |
| CANV-01 | Phase 2 | Complete |
| CANV-02 | Phase 2 | Complete |
| CANV-03 | Phase 2 | Complete |
| CANV-04 | Phase 2 | Complete |
| CANV-05 | Phase 2 | Complete |
| CANV-06 | Phase 2 | Complete |
| NODE-01 | Phase 2 | Complete |
| NODE-02 | Phase 2 | Complete |
| NODE-03 | Phase 2 | Complete |
| NODE-04 | Phase 2 | Complete |
| NODE-05 | Phase 2 | Complete |
| NODE-06 | Phase 2 | Complete |
| NODE-07 | Phase 2 | Complete |
| PLUG-01 | Phase 2 | Complete |
| PLUG-02 | Phase 2 | Complete |
| PLUG-03 | Phase 2 | Complete |
| PLUG-04 | Phase 2 | Complete |
| PLUG-05 | Phase 2 | Complete |
| MPLG-01 | Phase 2 | Complete |
| MPLG-02 | Phase 2 | Complete |
| MPLG-03 | Phase 2 | Complete |
| MPLG-04 | Phase 2 | Complete |
| MPLG-05 | Phase 2 | Complete |
| PLIB-01 | Phase 2 | Complete |
| PLIB-02 | Phase 2 | Complete |
| PLIB-03 | Phase 2 | Complete |
| EXEC-01 | Phase 3 | Complete |
| EXEC-02 | Phase 3 | Complete |
| EXEC-03 | Phase 3 | Complete |
| EXEC-04 | Phase 3 | Complete |
| EXEC-05 | Phase 3 | Complete |
| EXEC-06 | Phase 3 | Complete |
| LLMG-01 | Phase 3 | Complete |
| LLMG-02 | Phase 3 | Complete |
| LLMG-03 | Phase 3 | Complete |
| TRIG-01 | Phase 3 | Complete |
| TRIG-02 | Phase 3 | Complete |
| TRIG-03 | Phase 3 | Complete |
| TRIG-04 | Phase 3 | Complete |
| WFLW-01 | Phase 2 | Complete |
| WFLW-02 | Phase 2 | Complete |
| WFLW-03 | Phase 2 | Complete |
| MNTR-01 | Phase 3 | Complete |
| MNTR-02 | Phase 3 | Complete |
| MNTR-03 | Phase 3 | Complete |
| MNTR-04 | Phase 4 | Complete |
| MNTR-05 | Phase 3 | Complete |
| SETT-01 | Phase 1 | Complete (01-06) |
| SETT-02 | Phase 1 | Complete |
| SETT-03 | Phase 1 | Complete |
| LOOK-01 | Phase 4 | Complete |
| LOOK-02 | Phase 4 | Complete |
| LOOK-03 | Phase 4 | Complete |
| LOOK-04 | Phase 4 | Complete |
| LOOK-05 | Phase 4 | Complete |
| DEPL-01 | Phase 5 | Complete |
| DEPL-02 | Phase 5 | Complete |
| DEPL-03 | Phase 5 | Complete |
| DEPL-04 | Phase 5 | Complete |

**Coverage:**
- v1 requirements: 58 total
- Mapped to phases: 58 (Phases 1-5)
- Unmapped: 0
- Phase 6 (Launch Hardening): Validation gate — verifies all prior requirements, adds no new ones

---
*Requirements defined: 2026-02-24*
*Last updated: 2026-02-26 after 01-06 completion (SETT-01, FNDN-04 complete — Phase 1 fully complete)*
