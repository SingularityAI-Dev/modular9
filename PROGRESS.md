# Progress: Modular9

## Milestone 1: Core Platform (Week 1) — COMPLETE

**Timeline**: Feb 24 – Mar 1, 2026 (7 days)
**Phases**: 6/6 complete, 31/31 plans executed, UAT passed

## Milestone 2: AI Orchestration & UI Precision (Week 2) — IN PROGRESS

### AI Agent Chat System (2026-03-03 to 2026-03-04)
- **AI-Powered Workflow Builder**: Implemented `chatWithAgent` server action for natural language workflow construction.
- **NVIDIA NIM Flagship Integration**: Integrated `meta/llama-3.3-70b-instruct` (Llama 3.3 70B) as the primary reasoning model for the agent.
- **Precision Routing**: Switched to direct `fetch` calls for NVIDIA NIM in the LLM gateway to bypass AI SDK routing conflicts and ensure 100% endpoint compatibility.
- **Context Optimization**: Reduced agent prompt overhead by sending plugin manifests instead of full code, preventing server action timeouts.
- **Auto-Layout Engine**: Agent now builds linear, multi-row workflows with smart spacing (350px horizontal, 250px vertical).
- **Summary & Reasoning**: Added a Markdown-powered "Summary" tab to the Live Preview drawer to show agent logic and change technicalities.

### Canvas & UI Enhancements
- **Trigger Nodes**: Created a dedicated `TriggerNode` component for visual workflow entry points (Chat, Cron, Webhook).
- **Responsive Agent Input**: Centered the agent chat bar relative to the visible canvas area, accounting for sidebar and right-drawer states.
- **Auto-Resizing Input**: Chat bar now expands vertically as the user types, maintaining focus.
- **Stability Hardening**: 
  - Implemented node and edge sanitizers to prevent crashes from malformed AI output.
  - Hardened `SpecialistNode` component with defensive checks for nested data.
  - Added buffered UI updates to prevent React Flow hydration loops.

### Platform & Build Fixes
- **Persistent Model Defaults**: Updated DB schema and implemented a "silent migration" to force NVIDIA Llama 3.3 70B as the global default for all users.
- **Build Optimization**: Resolved multiple Vercel build failures related to OpenAI provider settings and strict TypeScript checks.
- **BYOK Expansion**: Updated settings to support all NVIDIA NIM reasoning models.

| Phase | Status | Completed |
|-------|--------|-----------|
| 1. Foundation | Complete | 2026-02-26 |
| 2. Canvas & Plugin System | Complete | 2026-02-27 |
| 3. Execution Engine & Triggers | Complete | 2026-03-01 |
| 4. AI Look-Ahead System | Complete | 2026-03-01 |
| 5. Docker & Deployment | Complete | 2026-03-01 |
| 6. Launch Hardening | Complete | 2026-03-01 |
| **7. AI Orchestration (M2)** | **In Progress** | **2026-03-04** |

## What's Built

### AI Agent & Reasoning
- Flagship NVIDIA NIM model integration (Llama 3.3 70B).
- Intelligent workflow architect that builds, connects, and filters nodes via chat.
- Precision gateway with direct-fetch "Precision Routing" for NIM stability.
- Client-side data sanitizer for robust canvas state updates.

### Canvas & UI
- Centered, sidebar-aware Agent Chat UI with Markdown summaries.
- Visual `TriggerNode` for workflow starts.
- Linear multi-row layout logic for complex flows.
- Hardened specialist nodes with defensive rendering.

### Plugin Audit & Cleanup (2026-03-11)
- ✅ Deep analysis of all plugins and 70 skills — documented architecture, execution flow, knowledge domains, and MCP integrations
- ✅ Created `docs/plugins/PLUGIN-SKILLS.md` — comprehensive reference for all plugin capabilities
- ✅ Removed Bio Research plugin (5 skills) — too niche for general-purpose platform
- 📋 **Current state: 13 plugins, 65 skills, 4 MCP integrations**

### Anthropic Plugin Format Alignment (2026-03-11)
- ✅ Migrated all 13 plugins from legacy single `plugin.json` to Anthropic-aligned 3-file format:
  - `.claude-plugin/plugin.json` (Anthropic standard: name, version, description, author)
  - `modular9.json` (Modular9 extensions: id, icon, color)
  - `.mcp.json` (MCP server config — for plugins with connectors)
- ✅ Converted 65 skill files from flat `skills/*.md` to directory format `skills/*/SKILL.md`
- ✅ Added `commands/*.md` system — marketing plugin has 4 commands as proof of concept
- ✅ Updated plugin registry with dual-format loader, skill auto-discovery, command auto-discovery
- ✅ Added `loadAllSkillsContent()` — plugins now load ALL skills by default (no selection required)
- ✅ Repurposed specialist node Skill tab for future custom skill additions
- ✅ Agent no longer requires `selectedSkill` — plugins come fully loaded when dragged to canvas
- ✅ TypeScript compilation clean (zero new errors)

### Plugin Marketplace Expansion (2026-03-11)
- ✅ Added 7 Financial Services plugins from `anthropics/financial-services-plugins`:
  - Financial Analysis (11 skills, 8 commands, 11 MCP connectors), Investment Banking (9/7), Equity Research (9/9), Private Equity (9/9), Wealth Management (6/6), LSEG (8/8), S&P Global (3/0)
- ✅ Added 25 community plugins from `ComposioHQ/awesome-claude-plugins`:
  - Frontend & Design (6): Frontend Design, Artifacts Builder, Theme Factory, Canvas Design, Senior Frontend, Frontend Developer
  - Code & Quality (9): Commit Helper, Create PR, PR Review, Changelog Generator, Ship, Code Review, Test Writer, Debugger, Bug Fix
  - Backend & DevOps (7): Backend Architect, MCP Builder, Agent SDK Dev, Performance Optimizer, Project Auditor, Documentation Generator, Security Guidance
  - Integrations (3): Connect Apps, Developer Growth, Skill Bus
- ✅ Added plugin category system with 6 categories: Knowledge Work, Financial Services, Frontend & Design, Code & Quality, Backend & DevOps, Integrations
- ✅ Updated sidebar with grouped display — category dividers with headings and plugin counts
- ✅ Added 30+ new Lucide icons to icon map
- 📋 **Current state: 45 plugins, 148 skills, 6 categories**

### Vercel Production Deployment (2026-03-11)
- ✅ Linked to new Vercel account and deployed to `https://modular9.vercel.app`
- ✅ Provisioned Neon Postgres (free tier, US East) via Vercel Storage integration
- ✅ Provisioned Upstash Redis (free tier) via Vercel KV integration
- ✅ Ran Drizzle migrations — all tables created on hosted Neon database
- ✅ Configured all production env vars (DATABASE_URL, AUTH_SECRET, AUTH_URL, ENCRYPTION_KEY, REDIS_URL, OAuth)
- ✅ Health check passing: DB ok, Redis ok
- ✅ Workflow save/load confirmed working on production

### Plugin Packs Model (2026-03-12)
- ✅ Reorganized 45 plugins into 5 named packs: DevPack (15), GrowthPack (5), FinancePack (7), OpsPack (7), BuildPack (11)
- ✅ Created `src/lib/plugins/packs.ts` — single config file with pack definitions, lookup maps
- ✅ Sidebar renders collapsible packs with accent-colored icons, count badges, and chevron toggles
- ✅ Specialist node dropdown groups by pack (replaces 6-category grouping)
- ✅ Search auto-expands all packs, drag-to-canvas unchanged, plugin IDs stable
- 📋 **Current state: 45 plugins, 148 skills, 5 packs**

### Plugin UX & Documentation (2026-03-12)
- ✅ Created `docs/plugins/PLUGIN_FORMAT.md` — Anthropic format reference, Modular9 extensions, implementation status
- ✅ Cleared Skill tab dropdown — built-in skills auto-load during execution, no selection needed
- ✅ Skill tab repurposed for future custom skills (matches "Custom Skills — Coming Soon" in Advanced Settings gear icon)

### Composer View — AI Agent Entry Point (2026-03-12)
- ✅ Created fullscreen Composer as default landing for new users (zero saved workflows)
- ✅ Headline + 6 clickable example prompts covering cross-domain workflows
- ✅ Server-side workflow-count gating in canvas page (`getUserWorkflows()`)
- ✅ Smooth client-side transition from Composer → canvas with pending prompt auto-submit
- ✅ "Composer" button in top nav and sidebar (Sparkles icon, custom event pattern)
- ✅ All copy in `src/lib/composer/constants.ts` — single source of truth
- ✅ "Start with blank canvas →" link for manual/advanced users
- ✅ TypeScript compilation clean (zero new errors)
- 📋 **AI Agent is now the default entry point — canvas appears after agent builds**

### Vercel Execution Engine (2026-03-12)
- ✅ **Trigger Node Skip**: Worker and inline executor skip trigger nodes (no pluginId) — pass-through payload to first specialist node
- ✅ **Inline Executor for Vercel**: Created `src/lib/execution/inline-executor.ts` — full DAG traversal running inside API route via `next/server` `after()`, bypassing BullMQ which can't run on serverless
- ✅ **Dual Execution Paths**: Vercel uses inline executor, Docker self-host uses BullMQ worker — auto-detected via `VERCEL` env var
- ✅ **EventEmitter Bridge**: Replaced Redis pub/sub (unsupported on Upstash HTTP protocol) with in-process `EventEmitter` singleton for SSE event delivery on Vercel
- ✅ **Event Replay Buffer**: Added buffered event storage to `execution-emitter.ts` — late SSE subscribers receive all missed events on connect, eliminating race condition
- ✅ **SSE Stream Close Fix**: Fixed temporal dead zone bug where `cleanup()` couldn't call `unsubscribe()` during synchronous replay — stream now closes within 100ms of terminal events
- ✅ **Plugin Manifests**: Generated `plugin.json` for all 39 plugins (all were missing) — registry now loads every plugin without ENOENT errors
- ✅ **Graceful Plugin Fallback**: `agent-runner.ts` catches missing skill files and substitutes a generic prompt instead of crashing the entire run
- ✅ **Default Model Fallback**: Nodes with `selectedModel: null` resolve to user's default model from DB, then hardcoded `meta/llama-3.3-70b-instruct`
- ✅ **Chat Trigger UX**: Shows "Save this workflow first to use chat trigger" for unsaved template workflows instead of generic "No matching workflow found"
- ✅ **Error Logging**: Added `console.error` at node-level and run-level catch blocks in inline-executor for Vercel log visibility
- ✅ **Upstash Redis List Polling**: Replaced in-memory EventEmitter with RPUSH/LRANGE via `@upstash/redis` — works across separate Vercel function instances
- ✅ **First Node Input Logging**: Execution monitor now shows the actual prompt sent to the first specialist node instead of "no input"
- 📋 **Execution pipeline: Vercel-compatible, Upstash RPUSH/LRANGE SSE, all 39 plugins loadable**

### UI Polish (2026-03-12)
- ✅ Renamed right-panel "App" tab to "Output" for clarity
- ✅ Agent response bubble auto-dismisses after 3 seconds (manual × close still works)

### Knowledge Base Node — pgvector RAG (2026-03-12)
- ✅ New DB tables: `knowledge_bases` + `knowledge_chunks` with `vector(1536)` column (custom drizzle type)
- ✅ NVIDIA NIM embedding via `nvidia/nv-embedqa-e5-v5`, cosine similarity via `<=>` operator
- ✅ Chunker (512 tokens, 50 overlap), embeddings, retriever modules
- ✅ Ingestion API: multipart file upload → chunk → embed → store in batches of 100
- ✅ CRUD APIs: list, create, get, delete knowledge bases
- ✅ KB bypass in inline-executor + Docker worker — skips LLM, runs RAG retrieval
- ✅ Advanced Settings: KB selector/creator, file upload, top-K, threshold, context position
- 📋 **First RAG-capable node — users can upload documents and query via pgvector**

### Connectors Tab (2026-03-12)
- ✅ Moved 8 connector/integration nodes out of sidebar packs into dedicated Connectors tab
- ✅ Created `connectors-panel.tsx` — search, 6 category groups, drag-to-canvas, click-to-add
- ✅ 4th tab "Connectors" in right-hand drawer (Output | Summary | Code | Connectors)
- ✅ Removed connector IDs from GrowthPack (-3), OpsPack (-2), BuildPack (-3)
- ✅ Added `CONNECTOR_IDS` export to packs.ts, sidebar footer shows connector count
- 📋 **Connectors now separated from specialist plugins — cleaner sidebar, dedicated UI**

### Trigger Input & File Attachment (2026-03-12)
- ✅ Paperclip file attachment on chat trigger — PDF, TXT, MD, DOCX (5 MB max)
- ✅ Client-side text extraction via `pdfjs-dist` (PDF) + FileReader (text) + XML parser (DOCX)
- ✅ Collapsible paste-document textarea below chat input
- ✅ Combined payload format: `---DOCUMENT: filename---` / `---END DOCUMENT---`
- ✅ `/api/executions` accepts optional `payload` — Run button sends attached content
- ✅ Fixed payload double-serialization: string payloads used directly (no `JSON.stringify`)
- ✅ Trigger payload flows correctly to first specialist node input in both executors
- 📋 **Users can upload PDFs and run workflows against real document content**

### First-Time Onboarding Modal (2026-03-13)
- ✅ Onboarding modal shown once per user on first canvas visit (localStorage `modular9-onboarded`)
- ✅ 3 starting options: Build with AI (Composer), Load a template (Templates tab), Start from scratch
- ✅ "Build with AI" card accent-highlighted, ESC = Start from scratch
- ✅ Created `onboarding-modal.tsx` with `shouldShowOnboarding()` / `markOnboarded()` exports
- ✅ Wired into `canvas-shell.tsx` with state, handlers, and conditional render
- 📋 **New users get a clear onboarding path instead of a blank canvas**

### Output Tab Accordion (2026-03-13)
- ✅ Replaced flat text wall with per-node accordion in Output tab
- ✅ Each row: plugin color dot, node name, duration badge, token count badge, status indicator, chevron
- ✅ Expanded content: rendered markdown, per-node Copy button, token breakdown (Prompt / Completion / Total)
- ✅ Last node auto-expanded, trigger node shown as non-expandable row
- ✅ Streaming nodes: blue border pulse + monospace output with animated cursor
- ✅ Error nodes: red border + error message display
- 📋 **Multi-node workflow output is now readable — each node's contribution is clear**

### README & Project Assets (2026-03-13)
- ✅ Added professional `README.md` — hero SVG, shield badges, features, quick start, env vars, tech stack, roadmap
- ✅ Created `assets/modular9-workflow.svg` — animated workflow diagram with data pulse animations
- 📋 **Repository now has a complete GitHub-ready README**

### Phase 2 Packs, Connectors & Templates (2026-03-13)
- ✅ Added 5 new packs: ContentPack (10), SocialPack (8), AgencyPack (8), MediaPack (8), CreatorPack (7)
- ✅ Created 41 `plugin.json` files for all new specialist plugins
- ✅ Added 5 new categories to PLUGIN_CATEGORIES Zod enum (content, social, agency, media, creator)
- ✅ Added 5 social media connectors to connector-executor.ts (Twitter, LinkedIn, Instagram, YouTube, Facebook)
- ✅ Created `socialApiCall` wrapper for social API error handling (429/401/403)
- ✅ Created 5 connector plugin.json files + metadata + icons
- ✅ Added 10 custom skills (4 AgencyPack, 3 MediaPack, 3 CreatorPack)
- ✅ Phase 2 templates: updated 6 originals with connector end nodes, added 5 new workflow templates
- ✅ Added 27 Lucide icons to plugin-library.tsx ICON_MAP
- ✅ Fixed /api/plugins route — force-dynamic prevents stale static pre-render caching
- 📋 **Current state: 80 specialist plugins, 19 connectors, 9 packs, 11 templates, 158+ skills**

### Specialist System Prompts (2026-03-13)
- ✅ Added `systemPrompt` field to `PluginManifestSchema` Zod type (optional string)
- ✅ Wrote domain-expert systemPrompts for all 41 Phase 2 plugins (ContentPack 10, SocialPack 8, AgencyPack 8, MediaPack 8, CreatorPack 7)
- ✅ Wrote domain-expert systemPrompts for all 39 original plugins (DevPack 15, GrowthPack 5, OpsPack 8, BuildPack 11)
- ✅ Each prompt: role declaration, structured deliverables, 2-3 behavioral rules (150-250 words)
- ✅ 19 connector plugins intentionally excluded (pass-through, no LLM)
- 📋 **All 80/80 specialist plugins now have production system prompts — zero empty shells**

### Edge Interactions Fix (2026-03-13)
- ✅ Self-connection block: `isValidConnection` prop + store `onConnect` guard
- ✅ Right-click context menu on edges: "Remove connection" with dismiss on outside click / Escape / pane click / node drag
- ✅ Drag-to-reconnect: `reconnectRadius={20}` + `onReconnect` via `reconnectEdge`
- ✅ Delete key: already wired (Backspace / Delete)
- 📋 **All edge interactions now functional — context menu, reconnect, delete, self-loop prevention**

### Trigger Node Rework (2026-03-27)
- ✅ Removed `ChatTriggerInput` (chat trigger bar, file attachment, paste area) from toolbar
- ✅ Removed `TriggersPopover` (DB-backed trigger management dropdown) from toolbar
- ✅ Added single "Trigger" button to toolbar — one click adds a trigger node to canvas
- ✅ Trigger node now has on-canvas type selector: 3 buttons (Cron / Webhook / Chat) directly on the card
- ✅ Clicking a type button updates the node in-place — no popover, no dialog
- ✅ Trigger node defaults to "Chat" type when first added
- ✅ Trigger node has green (#22c55e) source handle on right side for connecting to plugin chains
- ✅ No saved workflow required — trigger nodes work on blank canvases
- 📋 **Triggers are now canvas-native — type selection happens on the node itself**

### Handle & Connection UX (2026-03-27)
- ✅ Increased visible handle size from 10px to 14px on both trigger and specialist nodes
- ✅ Added 24px invisible grab area around all handles via CSS `.react-flow__handle::after`
- ✅ Trigger node handle uses vivid green (#22c55e) instead of near-white `hsl(var(--primary))`
- 📋 **Handles are now easy to grab — larger visible dot + expanded hit target**

### Plugin Sidebar UX (2026-03-27)
- ✅ All plugin/specialist packs collapsed by default on every launch
- ✅ Search still auto-expands matching packs
- 📋 **Sidebar no longer overwhelms with 80+ plugins on first view**

### Plugin Marketplace Expansion — Phase 3 (2026-03-28)
- ✅ Added **SecurityPack** (6 plugins): security-auditor, dependency-scanner, secrets-detector, compliance-checker, penetration-tester, threat-modeler
- ✅ Added **DataPack** (6 plugins): data-engineer, ml-engineer, vector-db-specialist, data-pipeline-debugger, analytics-engineer, dataset-curator
- ✅ Added 3 plugins to **DevPack** (+3): feature-architect, code-simplifier, api-designer
- ✅ Added 3 plugins to **BuildPack** (+3): devops-engineer, database-architect, cloud-architect
- ✅ Added 2 plugins to **GrowthPack** (+2): seo-strategist, ads-optimizer
- ✅ All 21 new plugins have full `plugin.json`, `systemPrompt` (150-250 words), and `skills/*/SKILL.md` files
- 📋 **Current state: 120 plugins, 11 packs, 20 connectors, 17 templates**

### Supabase Connector (2026-03-28)
- ✅ Created `src/plugins/supabase/plugin.json` with connector skill
- ✅ Added to `CONNECTOR_IDS` in packs.ts and "Database" category in connectors-panel.tsx
- ✅ Full connector executor: select/query, insert, rpc (PostgREST functions), invoke (edge functions)
- ✅ Test auth endpoint: validates Supabase URL + API key connectivity
- ✅ Advanced Settings UI: Project URL, anon key, service key, 4 actions with params
- 📋 **Supabase is now a first-class connector — query, insert, RPC, and edge functions**

### New Workflow Templates (2026-03-28)
- ✅ **Security Audit Pipeline**: webhook → security-auditor → dependency-scanner → secrets-detector → threat-modeler → Slack
- ✅ **Data Pipeline Builder**: chat → data-engineer → pipeline-debugger → analytics-engineer → dataset-curator
- ✅ **ML Model Review**: chat → ml-engineer → security-auditor → compliance-checker → Slack
- ✅ **API Design & Ship**: chat → api-designer → backend-architect → docs-generator → code-review → ship
- ✅ **Cloud Infrastructure Review**: weekly cron → cloud-architect → fan-out (database-architect + security-auditor) → devops-engineer → Slack
- ✅ **SEO Content Machine**: chat → seo-strategist → blog-writer → seo-writer → fan-out (LinkedIn + Twitter)
- 📋 **17 total templates — 6 new templates showcase SecurityPack, DataPack, DevPack, BuildPack, GrowthPack**

### Composer Preset Prompts (2026-03-28)
- ✅ Updated 6 example prompts on Composer landing to showcase new packs:
  - SocialPack: "Repurpose my latest blog post into LinkedIn, Twitter, and Instagram content"
  - ContentPack: "Write a 4-email nurture sequence and push it to Mailchimp"
  - GrowthPack: "Plan a product launch campaign — positioning, channels, timeline, and social calendar"
  - SecurityPack: "Audit my codebase for security vulnerabilities, leaked secrets, and dependency CVEs"
  - DataPack: "Build an ETL pipeline spec with data quality checks and analytics models"
  - CreatorPack: "Create a YouTube script, thumbnail concept, and SEO-optimised description"

### Execution Prompt Fix (2026-03-31)
- ✅ Agent-runner now loads `systemPrompt` from `plugin.json` as the primary identity prompt — previously only skill markdown was used, leaving 101/120 plugins with an empty system prompt
- ✅ Skill content from `skills/*/SKILL.md` appended as additional domain knowledge after systemPrompt
- ✅ User message now framed with "Here is the input from the previous step… Process this according to your role" instead of raw output dump
- ✅ Added `loadPluginSystemPrompt()` to registry.ts for server-side access
- 📋 **Nodes now act according to their specialist role and properly process upstream input**

### Canvas Layout & Zoom (2026-03-30)
- ✅ Left sidebar narrowed from 288px to 272px (~5%)
- ✅ Right drawer narrowed from 384px to 345px (~10%)
- ✅ Default fitView zoom increased from 0.8 to 0.9 (10% closer)
- ✅ New canvas starts with a default chat trigger node at origin
- ✅ Toolbar "Trigger" button prevents adding duplicate trigger nodes
- 📋 **More canvas real estate and closer default zoom**

### Canvas Cursor, Selection & Multi-Select UX (2026-03-30)
- ✅ Cursor: pointer on node hover, grabbing while dragging, grab hand on canvas background only
- ✅ Selection glow: nodes show subtle colored box-shadow using plugin/trigger color instead of hard-to-see white ring
- ✅ Multi-select: Shift+drag draws indigo selection rectangle (styled for dark theme), Cmd/Ctrl+click adds to selection
- ✅ Selected nodes move together when dragged
- 📋 **Node selection is now clearly visible and multi-select is discoverable**

### Trigger Node Settings Dialog (2026-03-29)
- ✅ Added gear icon to trigger node that opens a settings dialog
- ✅ **Cron**: preset dropdown (every hour, daily 9am, weekly Monday, etc.) + custom cron expression, syncs to BullMQ scheduler on save
- ✅ **Webhook**: shows URL + HMAC secret with copy buttons after workflow save
- ✅ **Chat**: textarea for input prompt, passed as payload when Run is clicked
- ✅ Trigger node handle color matches selected type (purple cron / blue webhook / green chat)
- ✅ Config summary shown below type selector on the node card
- ✅ Auto-syncs cron/webhook triggers to DB when workflow is saved
- ✅ Added PATCH endpoint to triggers API for updating trigger config
- 📋 **Triggers are now fully configurable from the canvas — no external setup needed**

### Plugin Category Fix (2026-03-28)
- ✅ Added `security` and `data` to `PLUGIN_CATEGORIES` Zod enum and `CATEGORY_LABELS` — SecurityPack and DataPack plugins were silently rejected by Zod validation
- 📋 **All 120 plugins now load correctly**

### Execution Data Flow Fix (2026-03-28)
- ✅ Added `input` field to `node:start` and `node:complete` SSE events — execution monitor now shows what each node received as input
- ✅ Updated `ExecutionEvent` types, inline-executor, BullMQ worker, and `useExecutionStream` hook
- ✅ Fixed `agent-runner.ts`: changed `previousOutput ?? fallback` to `previousOutput || fallback` — empty trigger payloads now get a meaningful default prompt instead of empty string
- 📋 **Execution monitor shows full data flow: trigger payload → node 1 output → node 2 input → …**

### Rebrand (2026-04-02)
- ✅ Renamed project from "Vulpin Modular" to "Modular9" across all references

### Known Gaps for Milestone 2 (Remaining)
- Gemini and OpenRouter LLM gateway routing.
- ~~Vercel deployment execution (worker bypass).~~ ✅ **Resolved — inline executor handles Vercel, BullMQ handles Docker**
- Custom/community plugin system functionality.
- Plugin tool wiring (actual MCP server execution).
- OAuth flow implementation for social connectors (Phase 3).

## Milestone v1.1: Logic-MD Reasoning Middleware — COMPLETE

**Timeline**: Apr 2–3, 2026
**Phases**: 4/4 complete (8–11), 9/9 plans executed, 23/23 requirements verified
**Tag**: v1.1

### Phase 8: Plugin SDK & Middleware Engine Core (2026-04-02)
- ✅ Extended plugin manifest schema with optional `logic` field for LOGIC.md
- ✅ Registry loads and parses LOGIC.md from plugin directory at startup
- ✅ `LogicMiddleware` class with three-layer merge cascade (workflow → plugin → node)
- ✅ Agent-runner injects compiled reasoning scaffold into LLM calls
- ✅ Backward-compatible: plugins without LOGIC.md work unchanged

### Phase 9: Contract Validation, Quality Gates & Circuit Breaker (2026-04-02)
- ✅ Post-call output validation against contract schemas (ajv)
- ✅ Expression-based quality gate runners with retry/escalate/fallback actions
- ✅ Circuit breaker state machine with per-node failure tracking and cooldown
- ✅ `node:contract-violation` and quality gate SSE events

### Phase 10: Visual LOGIC.md Editor (2026-04-03)
- ✅ Logic Configuration section in advanced settings with 4 sub-tabs (Strategy, Contracts, Gates, Raw YAML)
- ✅ Strategy selector with 6 reasoning strategies and description tooltips
- ✅ Contract editor with input/output field definitions and type selectors
- ✅ Quality gate builder with expression autocomplete and inline validation
- ✅ Raw YAML tab with live schema validation
- ✅ Import/export bar for LOGIC.md file loading and download

### Phase 11: Execution Trace (2026-04-03)
- ✅ `TraceCollector` class building structured per-node execution traces
- ✅ `node:trace` SSE event type in execution pipeline
- ✅ `TraceInspector` component with step breakdown, confidence scores, branch decisions, gate results
- ✅ Trace renders inline in execution cards

### Templates & UI Polish (2026-04-03)
- ✅ All 17 templates ship with per-node `logicConfig` (reasoning strategy, contracts, quality gates)
- ✅ Updated 6 composer preset prompts to showcase reasoning middleware
- ✅ Left sidebar: 272px → 256px, right drawer: 345px → 320px
- ✅ Vendored `@logic-md/core` as workspace package for Vercel deployment

| Phase | Status | Completed |
|-------|--------|-----------|
| 8. Plugin SDK & Middleware Engine Core | Complete | 2026-04-02 |
| 9. Contract Validation, Quality Gates & Circuit Breaker | Complete | 2026-04-02 |
| 10. Visual LOGIC.md Editor | Complete | 2026-04-03 |
| 11. Execution Trace | Complete | 2026-04-03 |

## Milestone v1.2: CLI Extension — Developer Experience — COMPLETE

**Timeline**: Apr 3–4, 2026
**Phases**: 5/5 complete (12–16), 13/13 plans executed, 38/38 requirements verified
**Tag**: v1.2

### Phase 12: Package Scaffold & Core Validation Commands (2026-04-03)
- ✅ ESM-only `packages/cli/` package with Commander.js v14 and bin entry point
- ✅ `logic-md validate <file|glob>` with file:line:col colored output
- ✅ `logic-md lint <file|glob>` for advisory issues
- ✅ `--json` output mode, correct exit codes (0/1/2), NO_COLOR support
- ✅ `--fix` flag for auto-fixing safe issues

### Phase 13: Compile, Format, Init & Templates (2026-04-03)
- ✅ `logic-md compile <file>` — compiled workflow as JSON
- ✅ `logic-md fmt <file|glob>` — canonical YAML formatting
- ✅ `logic-md init` — interactive wizard with @clack/prompts
- ✅ 12 built-in agent archetype templates (.logic.md files)

### Phase 14: Test Command — DAG Simulation (2026-04-04)
- ✅ `logic-md test <file>` — dry-run execution plan without LLM calls
- ✅ Step count, parallel groups, token budgets, contract compatibility

### Phase 15: Watch Mode & Semantic Diff (2026-04-04)
- ✅ `logic-md watch <file|dir>` — validate-on-save with chokidar v5
- ✅ `logic-md diff <file1> <file2>` — structural comparison

### Phase 16: Shell Completion, Packaging & Release (2026-04-04)
- ✅ `logic-md completion bash|zsh|fish`
- ✅ Verified npm global install packaging

| Phase | Status | Completed |
|-------|--------|-----------|
| 12. Package Scaffold & Validation | Complete | 2026-04-03 |
| 13. Compile, Format, Init & Templates | Complete | 2026-04-03 |
| 14. Test Command (DAG Simulation) | Complete | 2026-04-04 |
| 15. Watch Mode & Semantic Diff | Complete | 2026-04-04 |
| 16. Shell Completion & Release | Complete | 2026-04-04 |

## Milestone v1.3: MCP Server — COMPLETE

**Timeline**: Apr 4–5, 2026
**Phases**: 4/4 complete (17–20), plans executed, all requirements verified
**Tag**: v1.3

### Phase 17: Package Scaffold & Server Skeleton (2026-04-04)
- ✅ ESM-only `packages/mcp/` package with tsup bundling
- ✅ McpServer factory with stdio + StreamableHTTP transports
- ✅ Environment config (LOGIC_MD_TEMPLATES_DIR, LOGIC_MD_MAX_FILE_SIZE)
- ✅ InMemoryTransport integration test

### Phase 18: Security, Read-Only Tools & Resources (2026-04-04)
- ✅ Path traversal guard (string normalization + realpath check)
- ✅ 4 read-only tools: `logic_md_parse`, `logic_md_validate`, `logic_md_lint`, `logic_md_list_templates`
- ✅ 2 resources: `logic-md://schema` (JSON Schema), `logic-md://spec` (specification)
- ✅ All tools annotated with `readOnlyHint: true`
- ✅ Full MCP protocol integration tests

### Phase 19: Compile Pipeline & Init Tool (2026-04-05)
- ✅ `logic_md_compile_step` — single step compilation with parse→validate→compile pipeline
- ✅ `logic_md_compile_workflow` — full workflow compilation with WorkflowContext
- ✅ `logic_md_init` — template scaffolding with YAML frontmatter patching
- ✅ 18 integration tests including TEST-03 path traversal security
- ✅ All 7 MCP tools registered and verified end-to-end

### Phase 20: Packaging & Publishing
- ⏳ Pending — npm publish, template copy, README config examples

| Phase | Status | Completed |
|-------|--------|-----------|
| 17. Package Scaffold & Server Skeleton | Complete | 2026-04-04 |
| 18. Security, Read-Only Tools & Resources | Complete | 2026-04-04 |
| 19. Compile Pipeline & Init Tool | Complete | 2026-04-05 |
| 20. Packaging & Publishing | Planned | — |

## Milestone 6: Claude Code Plugin — COMPLETE

**Timeline**: 2026-04-05
**Type**: Quick task (non-phased)

### Claude Code Integration (2026-04-05)
- ✅ 5 slash commands in `.claude/commands/logic/`: status, apply, validate, init, compile
- ✅ MCP server config in `.claude/settings.json` — M5 server wired as backend
- ✅ 4 workflow templates: code-review, debug-workflow, refactor, architecture
- ✅ Plugin documentation at `docs/claude-code-plugin.md`

## Quick Task: StoryForge Renderer Connector (2026-04-05)

- ✅ Created `src/plugins/storyforge-renderer/plugin.json` — connector plugin manifest (category: integrations, icon: video)
- ✅ Added `executeStoryForgeRenderer()` to `connector-executor.ts` — POST `/api/render` + polling GET `/api/render/:job_id` every 30s (10 min max timeout), AbortSignal support
- ✅ Registered in `CONNECTOR_IDS` (packs.ts), `CONNECTOR_CATEGORIES` as "Media & Video" (connectors-panel.tsx), `CONNECTOR_META` with API key/URL auth fields (advanced-settings-dialog.tsx)
- ✅ Added `Video` icon to connector icon map
- ✅ Created `skills/connector/SKILL.md` — required for connector plugin structure
- ✅ Config via `STORYFORGE_API_KEY` and `STORYFORGE_RENDER_URL` env vars
- ✅ Input: script (string), title (string), optional voice/resolution
- ✅ Output: `{ video_url, job_id, status }`
- 📋 **Current state: 120 plugins, 11 packs, 21 connectors, 17 templates**

## Quick Task: In-App Documentation System (quick-3, 2026-04-06 to 2026-04-07)

- ✅ **Plan 1: Docs infrastructure** — docs layout, header with search, collapsible sidebar with sections, TOC, Shiki-powered server code blocks, MDX component map, page route (`app/docs/[[...slug]]/page.tsx`), footer nav, utility lib for nav metadata
- ✅ **Plan 2: Content pages** — Getting Started (installation, quick start, first workflow), Core Concepts (canvas & nodes, plugins, execution engine, connectors, LOGIC.md), Guides (building workflows, LLM configuration, knowledge base, deployment)
- ✅ **Plan 3: App integration** — Documentation link in sidebar, site footer link
- ✅ Client-side search via `fuse.js` across all MDX files
- ✅ Fixed missing `building-workflows.mdx` commit
- 📋 **`/docs` is now a first-class in-app experience — users can learn Modular9 without leaving the app**

## Quick Task: SSE Reconnection for Backgrounded Tabs (quick-4, 2026-04-07)

- ✅ **Event IDs & catch-up endpoints** — monotonic `_eventId` tagged on every ExecutionEvent at publish time (inline executor + BullMQ worker)
- ✅ `GET /api/executions/[runId]/state` — full snapshot endpoint returning `{ status, nodeLogs[], traceData[], lastEventId, totalTokens, lookAheadTokens, errorMessage }`
- ✅ `GET /api/executions/[runId]/events?after=<id>` — catch-up endpoint returning missed events since a given ID
- ✅ **Visibility-aware SSE reconnect with state catch-up** — `useExecutionStream` hook has a `visibilitychange` listener that detects dead EventSource connections on tab return, fetches `/state` → `/events?after=` → replays through the shared dispatcher → reopens EventSource with `?lastEventId=` query param for id-based resume
- ✅ Exponential backoff retry (500ms → 1500ms → 4000ms) with `reconnecting` and `reconnectAttempts` state flags exposed through the stream hook
- 📋 **SSE stream survives tab backgrounding — users can switch tabs mid-run without losing monitor state**

## Quick Task: Render Worker Deployment (quick-5, 2026-04-08)

- ✅ **Upstash TLS-aware Redis connection** — `parseRedisConnection()` in worker, queue, and inline-executor parses `rediss://` URLs into `{ host, port, username, password, tls: {}, family: 0 }` config objects (ioredis can't take a URL string for BullMQ because of bundled-ioredis version conflicts)
- ✅ **HTTP keepalive server** — worker process now listens on `$PORT` with `/health` endpoint reporting BullMQ heartbeat age (200 if < 90s, 503 otherwise); keeps Render free-tier service warm
- ✅ **Self-ping every 10 minutes** — prevents free-tier idle suspension
- ✅ **BullMQ error surfacing** — `queue.ts` and `execution.worker.ts` now register `.on("error", ...)` handlers with `[queue]` / `[worker]` log prefixes so connection failures (bad URL, TLS mismatch, expired password) show up in Render logs
- ✅ **`render.yaml` blueprint** — defines `modular9-worker` web service (Node, Oregon, free plan, auto-deploy on `main`), health check `/health`, env var declarations
- ✅ **README deployment architecture section + env var matrix** — documents the Vercel + Render split, which env vars live where, and why
- 📋 **Render worker live at `https://modular9-worker.onrender.com` — BullMQ execution path is the canonical runtime**

## Operational Fixes (2026-04-08 to 2026-04-09)

- ✅ **`@logic-md/core` exports hardening** — `packages/logic-md-core/package.json` gained top-level `main`/`types` fields, a `default` condition in the `.` export, and a `./package.json` subpath export to fix `ERR_PACKAGE_PATH_NOT_EXPORTED` on Render worker builds from resolvers that don't respect the `import` condition
- ✅ **Vercel → Render worker routing** — `shouldRunInline()` in three route handlers (`/api/executions`, `/api/chat`, `/api/triggers/webhook/[webhookId]`) no longer returns `true` on Vercel; it only honors `FORCE_INLINE_EXECUTION`. Previously the Render worker was receiving zero jobs because Vercel always took the inline-executor `after()` path.
- ✅ **Vercel prod env vars: `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN`** — added via `vercel env add` so the SSE stream route's Upstash-polling path can read the Redis List that the Render worker publishes events to
- ✅ **Render prod env var: `ENCRYPTION_KEY`** — was missing, causing the worker to throw `"ENCRYPTION_KEY env var is not set"` at `src/lib/crypto.ts:10` on every LLM call (credential decryption step). `normalizeError` was catching it and returning the generic "An unexpected error occurred during execution" fallthrough, masking the real cause.
- ✅ **Shiki syntax highlighting for workflow outputs** — new `src/components/canvas/shiki-code-block.tsx` client component uses `codeToHtml` with the `dark-plus` theme to render fenced code blocks. Wired into both `workflow-output-renderer.tsx` (Output drawer) and `execution-card.tsx` (Execution Monitor timeline) via react-markdown `code`/`pre` override pattern.
- ✅ **EventSource `onerror` clobber fix** — `use-execution-stream.ts` now preserves `prev.status === 'error'` alongside `complete` and `cancelled`, so server-published `run:error` messages aren't overwritten by the generic `"Connection lost"` string when the browser fires onerror on stream close
- ✅ **Worker raw error logging** — `execution.worker.ts` now `console.error`s the raw `nodeErr` (stack trace or message) before calling `normalizeError`, so Render console has unredacted diagnosis for node failures
- 📋 **End-to-end execution on hosted infra is now working: Vercel enqueues → Render worker processes → SSE stream reports real errors with syntax-highlighted output**

---
*Last updated: 2026-04-09 (quick-3/4/5 complete, Vercel→Render worker wiring, Shiki highlighting, error visibility fixes)*
