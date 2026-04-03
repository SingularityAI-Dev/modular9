# Roadmap: Modular9

## Overview

Modular9 ships in six phases, ordered by architectural dependency. The foundation (auth, data layer, encrypted credential storage) comes first because every other feature is gated on user identity and durable storage. The visual canvas and plugin system come second because the plugin interface contract must be stable before the execution engine builds against it. The execution engine, LLM gateway, and triggers come third because they activate the canvas into a working product. The AI look-ahead layer comes fourth because it requires both the plugin system and execution engine beneath it. Docker self-host packaging comes fifth to formalize parity between hosted and self-host targets. Pre-launch hardening and security validation come last as a verification gate before any external user touches the system.

## Milestones

- ✅ **v1.0 Core Platform** - Phases 1-6 (shipped 2026-03-01)
- ✅ **M2 AI Orchestration & UI** - Phase 7 + ad-hoc (shipped 2026-03-31)
- 🚧 **v1.1 Logic-MD Reasoning Middleware** - Phases 8-11 (in progress)

## Phases

**Phase Numbering:**
- Integer phases (1, 2, 3): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with INSERTED)

Decimal phases appear between their surrounding integers in numeric order.

<details>
<summary>✅ v1.0 Core Platform (Phases 1-6) — SHIPPED 2026-03-01</summary>

- [x] **Phase 1: Foundation** - Auth, encrypted BYOK credential storage, data layer, and project scaffold (completed 2026-02-26)
- [x] **Phase 2: Canvas, Plugin System, and Workflow Manager** - Visual canvas with specialist nodes, plugin registry, 4 MVP plugins, plugin library sidebar, and workflow save/load (completed 2026-02-27)
- [x] **Phase 3: Execution Engine, LLM Gateway, and Triggers** - Queue-backed DAG execution, multi-provider LLM calls, all four trigger types, and live execution monitor (completed 2026-03-01)
- [x] **Phase 4: AI Look-Ahead System** - LLM-powered inter-node filter with token ceiling, caching, schema normalization, and per-edge cost visibility (completed 2026-03-01)
- [x] **Phase 5: Docker Self-Host Packaging and Deployment** - Production Docker Compose, first-run secret bootstrap, Traefik HTTPS, and SaaS/self-host parity verification (completed 2026-03-01)
- [x] **Phase 6: Launch Hardening and Validation** - Security audit, performance profiling, execution engine correctness tests, and human-readable error mapping (completed 2026-03-01)

</details>

<details>
<summary>✅ M2 AI Orchestration & UI (Phase 7) — SHIPPED 2026-03-31</summary>

- [x] **Phase 7: AI Orchestration** - AI-powered workflow building via chat, NVIDIA NIM precision routing, and visual trigger nodes (completed 2026-03-04)

</details>

### 🚧 v1.1 Logic-MD Reasoning Middleware (In Progress)

**Milestone Goal:** Integrate @logic-md/core into the agent-runner as a structured reasoning middleware layer, with visual editor support in the node configuration panel and full execution trace visibility.

- [x] **Phase 8: Plugin SDK and Middleware Engine Core** - Extend plugin manifest schema for LOGIC.md, wire @logic-md/core compiler into agent-runner as LogicMiddleware (completed 2026-04-02)
- [x] **Phase 9: Contract Validation, Quality Gates, and Circuit Breaker** - Post-call output validation, expression-based quality gate evaluation, retry/escalate/fallback loop with circuit breaker (completed 2026-04-02)
- [x] **Phase 10: Visual LOGIC.md Editor** - Logic tab in node config panel with strategy selector, contract editor, quality gate builder, raw YAML view, and file import/export (completed 2026-04-03)
- [x] **Phase 11: Execution Trace** - Per-run reasoning trace emitted as SSE events and surfaced in the run inspector with step-by-step breakdown (completed 2026-04-03)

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
**Goal**: Anyone can deploy Modular9 on their own infrastructure with a single command, and the self-host deployment is functionally identical to the hosted SaaS version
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

### Phase 7: AI Orchestration
**Goal**: Users can build workflows via natural-language chat with AI, routed through NVIDIA NIM with precision model selection, using canvas-native trigger nodes
**Depends on**: Phase 6
**Requirements**: (M2 ad-hoc — no formal requirement IDs)
**Success Criteria** (what must be TRUE):
  1. User can describe a workflow in the Composer chat and see a draft workflow appear on the canvas
  2. Canvas-native trigger nodes render with type selector and settings dialog for cron/webhook/chat configuration
  3. NVIDIA NIM routes to the correct specialist model based on task domain
**Plans**: 1 plan

Plans:
- [x] 07-01 — AI Orchestration (AI agent chat, NIM routing, visual trigger nodes)

---

### Phase 8: Plugin SDK and Middleware Engine Core
**Goal**: Plugins can declare a LOGIC.md file and the agent-runner injects compiled reasoning scaffolds into LLM calls at execution time
**Depends on**: Phase 7
**Requirements**: SDK-01, SDK-02, SDK-03, SDK-04, MW-01, MW-02, MW-03, MW-04
**Success Criteria** (what must be TRUE):
  1. A plugin with a `logic` field in plugin.json has its LOGIC.md loaded and parsed by the plugin registry on startup — a plugin without the field loads identically to before
  2. When a node executes, the agent-runner receives a compiled systemPromptSegment from @logic-md/core and injects it between the system prompt and user message — the LLM call includes the reasoning scaffold
  3. A workflow with a workflow-level LOGIC.md and a node with its own LOGIC.md override produces a merged scaffold where the node-level definition takes precedence over the workflow default
  4. A per-node LOGIC.md override set by the user at runtime merges on top of the plugin default — the final scaffold reflects the most specific definition
**Plans**: 2 plans

Plans:
- [ ] 08-01: Plugin manifest schema extension (SDK-01, SDK-02, SDK-03) — add optional `logic` field, registry loads and parses LOGIC.md, backward compatibility verified
- [ ] 08-02: LogicMiddleware class and compileStep integration (MW-01, MW-02, MW-03, MW-04) — wrap agent-runner LLM calls, merge cascade, inject systemPromptSegment

### Phase 9: Contract Validation, Quality Gates, and Circuit Breaker
**Goal**: LLM outputs are validated against declared contracts post-call, quality gates run against the output, and failures trigger a configurable retry/escalate/fallback loop
**Depends on**: Phase 8
**Requirements**: MW-05, MW-06, MW-07, MW-08
**Success Criteria** (what must be TRUE):
  1. An LLM response that does not match the declared output contract schema causes the execution to surface a validation error on that node — it does not silently pass malformed data downstream
  2. A quality gate expression that evaluates to false triggers the configured action (retry, escalate, or fallback) — the execution monitor shows which gate failed and what action was taken
  3. A node configured with `max_retries: 2` that fails its quality gate on every attempt exhausts all retries and enters the fallback path — it never retries indefinitely
  4. Circuit breaker cooldown is respected: a node that hits the breaker threshold does not fire another LLM call until the cooldown period has elapsed
**Plans**: TBD

Plans:
- [ ] 09-01: Output contract validation (MW-05) — post-call schema comparison against contract output fields, error surface to execution monitor
- [ ] 09-02: Quality gate evaluator and retry/escalate/fallback loop (MW-06, MW-07, MW-08) — expression engine evaluate(), configurable action dispatch, circuit breaker enforcement

### Phase 10: Visual LOGIC.md Editor
**Goal**: Users can configure LOGIC.md reasoning settings for any node directly in the node configuration panel, with live validation and file import/export
**Depends on**: Phase 8
**Requirements**: VE-01, VE-02, VE-03, VE-04, VE-05, VE-06
**Success Criteria** (what must be TRUE):
  1. Opening a node's configuration panel shows a "Logic" tab — clicking it reveals the LOGIC.md editor without any page navigation
  2. The strategy selector dropdown shows all available reasoning strategies with description tooltips — selecting one updates the node's LOGIC.md config immediately
  3. The contract editor allows the user to add input and output field definitions with type selectors — changes are reflected in the raw YAML tab in real time
  4. The quality gate builder accepts an expression with autocomplete suggestions for available variables — invalid expressions are flagged inline before saving
  5. The user can click "Import" to load a LOGIC.md file from disk and "Export" to download the current config — both actions work without leaving the node panel
**Plans**: TBD

Plans:
- [ ] 10-01: Logic tab scaffold + strategy selector (VE-01, VE-02) — new tab in node config panel, strategy dropdown with tooltips
- [ ] 10-02: Contract editor and quality gate builder (VE-03, VE-04) — field definitions UI, expression input with autocomplete
- [ ] 10-03: Raw YAML tab + import/export (VE-05, VE-06) — syntax highlighting, live schema validation, file import/export handlers

### Phase 11: Execution Trace
**Goal**: Each workflow run produces a structured reasoning trace that is streamed live and viewable in the run inspector with step-by-step breakdown per node
**Depends on**: Phase 9
**Requirements**: MW-09, TR-01, TR-02, TR-03, TR-04
**Success Criteria** (what must be TRUE):
  1. During a workflow run, the execution monitor receives reasoning trace SSE events in real time — trace events appear as the run progresses, not only after completion
  2. Opening the run inspector for a completed run shows a step-by-step reasoning breakdown for each node — steps, branches taken, and confidence scores are all visible
  3. The trace view shows each quality gate by name, whether it passed or failed, and which action was triggered (retry, escalate, fallback) — the user can see exactly why a retry occurred
  4. The trace shows which branch the DAG resolver selected and what alternative branches were available but not taken — non-deterministic decisions are fully auditable
**Plans**: 2 plans

Plans:
- [ ] 11-01-PLAN.md — Trace emission: TraceCollector module, node:trace SSE event type, middleware and agent-runner integration (MW-09, TR-01)
- [ ] 11-02-PLAN.md — Run inspector trace UI: TraceInspector component, SSE hook integration, execution monitor inline trace view (TR-02, TR-03, TR-04)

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

## Progress

**Execution Order:**
Phases execute in numeric order: 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10 → 11

| Phase | Milestone | Plans Complete | Status | Completed |
|-------|-----------|----------------|--------|-----------|
| 1. Foundation | v1.0 | 6/6 | Complete | 2026-02-26 |
| 2. Canvas, Plugin System, and Workflow Manager | v1.0 | 5/5 | Complete | 2026-02-27 |
| 3. Execution Engine, LLM Gateway, and Triggers | v1.0 | 8/8 | Complete | 2026-03-01 |
| 4. AI Look-Ahead System | v1.0 | 4/4 | Complete | 2026-03-01 |
| 5. Docker Self-Host Packaging and Deployment | v1.0 | 4/4 | Complete | 2026-03-01 |
| 6. Launch Hardening and Validation | v1.0 | 4/4 | Complete | 2026-03-01 |
| 7. AI Orchestration | M2 | 1/1 | Complete | 2026-03-04 |
| 8. Plugin SDK and Middleware Engine Core | 2/2 | Complete   | 2026-04-02 | - |
| 9. Contract Validation, Quality Gates, and Circuit Breaker | 2/2 | Complete    | 2026-04-02 | - |
| 10. Visual LOGIC.md Editor | 3/3 | Complete    | 2026-04-03 | - |
| 11. Execution Trace | 2/2 | Complete    | 2026-04-03 | - |

---
*Roadmap created: 2026-02-24*
*Last updated: 2026-04-02 — v1.1 Logic-MD Reasoning Middleware roadmap added (Phases 8-11, 23 requirements).*
