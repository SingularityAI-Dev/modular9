# Roadmap: Vulpin Modular

## Overview

Vulpin Modular ships in six phases, ordered by architectural dependency. The foundation (auth, data layer, encrypted credential storage) comes first because every other feature is gated on user identity and durable storage. The visual canvas and plugin system come second because the plugin interface contract must be stable before the execution engine builds against it. The execution engine, LLM gateway, and triggers come third because they activate the canvas into a working product. The AI look-ahead layer comes fourth because it requires both the plugin system and execution engine beneath it. Docker self-host packaging comes fifth to formalize parity between hosted and self-host targets. Pre-launch hardening and security validation come last as a verification gate before any external user touches the system.

## Phases

**Phase Numbering:**
- Integer phases (1, 2, 3): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with INSERTED)

Decimal phases appear between their surrounding integers in numeric order.

- [x] **Phase 1: Foundation** - Auth, encrypted BYOK credential storage, data layer, and project scaffold (completed 2026-02-26)
- [x] **Phase 2: Canvas, Plugin System, and Workflow Manager** - Visual canvas with specialist nodes, plugin registry, 4 MVP plugins, plugin library sidebar, and workflow save/load (completed 2026-02-27)
- [x] **Phase 3: Execution Engine, LLM Gateway, and Triggers** - Queue-backed DAG execution, multi-provider LLM calls, all four trigger types, and live execution monitor (completed 2026-03-01)
- [x] **Phase 4: AI Look-Ahead System** - LLM-powered inter-node filter with token ceiling, caching, schema normalization, and per-edge cost visibility (completed 2026-03-01)
- [x] **Phase 5: Docker Self-Host Packaging and Deployment** - Production Docker Compose, first-run secret bootstrap, Traefik HTTPS, and SaaS/self-host parity verification (completed 2026-03-01)
- [x] **Phase 6: Launch Hardening and Validation** - Security audit, performance profiling, execution engine correctness tests, and human-readable error mapping (completed 2026-03-01)
- [x] **Phase 7: AI Orchestration** - AI-powered workflow building via chat, NVIDIA NIM precision routing, and visual trigger nodes (completed 2026-03-04)

## Phase Details

### Phase 1: Foundation
**Goal**: Users can create accounts, log in, and securely store BYOK API keys — with the full data layer and dev environment in place
**Depends on**: Nothing (first phase)
**Requirements**: FNDN-01, FNDN-02, FNDN-03, FNDN-04, FNDN-05, FNDN-06, SETT-01, SETT-02, SETT-03
**Success Criteria** (what must be TRUE):
  1. User can register with email and password and land on the platform dashboard
  2. User can log in, close the browser, reopen it, and still be authenticated
  3. User can open global settings, add an OpenAI and Anthropic API key, and have them saved — then reload the page and see them listed (masked) without re-entering them
  4. Running `docker compose up` from the repo root starts Postgres, Redis, and the app with no manual steps
  5. Database migrations run automatically on first start; schema includes users, workflows, encrypted credentials, and execution history tables
**Plans**: 6 plans

Plans:
- [x] 01-01-PLAN.md — Bootstrap Next.js 15, Tailwind v4 dark OKLCH tokens, shadcn/ui
- [x] 01-02-PLAN.md — Drizzle schema, Docker Compose dev environment with auto-migrations
- [x] 01-03-PLAN.md — Auth.js v5 (Credentials + Google + GitHub), email verification, middleware
- [x] 01-04-PLAN.md — AES-256-GCM crypto utilities and BYOK credential server actions
- [x] 01-05-PLAN.md — Branded auth screens (login + register)
- [x] 01-06-PLAN.md — Platform shell (sidebar + top bar) and /settings page with BYOK UI

### Phase 2: Canvas, Plugin System, and Workflow Manager
**Goal**: Users can build a multi-node specialist workflow on the canvas, configure each node, and save/load their work
**Depends on**: Phase 1
**Requirements**: CANV-01, CANV-02, CANV-03, CANV-04, CANV-05, CANV-06, NODE-01, NODE-02, NODE-03, NODE-04, NODE-05, NODE-06, NODE-07, PLUG-01, PLUG-02, PLUG-03, PLUG-04, PLUG-05, MPLG-01, MPLG-02, MPLG-03, MPLG-04, MPLG-05, PLIB-01, PLIB-02, PLIB-03, WFLW-01, WFLW-02, WFLW-03
**Success Criteria** (what must be TRUE):
  1. User can open the plugin library sidebar, search for "Marketing", drag it onto the canvas, and see a configured specialist node with Plugin, Skill, and Model tabs
  2. User can wire two nodes together by dragging from one OUT port to another IN port, and the connection visually renders
  3. User can delete a node or connection from the canvas and the canvas updates immediately
  4. User can save a workflow, reload the page, open it from the workflow list, and see the exact same nodes and connections
  5. A canvas with 30+ nodes can be panned, zoomed, and interacted with without visible lag
**Plans**: 5 plans

Plans:
- [x] 02-01-PLAN.md — Plugin system foundation (types, Zod schema, 4 MVP plugins, registry API)
- [x] 02-02-PLAN.md — Canvas core (React Flow + Zustand store, canvas shell, dot grid, controls)
- [x] 02-03-PLAN.md — Workflow persistence (server actions for save/load/duplicate/delete/rename)
- [x] 02-04-PLAN.md — Specialist node (custom node with inline Plugin/Skill/Model tabs, handles, status)
- [x] 02-05-PLAN.md — Canvas UI assembly (plugin library sidebar, workflow list, toolbar, drag-to-canvas)

### Phase 3: Execution Engine, LLM Gateway, and Triggers
**Goal**: Users can run a saved workflow and watch it execute node-by-node in real time, with results flowing between specialist agents
**Depends on**: Phase 2
**Requirements**: EXEC-01, EXEC-02, EXEC-03, EXEC-04, EXEC-05, EXEC-06, LLMG-01, LLMG-02, LLMG-03, TRIG-01, TRIG-02, TRIG-03, TRIG-04, MNTR-01, MNTR-02, MNTR-03, MNTR-05
**Success Criteria** (what must be TRUE):
  1. User can click Run and watch the execution monitor show each node's status change from pending to running to complete in sequence
  2. User can see the data flowing out of each node in the execution monitor's live view as it happens (SSE-streamed)
  3. User can trigger the same workflow via a chat prompt, a configured cron schedule, and an incoming HMAC-verified webhook — and all three produce a visible execution run
  4. A workflow that loops indefinitely or exceeds the token/time limit stops automatically with an error message — it never runs forever or charges unbounded API tokens
  5. Two workflow runs started simultaneously never share LLM context — each run's logs and outputs are fully isolated
**Plans**: 8 plans

Plans:
- [x] 03-01-PLAN.md — Schema extensions, Phase 3 dependencies, core utilities (DAG sort, limits, error normalizer)
- [x] 03-02-PLAN.md — Unified LLM gateway (Vercel AI SDK, BYOK key resolution, streaming)
- [x] 03-03-PLAN.md — BullMQ execution worker, agent runner, docker-compose worker service
- [x] 03-04-PLAN.md — Execution API routes (enqueue, status, SSE stream, cancel)
- [x] 03-05-PLAN.md — Execution monitor UI (bottom panel, SSE hook, execution cards, Run/Stop buttons)
- [x] 03-06-PLAN.md — Cron, webhook, and chat trigger backends with API routes
- [x] 03-07-PLAN.md — Triggers popover UI, chat input, node glow animations, auto-pan
- [x] 03-08-PLAN.md — Human verification checkpoint for complete Phase 3

### Phase 4: AI Look-Ahead System
**Goal**: Data passing between connected nodes is intelligently filtered and schema-normalized by an LLM, visibly reducing noise before it reaches the next specialist agent
**Depends on**: Phase 3
**Requirements**: LOOK-01, LOOK-02, LOOK-03, LOOK-04, LOOK-05, MNTR-04
**Success Criteria** (what must be TRUE):
  1. When a workflow runs, the execution monitor shows look-ahead filter activity on each edge — user can see the raw upstream output and the filtered result side by side
  2. A payload larger than 8K tokens entering a look-ahead call is hard-truncated before the LLM call — no look-ahead call ever receives more than the ceiling
  3. Running the same workflow twice with identical inputs produces a cached look-ahead result on the second run — no duplicate LLM call is made
  4. The execution monitor shows per-edge token cost for look-ahead calls so users can see what each filter is spending
  5. Upstream node output is mapped to the downstream node's declared input schema — the downstream agent receives structured input matching what its plugin expects
**Plans**: 4 plans

Plans:
- [x] 04-01-PLAN.md — Look-ahead filter engine (runLookAheadFilter, Redis cache, nodeOutputs Map, worker integration)
- [x] 04-02-PLAN.md — Monitor UI extension (edge:filter:complete event handling, EdgeFilterCard, timeline)
- [x] 04-03-PLAN.md — Custom React Flow edge (LookAheadEdge, EdgeLabelRenderer, filter popover)
- [x] 04-04-PLAN.md — Human verification checkpoint for complete Phase 4

### Phase 5: Docker Self-Host Packaging and Deployment
**Goal**: Anyone can deploy Vulpin Modular on their own infrastructure with a single command, and the self-host deployment is functionally identical to the hosted SaaS version
**Depends on**: Phase 4
**Requirements**: DEPL-01, DEPL-02, DEPL-03, DEPL-04
**Success Criteria** (what must be TRUE):
  1. Running `docker compose -f docker-compose.self-host.yml up` on a fresh machine with no prior setup brings up a fully functional platform accessible at a configured domain with HTTPS
  2. A self-host deployment started with default secrets in the env file refuses to launch and prints a clear error explaining what secrets must be changed
  3. A workflow created on the hosted SaaS version can be exported and imported into a self-host deployment and executes identically
  4. The hosted SaaS deployment and the self-host Docker deployment use the same application image and differ only in env configuration
**Plans**: 4 plans

Plans:
- [x] 05-01-PLAN.md -- Production Dockerfile (standalone), self-host Docker Compose (Traefik HTTPS), bootstrap script, env template
- [x] 05-02-PLAN.md -- Startup guard (default-secret detection), health endpoint, worker heartbeat, version check and banner
- [x] 05-03-PLAN.md -- First-run setup page with middleware gate, workflow export/import for cross-deployment portability
- [x] 05-04-PLAN.md -- Human verification checkpoint for complete Phase 5

### Phase 6: Launch Hardening and Validation
**Goal**: The platform passes a systematic security, performance, and correctness checklist — every known pre-launch risk is verified before external users access the system
**Depends on**: Phase 5
**Requirements**: (Validation of all prior requirements — no new features added)
**Success Criteria** (what must be TRUE):
  1. A plugin file containing a template literal injection attempt (`${process.env.SECRET}`) loads without executing — it is treated as literal text in the system prompt and the secret is never leaked
  2. A canvas stress test with 30 nodes and 50 edges renders at 60fps with no React re-render cascades visible in the React DevTools Profiler
  3. A workflow run that hits the max-iteration limit terminates cleanly and displays a human-readable error message — not a raw stack trace
  4. A webhook sent without a valid HMAC signature is rejected with a 403 response — it never triggers a workflow execution
  5. An API key stored via the settings panel never appears in any browser network request, application log, or database column in plaintext after the initial save request
**Plans**: 4 plans

Plans:
- [x] 06-01-PLAN.md -- Security fixes (webhook 403, HTTP headers, path traversal) and Phase 6 dev tooling setup
- [x] 06-02-PLAN.md -- Performance profiling infrastructure (canvas stress test page, k6 API latency scripts)
- [x] 06-03-PLAN.md -- Automated security and correctness test suite (SC-01 through SC-05)
- [x] 06-04-PLAN.md -- Combined audit report, launch checklist, and human verification checkpoint

## Post-Milestone 1: Fixes & Enhancements (2026-03-02)

Completed between Milestone 1 and Milestone 2 planning:

- **Specialist node UI overhaul**: Content editor dialog (`<>` button), advanced settings dialog (gear icon) with look-ahead config + LLM parameters + placeholder sections for custom/community skills
- **Node visual refinements**: Smaller card width (w-52), look-ahead indicator dots (top-right outgoing, bottom-left incoming) with dim/active states
- **Canvas UX**: Wider chat trigger input, centered empty-canvas prompt text
- **Plugin library expansion**: 4 → 14 plugins, 18 → 70 skills (10 new plugins from Anthropic knowledge-work-plugins reference)
- **New UI primitives**: Textarea, Slider components

## Milestone 2 Progress (Post-M1)

Work completed outside the formal phase system:

| Feature | Status | Date |
|---------|--------|------|
| AI Agent Chat System & Canvas Stability | Complete | 2026-03-04 |
| Plugin Audit & Cleanup | Complete | 2026-03-11 |
| Anthropic Plugin Format Alignment | Complete | 2026-03-11 |
| Plugin Marketplace Expansion (45 plugins) | Complete | 2026-03-11 |
| Vercel Production Deployment | Complete | 2026-03-11 |
| Plugin Packs Model (5 packs) | Complete | 2026-03-12 |
| Composer View — AI Agent Entry Point | Complete | 2026-03-12 |
| Vercel Execution Engine (inline executor) | Complete | 2026-03-12 |
| Knowledge Base Node — pgvector RAG | Complete | 2026-03-12 |
| Connectors Tab (8 → 19 connectors) | Complete | 2026-03-12 |
| Trigger Input & File Attachment | Complete | 2026-03-12 |
| First-Time Onboarding Modal | Complete | 2026-03-13 |
| Output Tab Accordion | Complete | 2026-03-13 |
| README & Project Assets | Complete | 2026-03-13 |
| Phase 2 Packs, Connectors & Templates (9 packs, 80 plugins) | Complete | 2026-03-13 |
| Specialist System Prompts (80/80 plugins) | Complete | 2026-03-13 |
| Edge Interactions Fix | Complete | 2026-03-13 |
| Trigger Node Rework (canvas-native type selector) | Complete | 2026-03-27 |
| Handle & Connection UX (larger grab area) | Complete | 2026-03-27 |
| Plugin Sidebar UX (packs collapsed by default) | Complete | 2026-03-27 |
| Plugin Expansion Phase 3 (21 plugins, SecurityPack + DataPack) | Complete | 2026-03-28 |
| Supabase Connector (select/insert/rpc/edge functions) | Complete | 2026-03-28 |
| 6 New Templates (security, data, ML, API, cloud, SEO) | Complete | 2026-03-28 |
| Composer Preset Prompts (showcase new packs) | Complete | 2026-03-28 |
| Plugin Category Enum Fix (security + data categories) | Complete | 2026-03-28 |
| Execution Data Flow Fix (SSE input field + empty prompt) | Complete | 2026-03-28 |
| Trigger Node Settings Dialog (cron/webhook/chat config) | Complete | 2026-03-29 |
| Trigger Handle Color Matching (purple/blue/green) | Complete | 2026-03-29 |
| Canvas Cursor, Selection Glow & Multi-Select UX | Complete | 2026-03-30 |
| Default Trigger Node on New Canvas | Complete | 2026-03-30 |
| Narrower Sidebars + Closer Default Zoom | Complete | 2026-03-30 |
| Execution Prompt Fix (systemPrompt + input framing) | Complete | 2026-03-31 |

### Known Gaps (Remaining)

- Gemini and OpenRouter LLM gateway support (user has keys saved but gateway doesn't route them)
- Filter card shows node IDs instead of human-readable names
- Custom/community plugin system (placeholders in advanced settings, not yet functional)
- Plugin skill system prompts are templates — not yet wired to actual MCP server tools
- OAuth flow implementation for social connectors
- ~~Vercel deployment has no execution capability~~ ✅ Resolved — inline executor

## Milestone 1 Progress

**Execution Order:**
Phases execute in numeric order: 1 → 2 → 3 → 4 → 5 → 6

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Foundation | 6/6 | Complete    | 2026-02-26 |
| 2. Canvas, Plugin System, and Workflow Manager | 5/5 | Complete    | 2026-02-27 |
| 3. Execution Engine, LLM Gateway, and Triggers | 8/8 | Complete   | 2026-03-01 |
| 4. AI Look-Ahead System | 4/4 | Complete   | 2026-03-01 |
| 5. Docker Self-Host Packaging and Deployment | 4/4 | Complete   | 2026-03-01 |
| 6. Launch Hardening and Validation | 4/4 | Complete   | 2026-03-01 |

---
*Roadmap created: 2026-02-24*
*Last updated: 2026-03-31 — Milestone 1 complete (6/6 phases). Milestone 2 in progress (32 features shipped, 120 plugins, 11 packs, 20 connectors, 17 templates). Known gaps tracked above.*
