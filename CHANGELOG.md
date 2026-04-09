# Changelog

All notable changes to Modular9 are documented here.

## [Unreleased]

### Added
- **M6 Claude Code Plugin** — 5 slash commands (`/logic:status`, `/logic:apply`, `/logic:validate`, `/logic:init`, `/logic:compile`) for LOGIC.md-aware Claude Code sessions
- MCP server config in `.claude/settings.json` wiring M5 server as backend for slash commands
- 4 Claude Code workflow templates: code-review, debug-workflow, refactor, architecture
- Plugin documentation at `docs/claude-code-plugin.md`
- **StoryForge Renderer connector** — new connector plugin for video rendering via the StoryForge API
  - POST `/api/render` to submit jobs, poll GET `/api/render/:job_id` every 30s (10 min timeout)
  - Config via `STORYFORGE_API_KEY` and `STORYFORGE_RENDER_URL` env vars
  - Input: script, title, optional voice/resolution → Output: `{ video_url, job_id, status }`
  - Registered in Connectors panel under new "Media & Video" category with Video icon
- **quick-3: In-app documentation system** — Next.js `/docs` route with MDX-powered pages
  - Docs layout, header, sidebar with sections, TOC, client-side search (fuse.js), footer nav
  - Getting Started pages: installation, quick start, first workflow
  - Core Concepts pages: canvas & nodes, plugins, execution engine, connectors, LOGIC.md
  - Guides pages: building workflows, LLM configuration, knowledge base, deployment
  - Documentation link added to sidebar and site footer
  - Server-rendered Shiki code blocks with VS Code theming in `src/components/docs/code-block.tsx`
- **quick-4: SSE reconnection for backgrounded tabs** — the execution stream no longer dies when the browser tab is hidden
  - Monotonic `_eventId` tagged on every ExecutionEvent at publish time (inline executor + BullMQ worker)
  - `GET /api/executions/[runId]/state` — full snapshot endpoint (status, nodeLogs, traceData, lastEventId, tokens)
  - `GET /api/executions/[runId]/events?after=<id>` — catch-up endpoint returning missed events
  - `useExecutionStream` hook has a `visibilitychange` listener: on tab return, fetches `/state` → `/events?after=` → replays through the same dispatcher → reopens EventSource with `?lastEventId=` query param
  - Exponential backoff retry (500ms → 1500ms → 4000ms) with `reconnecting` and `reconnectAttempts` state flags
- **quick-5: Render worker deployment** — the BullMQ execution worker now runs as a long-lived process on Render alongside Vercel
  - `render.yaml` blueprint defining the `modular9-worker` web service (Node, Oregon, free plan, auto-deploy on `main`)
  - Upstash TLS-aware Redis connection config: parses `rediss://` URLs, extracts host/port/username/password/tls, sets `family: 0` for Upstash serverless
  - HTTP keepalive server on `$PORT` with `/health` endpoint (reports BullMQ heartbeat age) so Render keeps the free-tier service warm
  - Self-ping every 10 minutes to avoid idle suspension on the free plan
  - `[queue]` and `[worker]` error-prefixed logging for BullMQ connection failures (bad URL, TLS mismatch, expired password)
  - Deployment architecture section in README with env var matrix for Vercel + Render
- **Shiki syntax highlighting in workflow outputs** — fenced code blocks in the Output drawer and Execution Monitor cards now render with VS Code Dark+ theming via a new `ShikiCodeBlock` client component, replacing plain `<pre>` rendering. Falls back gracefully on unknown languages and during Shiki's first-paint lazy-load.

### Changed
- **Execution routing: Vercel always enqueues to Render worker** — `shouldRunInline()` in `/api/executions`, `/api/chat`, and `/api/triggers/webhook/[webhookId]` no longer returns `true` when `process.env.VERCEL` is set; it now only honors `FORCE_INLINE_EXECUTION`. Previously the Render worker was deployed but receiving zero jobs because every Vercel request took the inline-executor path via `after()`.
- **Worker logs raw errors before normalizing** — `src/workers/execution.worker.ts` now `console.error`s the raw `nodeErr` (stack trace, provider response body) inside the node catch block before calling `normalizeError`. Previously the unredacted detail was thrown away, making root-cause diagnosis from Render logs impossible.

### Fixed
- `formatError` type widened to accept both `ParseError` and `ValidationError` — Vercel build was failing on `compile.ts` passing `ParseError` (missing `path` field)
- Watcher callback typed as `(err: unknown)` instead of `(err: Error)` — pre-existing strict type error
- Plugin/model dropdowns now show placeholder text ("Select plugin…" / "Select model…") when empty — was passing `''` instead of `undefined` to Radix Select
- StoryForge Renderer connector missing from UI — added to `CONNECTOR_IDS`, `CONNECTOR_CATEGORIES`, `CONNECTOR_META`, and icon map
- StoryForge Renderer missing `skills/connector/SKILL.md` — created per canonical connector plugin structure
- StoryForge Renderer missing from `testConnectorAuth` switch statement — test-auth UI was returning "unsupported connector" for valid StoryForge credentials
- `@logic-md/core` `ERR_PACKAGE_PATH_NOT_EXPORTED` on Render worker builds — added top-level `main`/`types` fields, `default` condition in exports, and `./package.json` subpath export to `packages/logic-md-core/package.json` for resolver compatibility
- **EventSource `onerror` clobbering real error messages** — `use-execution-stream.ts` was overwriting the server-published `run:error` payload with the generic string `"Connection lost"` because the handler only preserved `complete` and `cancelled` statuses. Fixed to also preserve `prev.status === 'error'`, so the actual error text from the worker now surfaces in the Execution Monitor.
- BullMQ/ioredis connection errors were silently swallowed — `queue.ts` and `execution.worker.ts` now register `.on("error", ...)` handlers that log with `[queue]` and `[worker]` prefixes so bad Upstash URLs or TLS mismatches surface in logs.

### Infrastructure
- Render worker `modular9-worker` live at `https://modular9-worker.onrender.com` on commit `main@HEAD`
- Vercel production `https://modular9.vercel.app` env vars updated: added `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` (for SSE Upstash list polling on the Vercel side, even though the BullMQ path is now canonical)
- Render worker env vars: `ENCRYPTION_KEY` added (was blocking credential decryption; the worker was throwing `"ENCRYPTION_KEY env var is not set"` at `src/lib/crypto.ts:10` on every node execution, which `normalizeError` was surfacing as "An unexpected error occurred")

## [v1.3] - 2026-04-05

### MCP Server (Phases 17-19)

**Package Scaffold & Server Skeleton (Phase 17)**
- Created `packages/mcp/` ESM-only package with tsup bundling
- McpServer factory with `createServer()` function
- Stdio transport (default) and StreamableHTTP transport (via `--http` flag)
- Environment config: `LOGIC_MD_TEMPLATES_DIR`, `LOGIC_MD_MAX_FILE_SIZE`
- Process lifecycle: graceful SIGTERM/SIGINT handling

**Security, Read-Only Tools & Resources (Phase 18)**
- Path traversal guard (`guardPath()`) with string normalization + `fs.realpath` symlink check
- `logic_md_parse` — parse LOGIC.md content/file into typed LogicSpec
- `logic_md_validate` — validate against JSON Schema with line/column errors
- `logic_md_lint` — run lint rules with severity, summary counts
- `logic_md_list_templates` — list available templates with name, description, strategy
- `logic-md://schema` resource — JSON Schema for validation
- `logic-md://spec` resource — LOGIC.md specification summary
- All tools annotated with `readOnlyHint: true`

**Compile Pipeline & Init Tool (Phase 19)**
- `logic_md_compile_step` — compile single step with internal parse→validate→compile pipeline
- `logic_md_compile_workflow` — compile full workflow with DAG ordering, quality gates, fallback policy
- `logic_md_init` — generate LOGIC.md from template with optional frontmatter patching
- QualityGateValidator functions serialized as count (not passed as functions over wire)
- 18 integration tests including path traversal and symlink security tests
- All 7 MCP tools registered and verified end-to-end

## [v1.2] - 2026-04-04

### CLI Extension — Developer Experience (Phases 12-16)

**Package Scaffold & Validation (Phase 12)**
- ESM-only `packages/cli/` package with Commander.js v14
- `logic-md validate <file|glob>` with file:line:col colored output
- `logic-md lint <file|glob>` for advisory issues
- `--json` output mode, correct exit codes (0/1/2), NO_COLOR support
- `--fix` flag for auto-fixing safe lint issues

**Compile, Format, Init & Templates (Phase 13)**
- `logic-md compile <file>` — compiled workflow as JSON
- `logic-md fmt <file|glob>` — canonical YAML key ordering and indentation
- `logic-md init` — interactive wizard with @clack/prompts
- 12 built-in agent archetype templates (analyst, researcher, reviewer, planner, etc.)

**Test Command — DAG Simulation (Phase 14)**
- `logic-md test <file>` — dry-run execution plan without LLM calls
- Step count, parallel groups, token budgets, contract compatibility
- `--step <name>`, `--input '{...}'`, `--json` flags

**Watch Mode & Semantic Diff (Phase 15)**
- `logic-md watch <file|dir>` — validate-on-save with chokidar v5 and `--fix` support
- `logic-md diff <file1> <file2>` — structural comparison of parsed specs

**Shell Completion & Release (Phase 16)**
- `logic-md completion bash|zsh|fish` — static completion scripts
- Verified npm global install packaging with bundled @logic-md/core

## [v1.1] - 2026-04-03

### Logic-MD Reasoning Middleware (Phases 8-11)

**Plugin SDK & Middleware Engine (Phase 8)**
- Extended plugin manifest schema with optional `logic` field pointing to LOGIC.md
- Plugin registry loads and parses LOGIC.md from plugin directory at startup
- Created `LogicMiddleware` class with three-layer merge cascade (workflow → plugin → node)
- Agent-runner injects compiled `systemPromptSegment` between system prompt and user message
- Backward-compatible: plugins without LOGIC.md continue working unchanged (SDK-03)

**Contract Validation, Quality Gates & Circuit Breaker (Phase 9)**
- Post-call output validation against contract schemas using ajv with `node:contract-violation` SSE events
- Expression-based quality gate runners with `evaluate()` from @logic-md/core
- Retry/escalate/fallback action dispatch per gate configuration
- Circuit breaker state machine: closed → open → half-open with per-node failure tracking and cooldown

**Visual LOGIC.md Editor (Phase 10)**
- Logic Configuration section in node advanced settings dialog with 4 sub-tabs
- Strategy selector dropdown with 6 reasoning strategies and description tooltips
- Contract editor with input/output field definitions, type selectors, required toggle
- Quality gate builder with expression autocomplete via Popover and inline validation
- Raw YAML tab with live schema validation and inline error display
- Import/export bar for LOGIC.md file loading (YAML frontmatter extraction) and download

**Execution Trace (Phase 11)**
- `TraceCollector` class building structured per-node execution traces
- `node:trace` SSE event type added to execution pipeline
- `useExecutionStream` hook handles `node:trace` events, stores `TraceData` per nodeId
- `TraceInspector` component with step breakdown, confidence scores, branch decisions, quality gate results
- Trace renders inline in execution cards between output and error sections

### Templates & UI Polish (2026-04-03)

- All 17 workflow templates now ship with per-node `logicConfig` — reasoning strategy, output contracts, and quality gates active out of the box
- Updated 6 composer preset prompts to showcase quality gates, contracts, and multi-step reasoning
- Left sidebar narrowed from 272px to 256px
- Right drawer narrowed from 345px to 320px

### Fixed

- Vendored `@logic-md/core` as workspace package (`packages/logic-md-core/`) for Vercel deployment — was previously linked to absolute local path

## [Unreleased]

### Rebrand (2026-04-02)

- Renamed project from "Vulpin Modular" to "Modular9" across all references

### Execution Prompt Fix (2026-03-31)

**System Prompt Assembly**
- Agent-runner now loads `systemPrompt` from `plugin.json` as the primary identity prompt — previously only skill content from `skills/*/SKILL.md` was used as the system prompt, but 101/120 plugins have no skill files, resulting in an empty system prompt and nodes that ignored their specialist role
- System prompt assembly order: plugin identity (`systemPrompt`) → skill content → jurisdiction context → custom skill modifiers
- Added `loadPluginSystemPrompt()` to `registry.ts` for server-side manifest access

**User Message Framing**
- Previous node output is now wrapped with "Here is the input from the previous step in this workflow… Process this input according to your role and instructions above" instead of being passed as raw text
- This tells the LLM it's receiving workflow input, not a standalone question, so it applies its specialist instructions to the content

### Canvas Layout, Default Trigger & Zoom (2026-03-30)

**Sidebar & Zoom**
- Left sidebar narrowed from 288px (`w-72`) to 272px — ~5% more canvas space
- Right drawer narrowed from 384px (`w-96`) to 345px — ~10% more canvas space
- Default fitView zoom increased from 0.8 to 0.9 — nodes appear 10% larger on load

**Default Trigger Node**
- New/blank canvases now start with a chat trigger node at the origin
- Reset (e.g. deleting active workflow) also seeds a fresh trigger node
- Toolbar "Trigger" button prevents adding duplicate trigger nodes (one per canvas)

### Canvas Cursor, Selection & Multi-Select UX (2026-03-30)

**Node Cursors**
- Nodes now show `pointer` cursor on hover instead of `grab` hand — canvas background retains the grab cursor for panning
- Dragging a node shows `grabbing` cursor as expected

**Selection Glow**
- Replaced hard-to-see `ring-2 ring-primary` (white ring) with colored `box-shadow` glow matching the node's plugin/trigger color
- Specialist nodes glow with their plugin color at low opacity (1.5px outline + 8px soft glow)
- Trigger nodes glow with their type color (purple cron, blue webhook, green chat)

**Multi-Select**
- Shift+drag on canvas draws an indigo selection rectangle (styled for dark theme visibility)
- Cmd/Ctrl+click adds nodes to selection — selected nodes move together
- Explicit `selectionKeyCode`, `selectionOnDrag`, `multiSelectionKeyCode` props on ReactFlow

### Trigger Node Settings Dialog (2026-03-29)

**Settings Dialog (gear icon on trigger node)**
- Cron: schedule preset dropdown (5 presets) + custom cron expression input, syncs to BullMQ job scheduler when workflow is saved
- Webhook: displays webhook URL + HMAC secret with copy buttons after workflow save, "Save first" placeholder for unsaved workflows
- Chat: textarea for input prompt, passed as execution `payload` when Run is clicked — first specialist node receives this as input

**Trigger Node Enhancements**
- Handle color matches selected trigger type: purple (cron), blue (webhook), green (chat) with smooth CSS transition
- Config summary shown below type selector buttons (schedule name, "Webhook active", or prompt preview)
- Auto-syncs cron/webhook triggers to DB on workflow save via `syncTriggersAfterSave`
- Added `PATCH /api/triggers` endpoint for updating trigger config

### Execution Data Flow & Plugin Category Fix (2026-03-28)

**Execution Input Visibility**
- Added `input` field to `node:start` and `node:complete` SSE event types — execution monitor now displays what each node received as input instead of "First node — no input"
- Updated `ExecutionEvent` discriminated union, inline-executor (Vercel), BullMQ worker (Docker), and `useExecutionStream` hook to propagate input through the SSE pipeline
- Fixed `agent-runner.ts`: changed `previousOutput ?? fallback` to `previousOutput || fallback` so empty trigger payloads (webhook without body, manual run without chat) get a meaningful default prompt instead of producing garbage "I didn't get any text" LLM responses

**Plugin Category Enum Fix**
- Added `security` and `data` to `PLUGIN_CATEGORIES` Zod enum and `CATEGORY_LABELS` map in `src/types/plugin.ts`
- Root cause: all 12 SecurityPack and DataPack plugins had `"category": "security"` / `"category": "data"` in their `plugin.json`, but these values weren't in the Zod enum — the registry's `.safeParse()` silently rejected them, so they never appeared in the API response
- All 120 plugins now load and display correctly

### Plugin Marketplace Expansion Phase 3 & Supabase Connector (2026-03-28)

**21 New Specialist Plugins (80 → 120 plugins, 9 → 11 packs)**
- Added SecurityPack (6 plugins): security-auditor, dependency-scanner, secrets-detector, compliance-checker, penetration-tester, threat-modeler — each with OWASP/CWE/STRIDE-aligned system prompts and 3-4 skills
- Added DataPack (6 plugins): data-engineer, ml-engineer, vector-db-specialist, data-pipeline-debugger, analytics-engineer, dataset-curator — covering ETL, MLOps, RAG, data quality, dbt, and dataset governance
- DevPack +3: feature-architect (discovery → architecture → implementation planning), code-simplifier (complexity reduction, dead code removal), api-designer (REST/GraphQL design, versioning)
- BuildPack +3: devops-engineer (CI/CD, IaC, container orchestration), database-architect (schema design, query optimization, migration), cloud-architect (multi-region, disaster recovery, cost optimization)
- GrowthPack +2: seo-strategist (technical SEO, keyword research, schema markup), ads-optimizer (campaign creation, audience targeting, budget optimization)

**Supabase Connector (19 → 20 connectors)**
- New connector plugin with 4 actions: select/query (PostgREST filter), insert row, call RPC function, invoke edge function
- Full `connector-executor.ts` implementation with parameterised queries, auth header injection, and error handling
- Test auth endpoint validates Supabase URL + API key connectivity
- Advanced Settings UI: Project URL, anon/service key fields, action selector with per-action parameters
- Added to "Database" category in connectors panel

**6 New Workflow Templates (11 → 17 templates)**
- Security Audit Pipeline: CI/CD webhook → code audit → dep scan → secret detection → threat model → Slack alert
- Data Pipeline Builder: chat → ETL design → failure mode review → analytics models → data quality rules
- ML Model Review: chat → model architecture review → security assessment → compliance check → Slack go/no-go
- API Design & Ship: chat → API design → backend architecture → docs generation → code review → ship (with look-ahead gate)
- Cloud Infrastructure Review: weekly cron → cloud architecture → fan-out (database audit + security posture) → DevOps report → Slack
- SEO Content Machine: chat → keyword research → blog writing → SEO optimization → fan-out (LinkedIn + Twitter)

**Composer Preset Prompts Updated**
- Replaced 6 example prompts to showcase new packs: SocialPack (blog repurposing), ContentPack (email sequences), GrowthPack (launch campaigns), SecurityPack (vulnerability audits), DataPack (ETL pipelines), CreatorPack (YouTube content)

### Trigger Node Rework & Canvas UX (2026-03-27)

**Trigger Node — Canvas-Native Type Selection**
- Removed `ChatTriggerInput` component from toolbar (chat bar, file attachment, paste textarea)
- Removed `TriggersPopover` component from toolbar (DB-backed trigger management dropdown)
- Added single "Trigger" button (Zap icon) to toolbar — adds one trigger node to canvas on click
- Trigger node now has 3 selectable type buttons (Cron / Webhook / Chat) directly on the card
- Type selection updates the node in-place via `useReactFlow().setNodes()` — no popover or dialog
- Trigger node defaults to "Chat" type, shows "Workflow Start" header with type-specific label
- Node width matches specialist cards (`w-52` / 208px)
- No saved workflow required — works on blank canvases

**Handle & Connection UX**
- Increased visible handle size from 10px to 14px on trigger and specialist nodes
- Added 24px invisible grab area around all React Flow handles via `.react-flow__handle::after` CSS pseudo-element
- Trigger node handle uses vivid green (`#22c55e`) instead of near-white `hsl(var(--primary))` that was invisible on dark theme
- Specialist node handles remain plugin-colored (unchanged)

**Plugin Sidebar — Packs Collapsed by Default**
- All plugin/specialist packs start collapsed on every launch (was: all expanded)
- Initial `collapsed` state populated from `PLUGIN_PACKS` array in useState initializer
- Search still auto-expands matching packs so results remain visible

### Specialist System Prompts & Edge Interactions (2026-03-13)

**System Prompts — All 80 Specialist Plugins (41 Phase 2 + 39 Original)**
- Added domain-expert `systemPrompt` to all 41 Phase 2 plugins (ContentPack, SocialPack, AgencyPack, MediaPack, CreatorPack)
- Added domain-expert `systemPrompt` to all 39 original plugins (DevPack, GrowthPack, OpsPack, BuildPack)
- Each prompt: role declaration, structured output format, 2-3 behavioral rules (150-250 words)
- Added `systemPrompt` as optional field to `PluginManifestSchema` Zod type
- 19 connector plugins intentionally excluded (pass-through, no LLM execution)
- **All 80/80 specialist plugins now have production-quality system prompts**

**Edge Interactions**
- Self-connection block: `isValidConnection` prop + store guard prevents wiring a node's output back to its own input
- Right-click context menu on edges: "Remove connection" with red text, hover highlight, auto-close on outside click / Escape / pane click / node drag
- Drag-to-reconnect: `reconnectRadius={20}` + `onReconnect` using `reconnectEdge` from `@xyflow/react`
- Delete key already wired (`Backspace` / `Delete`)

### Phase 2 Packs, Connectors & Templates (2026-03-13)

**Pack Expansion (5 → 9 packs, 45 → 80 specialist plugins)**
- Added ContentPack (10 plugins): ad-copywriter, blog-writer, article-writer, email-copywriter, newsletter-writer, landing-page-copy, seo-writer, script-writer, press-release, case-study-writer
- Added SocialPack (8 plugins): instagram-copy, linkedin-copy, twitter-copy, tiktok-scripts, youtube-copy, content-calendar, community-manager, hashtag-strategist
- Added AgencyPack (8 plugins): brief-interpreter, campaign-planner, brand-strategist, client-report-writer, creative-director, pitch-deck-writer, media-buyer, brand-voice-keeper
- Added MediaPack (8 plugins): magazine-editor, editorial-planner, fact-checker, headline-writer, caption-writer, layout-briefer, subeditor, interview-prep
- Added CreatorPack (7 plugins): youtube-scripts, podcast-show-notes, video-hook-writer, thumbnail-concept, channel-strategy, sponsorship-pitch, merch-copy
- Created 41 `plugin.json` files with icons, colors, categories, and skill lists
- Added 5 new categories to `PLUGIN_CATEGORIES` Zod enum: content, social, agency, media, creator

**Social Connectors (5 new — 13 → 19 connectors)**
- Twitter connector: post_tweet, create_thread, schedule_tweet, get_analytics (API v2)
- LinkedIn connector: create_post, share_article, schedule_post, get_analytics (API v2)
- Instagram connector: create_post, create_carousel, schedule_post, get_insights (Graph API)
- YouTube connector: upload_video, update_metadata, get_analytics, add_to_playlist (Data API v3)
- Facebook Pages connector: create_post, schedule_post, share_link, get_page_insights (Graph API)
- Created `socialApiCall` wrapper with rate limit (429), token expiry (401), and permission (403) error handling
- Created 5 connector `plugin.json` files + metadata in `advanced-settings-dialog.tsx` + icons in `connectors-panel.tsx`

**Custom Skills (10 new)**
- AgencyPack: client-first-framing, campaign-measurement, brand-guardian, media-mix-optimizer
- MediaPack: inverted-pyramid, headline-formula, fact-check-protocol
- CreatorPack: retention-hooks, platform-algorithm, monetisation-layer

**Templates (Phase 2 — 6 → 11 templates)**
- Updated 6 original templates with connector end nodes and systemPrompts:
  - code-review-pipeline → GitHub (with 'Only if findings exist' filter)
  - support-triage-responder → Slack ('Post resolution summary to support channel')
  - sales-intelligence-daily → Gmail ('Email compiled brief to sales team')
  - content-to-publish-pipeline → Webhook ('POST final content to CMS webhook')
  - contract-intake-review → Gmail ('Notify legal team with risk summary', RED-only filter)
  - product-launch-readiness → Slack ('Notify #product channel — launch readiness complete')
- Added 5 new Phase 2 templates:
  - ad-campaign-pipeline: ad-copywriter → marketing → Gmail
  - newsletter-production: newsletter-writer → seo-writer → marketing → Mailchimp
  - blog-to-social-distribution: blog-writer → fan-out (LinkedIn/Twitter/Instagram) → Gmail
  - press-release-pipeline: press-release → marketing → sales → Gmail draft
  - ecommerce-email-flows: email-copywriter → fan-out (marketing/email-copywriter) → Klaviyo

**Sidebar & API Fixes**
- Added 27 Lucide icon imports + ICON_MAP entries in `plugin-library.tsx` (pack and plugin icons)
- Added social category and icons to `connectors-panel.tsx`
- Fixed `/api/plugins` route: added `export const dynamic = 'force-dynamic'` to prevent stale static pre-rendering — Next.js was caching the response at build time and Vercel CDN served stale JSON

### README & Project Assets (2026-03-13)

**Documentation**
- Added professional `README.md` with hero SVG, shield badges, feature sections, quick start, env var table, tech stack, roadmap
- Created `assets/modular9-workflow.svg` — animated workflow diagram showing 4-node pipeline with data pulse animations, per-node color coding, and token badges

### Output Tab Accordion (2026-03-13)

**Per-Node Accordion**
- Replaced flat text wall in Output tab with per-node accordion — one collapsible row per executed node in execution order
- Each accordion header shows: plugin color dot, node name, execution time badge (e.g. "24.4s"), token count badge (e.g. "1.3k tok"), status indicator (green/red/blue/gray), chevron
- Expanded content: rendered markdown (or artifacts iframe for HTML nodes), per-node "Copy" button top-right, token breakdown footer (Prompt / Completion / Total)
- Last non-trigger node auto-expanded by default, all others collapsed
- Trigger node shown as first row with "trigger" label — non-expandable (no LLM output)
- Streaming nodes get blue pulsing border and monospace output with animated cursor
- Error nodes display red border with error message

### First-Time Onboarding Modal (2026-03-13)

**Onboarding Flow**
- Added onboarding modal shown once on first canvas visit (localStorage key `modular9-onboarded`)
- 3 starting options: "Build with AI" (opens Composer), "Load a template" (opens Templates sidebar tab), "Start from scratch" (blank canvas)
- "Build with AI" card subtly accent-highlighted with primary border/background tint
- ESC key = "Start from scratch" behavior
- Dark modal, centered, max-w-lg, cards side-by-side on md+ / stacked on mobile
- Created `src/components/canvas/onboarding-modal.tsx` with `shouldShowOnboarding()` and `markOnboarded()` exports

### Trigger Input & File Attachment (2026-03-12)

**Chat Trigger Enhancements**
- Added paperclip file attachment to `ChatTriggerInput` — accepts PDF, TXT, MD, DOCX (5 MB max)
- Client-side text extraction: `pdfjs-dist` for PDF, `FileReader` for text formats, basic XML parser for DOCX
- Created `src/lib/extract-file-text.ts` — browser-only extraction utility with dynamic `pdfjs-dist` import
- Collapsible "Paste document text" textarea below chat input for raw text pasting
- Combined document + message payload uses delimited format: `---DOCUMENT: filename---` / `---END DOCUMENT---`

**Trigger Payload Flow Fix**
- `/api/executions` now accepts optional `payload` string field — Run button sends attached content as trigger input
- `/api/chat` sends message as plain string payload (was `{ chatMessage }` object wrapper causing double-serialization)
- Inline executor and Docker worker use string payloads directly instead of `JSON.stringify()` — fixes "first node — no input" display bug
- Trigger payload correctly flows through filteredInputs to first specialist node
- Toolbar lifts trigger payload state so both ChatTrigger and Run button share attached content

### Connectors Tab (2026-03-12)

**Right Drawer — Connectors Tab**
- Added 4th "Connectors" tab to right-hand `LivePreviewDrawer` (was: Output | Summary | Code)
- Created `src/components/canvas/connectors-panel.tsx` — standalone panel with search, category grouping, drag-to-canvas, click-to-add
- 6 connector categories: Communication (Slack), Project Management (GitHub, Notion), CRM & Support (HubSpot, Zendesk), Storage (Google Drive), Automation (Zapier), Knowledge (Knowledge Base)
- Connector cards use same `application/modular9-plugin` drag MIME type — existing canvas drop handler works unchanged
- Click "+" button adds connector node at viewport center via `onAddPlugin` callback chain (drawer → shell → addNode)

**Sidebar Pack Cleanup**
- Removed 8 connector IDs from sidebar packs (GrowthPack: -3, OpsPack: -2, BuildPack: -3)
- Added `CONNECTOR_IDS` export to `packs.ts` — 8 connector plugin IDs for Connectors tab
- Sidebar footer updated: "N plugins · 4 packs · 8 connectors"

### Knowledge Base Node (2026-03-12)

**pgvector RAG Pipeline**
- New `knowledge_bases` and `knowledge_chunks` DB tables with `vector(1536)` column (custom drizzle type)
- NVIDIA NIM embedding: `nvidia/nv-embedqa-e5-v5` via `POST https://integrate.api.nvidia.com/v1/embeddings`
- `src/lib/knowledge-base/chunker.ts` — 512-token chunks with 50-token overlap
- `src/lib/knowledge-base/embeddings.ts` — batch embed via NIM API
- `src/lib/knowledge-base/retriever.ts` — pgvector cosine similarity search via `<=>` operator

**Knowledge Base APIs**
- `POST /api/knowledge-base/ingest` — multipart file upload → chunk → embed → store in batches of 100
- `GET/POST /api/knowledge-base` — list/create knowledge bases
- `GET/DELETE /api/knowledge-base/[id]` — single KB CRUD

**Execution Integration**
- KB bypass in both inline-executor and Docker worker — detects `knowledge-base` pluginId, skips LLM, runs RAG retrieval
- Advanced Settings dialog: KB selector/creator, file upload, retrieval config (topK, threshold, contextPosition)
- `specialist-node.tsx` passes `kbConfig` to advanced settings

### Vercel Execution Engine (2026-03-12)

**Inline Executor for Serverless**
- Created `src/lib/execution/inline-executor.ts` — full DAG traversal running inside API route via Next.js `after()`, bypassing BullMQ which requires a standalone worker process unavailable on Vercel
- Dual execution paths: Vercel uses inline executor, Docker self-host uses BullMQ worker — auto-detected via `VERCEL` env var
- `maxDuration = 300` set on execution API route for Vercel serverless function limits

**Upstash Redis List Polling (replacing EventEmitter)**
- Replaced in-memory EventEmitter with Upstash Redis Lists (`RPUSH`/`LRANGE`) via `@upstash/redis` — works across separate Vercel function instances where shared memory is impossible
- Inline executor pushes events with `RPUSH run:{runId}:events`, SSE stream polls with `LRANGE` every 500ms
- List auto-expires via `EXPIRE` with 300s TTL — no manual cleanup needed
- Deprecated `execution-emitter.ts` (EventEmitter approach failed: executor and SSE stream run in separate Vercel instances)

**SSE Stream Hardening**
- Dual-path SSE source in `stream/route.ts`: Upstash LRANGE polling on Vercel, Redis pub/sub on Docker
- SSE stream closes within 100ms of terminal events (run:complete, run:error, run:cancelled)
- 10-minute safety timeout prevents zombie connections

**Plugin Manifest Generation**
- Generated `plugin.json` for all 39 plugins (all were missing) — registry now loads every plugin without ENOENT errors
- Graceful fallback in `agent-runner.ts`: missing skill files produce a generic prompt instead of crashing the entire run

**Model & Error Resilience**
- Default model fallback chain: `node.selectedModel` → user's DB default → hardcoded `meta/llama-3.3-70b-instruct`
- Added `console.error` at node-level and run-level catch blocks in inline-executor for Vercel log visibility
- Chat trigger shows "Save this workflow first to use chat trigger" for unsaved template workflows
- First specialist node logs actual prompt sent to LLM instead of null (execution monitor shows input)

**UI Polish**
- Renamed right-panel "App" tab to "Output"
- Agent response bubble auto-dismisses after 3 seconds (manual × close still works)

### Composer View — AI Agent Entry Point (2026-03-12)

**Composer UI**
- New fullscreen "Composer" view as default landing for users with zero saved workflows
- Bold headline: "Describe a workflow. Watch it build itself." with subtext
- Large text input with auto-resize and Enter-to-submit
- 6 clickable example prompts covering PR review, support triage, sales research, legal monitoring, equity research, and product-to-GTM
- Click example → auto-submit to agent immediately
- "Start with blank canvas →" subtle text link for advanced users

**Navigation Integration**
- "Composer" button added to top nav bar (Sparkles icon + label)
- "Composer" nav item added as first sidebar entry
- Works from any page: dispatches custom event when on canvas, navigates with `?view=composer` param from other pages
- All copy lives in `src/lib/composer/constants.ts` — editable without touching component code

**Canvas Integration**
- Server-side workflow count gating in canvas page (calls `getUserWorkflows()`)
- Smooth client-side transition from Composer to canvas (no page reload)
- Pending prompt auto-submitted to AgentChatInput 600ms after canvas mounts
- Agent builds workflow in real-time on the canvas after transition
- Existing users with saved workflows bypass Composer entirely

### Plugin Packs Model (2026-03-12)

**Packs System**
- Reorganized 45 plugins from 6 flat categories into 5 named packs: DevPack (15), GrowthPack (5), FinancePack (7), OpsPack (7), BuildPack (11)
- Created `src/lib/plugins/packs.ts` — single source of truth for pack config (id, label, icon, color, pluginIds)
- Pack config is a constants file, not hardcoded in JSX — easy to edit pack assignments without touching UI
- Includes `PLUGIN_TO_PACK` and `PACK_BY_ID` lookup maps for consumers

**Sidebar Pack Display**
- Plugin library sidebar renders 5 collapsible packs as top-level groupings
- Each pack header has accent-colored icon, label, count badge with tinted background, divider line, and chevron
- Click pack name to expand/collapse plugin list within it
- Search auto-expands all packs so results are always visible
- Footer shows "45 plugins · 5 packs · Drag onto canvas to add"

**Specialist Node Dropdown**
- Plugin selector dropdown groups by pack with separators and labels (replaces category grouping)

### Plugin UX & Documentation (2026-03-12)

**Specialist Node Skill Tab**
- Cleared built-in skill list from Skill tab dropdown — built-in skills auto-load during execution, no manual selection needed
- Skill tab now shows "Custom skills — coming soon" dashed placeholder, aligned with Advanced Settings custom skills section
- Removed unused `handleSkillChange` handler

**Documentation**
- Created `docs/plugins/PLUGIN_FORMAT.md` — comprehensive reference for Anthropic plugin format, Modular9 extensions, implementation status, and marketplace implications

### Vercel Production Deployment (2026-03-11)

**Cloud Infrastructure**
- Linked project to new Vercel account (`huboneintelligence-2022s-projects`)
- Provisioned Neon Postgres (free tier, US East) via Vercel Storage integration
- Provisioned Upstash Redis (free tier) via Vercel KV integration
- Ran Drizzle migrations against hosted Neon database — all tables created
- Configured 10 environment variables (DATABASE_URL, AUTH_SECRET, AUTH_URL, ENCRYPTION_KEY, REDIS_URL, OAuth credentials)

**Deployment Verification**
- `/api/health` returns `db: ok`, `redis: ok` (worker expected offline on Vercel — BullMQ is for self-host)
- Workflow save/load confirmed working on production
- Live at `https://modular9-modular-nine.vercel.app`

### Plugin Marketplace Expansion (2026-03-11)

**Financial Services Plugins (7 new — from `anthropics/financial-services-plugins`)**
- Financial Analysis: 11 skills (DCF, comps, LBO, 3-statement, competitive analysis), 8 commands, 11 MCP connectors (Daloopa, Morningstar, S&P Global, FactSet, Moody's, Aiera, LSEG, PitchBook, Chronograph, Egnyte, MT Newswires)
- Investment Banking: 9 skills (CIM builder, merger model, buyer list, deal tracker), 7 commands
- Equity Research: 9 skills (earnings analysis, initiating coverage, thesis tracker), 9 commands
- Private Equity: 9 skills (DD checklist, IC memo, returns analysis, portfolio monitoring), 9 commands
- Wealth Management: 6 skills (financial plan, portfolio rebalance, tax-loss harvesting), 6 commands
- LSEG: 8 skills (bond analysis, FX carry, options vol, macro rates), 8 commands
- S&P Global: 3 skills (tearsheet, earnings preview, funding digest)

**Community Plugins (25 new — from `ComposioHQ/awesome-claude-plugins`)**
- Frontend & Design (6): Frontend Design (Anthropic), Artifacts Builder, Theme Factory, Canvas Design, Senior Frontend, Frontend Developer
- Code & Quality (9): Commit Helper, Create PR, PR Review, Changelog Generator, Ship (v3.7.2), Code Review, Test Writer, Debugger, Bug Fix
- Backend & DevOps (7): Backend Architect, MCP Builder, Agent SDK Dev, Performance Optimizer (v3.7.2), Project Auditor (v3.7.2), Documentation Generator, Security Guidance (Anthropic)
- Integrations (3): Connect Apps (500+ apps via Composio), Developer Growth, Skill Bus

**Plugin Category System**
- Added `category` field to `Modular9ExtensionsSchema` and `PluginManifestSchema`
- 6 categories: Knowledge Work, Financial Services, Frontend & Design, Code & Quality, Backend & DevOps, Integrations
- `PLUGIN_CATEGORIES` and `CATEGORY_LABELS` constants for type-safe category handling

**Sidebar Grouped Display**
- `plugin-library.tsx`: Plugins now grouped by category with dividers, headings, and plugin counts
- Category headers: uppercase tracking text with count badge and subtle divider line
- Shows "45 plugins" count at bottom
- 30+ new Lucide icons added to ICON_MAP for all new plugins
- Category headers hidden when search results are in a single category

### Anthropic Plugin Format Alignment (2026-03-11)

**Plugin Architecture Migration**
- Migrated all 13 plugins from legacy `plugin.json` to Anthropic-aligned 3-file manifest: `.claude-plugin/plugin.json` + `modular9.json` + `.mcp.json`
- Converted 65 skills from flat `skills/*.md` to directory format `skills/*/SKILL.md` (matching Anthropic knowledge-work-plugins repo)
- Added `commands/*.md` command system — marketing plugin has 4 commands (draft-content, brand-review, campaign-plan, seo-audit)

**Plugin System Updates**
- `src/types/plugin.ts`: Added `ClaudePluginSchema`, `Modular9ExtensionsSchema`, `McpConfigSchema`, `CommandDefinitionSchema` sub-schemas
- `src/lib/plugins/registry.ts`: Complete rewrite — dual-format loader (new + legacy), auto-discovery for skills and commands, `loadAllSkillsContent()` for combined skill loading
- `src/lib/execution/agent-runner.ts`: `selectedSkill: null` now loads ALL skills combined (Anthropic auto-activation behaviour)
- `src/components/canvas/nodes/specialist-node.tsx`: Skill tab repurposed for future custom skill additions, default placeholder shows "All skills (default)"
- `src/actions/agent.ts`: Agent no longer requires `selectedSkill` — plugins come fully loaded

**MCP Config Files**
- Marketing: Google Analytics connector
- Data Analyst: PostgreSQL connector
- Productivity: Linear + Notion connectors
- Sales: HubSpot connector

### Plugin Audit & Cleanup (2026-03-11)

**Documentation**
- Created `docs/plugins/PLUGIN-SKILLS.md` — deep analysis of all plugins: architecture, execution flow, every skill's capabilities, knowledge domains, and MCP integrations

**Removed**
- Removed Bio Research plugin (5 skills: instrument-data-to-allotrope, nextflow-development, scientific-problem-selection, scvi-tools, single-cell-rna-qc) — too specialized for general-purpose platform
- Plugin count: 14 → 13 plugins, 70 → 65 skills

### AI Agent Chat System & Canvas Stability (2026-03-04)

**AI Agent Backend**
- **AI-Powered Workflow Builder**: Created `src/actions/agent.ts` server action using `meta/llama-3.3-70b-instruct` (via NVIDIA NIM) to build and modify workflows from natural language.
- **Precision Routing**: Implemented direct `fetch` calls for NVIDIA NIM in the LLM gateway to ensure 100% compatibility and bypass AI SDK URL construction conflicts.
- **Context Optimization**: Reduced server action overhead by sending plugin manifests instead of full code, preventing Vercel timeouts.
- **Robust Error Parsing**: Added detailed technical error reporting for NVIDIA NIM, capturing full API response bodies for debugging.

**Canvas & UI Enhancements**
- **Trigger Nodes**: Added a visual `TriggerNode` component for workflow entry points (Chat, Cron, Webhook) and registered it in `nodeTypes`.
- **Intelligent Layout**: Implemented an auto-layout engine for the agent that builds linear, multi-row workflows with smart spacing.
- **Markdown Summary**: Added a "Summary" tab to the Live Preview drawer with a styled `ReactMarkdown` renderer to display agent reasoning.
- **Responsive Agent UI**: Centered the agent chat input relative to the visible canvas area, accounting for sidebars and the right drawer.
- **Stability Hardening**: 
  - Added node and edge sanitizers to prevent client-side crashes from malformed AI output.
  - Hardened the `SpecialistNode` component with defensive checks for nested data.
  - Implemented buffered UI updates to prevent React Flow hydration loops.

**Platform & Settings**
- **Default Model Persistence**: Updated DB schema and implemented a "silent migration" to force NVIDIA Llama 3.3 70B as the global default model.
- **Build Optimization**: Resolved multiple Vercel build failures related to OpenAI provider settings and strict TypeScript checks.
- **BYOK Expansion**: Updated settings to support all NVIDIA NIM reasoning models.

### Post-Milestone 1 Fixes & Enhancements (2026-03-02)

**Specialist Node UI Overhaul**
- Content editor dialog (`<>` button): modal with monospace textarea for adding JSON payloads or descriptive context to a node
- Advanced settings dialog (gear icon): look-ahead toggle + instruction, LLM parameters (temperature slider 0-2, max tokens, system prompt), placeholder sections for custom skills and community skills
- Node card width reduced from w-64 (256px) to w-52 (208px) for a cleaner canvas layout
- Removed colored border/ring status effects (green/blue/red borders) from node cards — execution status conveyed via header status dot only
- Look-ahead indicator bars (3px × 6px) on card outline: top-right (outgoing), bottom-left (incoming) — dim red when connected, flashing red with glow when filter is active
- Advanced settings syncs `filterEnabled`/`filterInstruction` to all outgoing edges on save
- Extended `SpecialistNodeData` with `customPayload` and `advancedSettings` fields (stored in workflow JSONB, no DB migration needed)

**Canvas UX**
- Chat trigger input widened with `min-w-[340px]` so full placeholder text is visible (was `max-w-[320px]`)
- "Drag a plugin from the library to start" empty canvas text centered to canvas with sidebar-aware offset (`pl-72` when sidebar is open)

**Plugin Library Expansion (4 → 14 plugins, 18 → 70 skills)** *(Bio Research later removed — see 2026-03-11)*
- Added 10 new plugins based on Anthropic knowledge-work-plugins reference:
  - Customer Support (5 skills): ticket triage, response drafting, customer research, escalation, knowledge base articles
  - Design (6 skills): user research, design handoff, design critique, design system management, accessibility review, UX writing
  - Engineering (6 skills): documentation, incident response, code review, tech debt, testing strategy, system design
  - Enterprise Search (3 skills): search, digest, knowledge synthesis
  - Finance (6 skills): reconciliation, journal entry, close management, financial statements, audit support, variance analysis
  - Human Resources (6 skills): recruiting pipeline, employee handbook, org planning, compensation benchmarking, people analytics, interview prep
  - Legal (6 skills): contract review, canned responses, compliance, NDA triage, legal risk assessment, meeting briefing
  - Operations (6 skills): process optimization, change management, resource planning, compliance tracking, risk assessment, vendor management
  - Product Management (6 skills): metrics tracking, stakeholder comms, roadmap management, competitive analysis, user research synthesis, feature spec
- Each plugin has `plugin.json` manifest, skill `.md` files with YAML frontmatter + system prompts
- Expanded plugin library icon mappings for all 14 plugins (16 Lucide icons)

**New UI Primitives**
- `src/components/ui/textarea.tsx` — shadcn/ui Textarea component
- `src/components/ui/slider.tsx` — Radix UI Slider component (for temperature control)

## Milestone 1: Core Platform — Week 1 (Feb 24 – Mar 1, 2026)

### Post-Phase Improvements (2026-03-01)

**NVIDIA NIM Provider**
- Added NVIDIA NIM as a third LLM provider via OpenAI-compatible `/chat/completions` endpoint
- Model routing: `nvidia/`, `deepseek`, `meta/`, `mistralai/`, `qwen/` prefixes → NVIDIA NIM
- 6 NVIDIA models in specialist node selector: DeepSeek R1, Nemotron Ultra 253B, Llama 3.3 70B, Mistral Large 2, Qwen 2.5 72B, Nemotron 70B
- Uses `.chat()` explicitly to avoid AI SDK v6 Responses API incompatibility
- Added all 6 NVIDIA NIM models to Default Model selector on Settings page

**Look-Ahead Filter**
- Renamed `resolveCheapestModel` → `resolveFilterModel` with NVIDIA first priority (free tier)
- Provider priority order: NVIDIA → OpenAI → Anthropic (NVIDIA models are free)

**Execution Bug Fixes**
- Fixed cancel flow: error normalizer, worker `run:cancelled` event, SSE listener, monitor state
- Fixed SSE race condition: DB catch-up check after Redis subscription for fast-completing jobs
- Fixed execution monitor state: separate `runActive` flag prevents premature state reset
- Added 2-second cancel key polling interval for mid-LLM-call abort
- Fixed AlertDialog stop button preventing premature dialog close

**Canvas UX**
- Capped `fitView` maxZoom at 0.8 with 30% padding for comfortable default zoom
- Replaced `react-resizable-panels` with custom drag-to-resize for execution monitor (pointer events + `setPointerCapture`)
- Widened chat trigger input from 220px to 320px so hint text is fully visible

**Platform Shell**
- Collapsible left sidebar: collapsed with icons by default (w-12), expanded with labels (w-48)
- Tooltip hints on hover when sidebar is collapsed
- Sidebar Plugin Library and Workflows buttons dispatch custom events when already on canvas page
- Canvas sidebar responds to custom events for cross-component tab switching

**Settings UX**
- Visual "Saved" confirmation flash (green check icon, 3s timeout) on API key save and default model change

### Phase 6: Launch Hardening and Validation (2026-03-01)

**Security and Performance Audits**
- Combined audit report covering security, performance, and launch readiness

### Phase 5: Docker Self-Host Packaging and Deployment (2026-03-01)

**Self-Host Infrastructure**
- Production 3-stage Dockerfile with Next.js standalone output (minimal image)
- `docker-compose.self-host.yml` with 7 services: Traefik, app, worker, postgres, redis, migrate, backup
- Traefik v3.3 reverse proxy with automatic Let's Encrypt HTTPS (ACME TLS challenge)
- Only ports 80/443 exposed; all other services on internal Docker network
- `setup.sh` bootstrap script generates crypto-grade secrets (openssl rand)
- `.env.self-host.example` template with documented variables

**Runtime Safety**
- Startup guard (`assertSecureSecrets`) blocks boot with default/insecure secrets in self-host mode
- `/api/health` endpoint with parallel DB, Redis, and worker heartbeat checks
- Worker heartbeat every 30s via Redis key for health monitoring
- Version check system with dismissable update banner (self-host only)

**First-Run Setup**
- Gated `/setup` page locks app until admin account is created (self-host mode)
- Health indicator polling (DB/Redis/Worker status with green/red indicators)
- Middleware-based redirect — SaaS deployments unaffected (zero overhead)

**Workflow Portability**
- Export workflow as self-contained JSON (v1 schema: name + canvas, no credentials or user IDs)
- Import workflow from JSON with "(imported)" suffix
- Export/Import buttons in canvas toolbar

**Backup**
- Built-in pg_dump backup sidecar (`prodrigestivill/postgres-backup-local`)
- Configurable retention: daily (7 days), weekly (4 weeks), monthly (6 months)

### Phase 4: AI Look-Ahead System (2026-03-01)

- LLM-powered inter-node filter with token ceiling and Redis caching
- Custom React Flow edge (`LookAheadEdge`) with filter status visualization
- Edge filter popover for configuring look-ahead behavior per connection
- `EdgeFilterCard` in execution monitor timeline showing filter activity
- Per-edge token cost visibility in execution monitor
- UAT passed 10/10 tests — Phase 4 verified complete

### Phase 3: Execution Engine, LLM Gateway, and Triggers (2026-02-28)

- BullMQ-backed DAG execution worker with topological sort
- Unified LLM gateway (Vercel AI SDK) with BYOK key resolution and streaming
- SSE-streamed execution monitor with real-time node status updates
- Manual Run/Stop from canvas toolbar with graceful cancellation via Redis
- Cron trigger with BullMQ job schedulers (idempotent upsert)
- Webhook trigger with HMAC-SHA256 signature verification
- Chat trigger with Fuse.js fuzzy workflow matching
- Triggers popover UI for managing cron/webhook per workflow

### Phase 2: Canvas, Plugin System, and Workflow Manager (2026-02-27)

- Visual canvas with React Flow (XYFlow) and Zustand state management
- Plugin registry with 4 MVP specialist plugins (Marketing, Sales, Productivity, Data Analyst)
- Custom specialist node with Plugin/Skill/Model configuration tabs
- Plugin library sidebar with search and drag-to-canvas
- Workflow save/load/duplicate/delete/rename via server actions
- Workflow list sidebar with create/open/manage

### Phase 1: Foundation (2026-02-26)

- Next.js 15 with Tailwind v4 dark theme (OKLCH tokens) and shadcn/ui
- Drizzle ORM with PostgreSQL schema (users, workflows, credentials, execution history)
- Docker Compose dev environment with auto-migrations
- Auth.js v5 with Credentials, Google, and GitHub providers
- AES-256-GCM encrypted BYOK credential storage
- Platform shell with sidebar, top bar, and `/settings` page
