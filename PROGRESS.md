# Progress: Vulpin Modular

## Milestone 1: Core Platform (Week 1) — COMPLETE

**Timeline**: Feb 24 – Mar 1, 2026 (7 days)
**Phases**: 6/6 complete, 31/31 plans executed, UAT passed

| Phase | Status | Completed |
|-------|--------|-----------|
| 1. Foundation | Complete | 2026-02-26 |
| 2. Canvas, Plugin System, and Workflow Manager | Complete | 2026-02-27 |
| 3. Execution Engine, LLM Gateway, and Triggers | Complete | 2026-03-01 |
| 4. AI Look-Ahead System | Complete | 2026-03-01 |
| 5. Docker Self-Host Packaging and Deployment | Complete | 2026-03-01 |
| 6. Launch Hardening and Validation | Complete | 2026-03-01 |

## Post-Milestone 1 Fixes & Enhancements (2026-03-02)

### Specialist Node UI Overhaul
- Content editor dialog (`<>` button): modal with monospace textarea for JSON payloads / context
- Advanced settings dialog (gear icon): look-ahead config, LLM parameters (temperature, max tokens, system prompt), placeholder sections for custom skills and community skills
- Node card width reduced from 256px to 208px for cleaner canvas layout
- Removed colored border/ring status effects from cards — status conveyed via header dot only
- Look-ahead indicator bars (3px × 6px) on card outline: top-right (outgoing), bottom-left (incoming) — dim red when connected, flashing red when filter is active
- Advanced settings syncs look-ahead toggle/instruction to all outgoing edges on save

### Canvas UX
- Chat trigger input widened with `min-w-[340px]` so full placeholder text is visible
- "Drag a plugin from the library to start" text centered to canvas (sidebar-aware offset)

### Plugin Library Expansion
- Expanded from 4 MVP plugins to **14 full plugins** with **70 skills** total
- 10 new plugins from Anthropic knowledge-work-plugins reference: Bio Research, Customer Support, Design, Engineering, Enterprise Search, Finance, Human Resources, Legal, Operations, Product Management
- Each plugin has full `plugin.json` manifest and skill `.md` files with YAML frontmatter + system prompts
- Plugin library icon mappings expanded to cover all 14 plugins

### New UI Primitives
- `textarea.tsx` — shadcn/ui Textarea component
- `slider.tsx` — Radix UI Slider component (used for temperature control)

## What's Built

### Core Platform
- Next.js 15 + Tailwind v4 dark theme (OKLCH tokens) + shadcn/ui
- Auth.js v5 (Credentials, Google, GitHub)
- PostgreSQL via Drizzle ORM with Docker Compose dev environment
- AES-256-GCM encrypted BYOK credential storage
- Collapsible sidebar with icon-only mode (collapsed by default)
- Google OAuth working on Vercel production deployment

### Canvas & Plugins
- Visual canvas with React Flow (XYFlow) + Zustand state management
- 14 specialist plugins with 70 skills covering knowledge work domains
- Custom specialist node with Plugin/Skill/Model configuration tabs
- Content editor dialog and advanced settings dialog per node
- Look-ahead indicator dots on nodes (outgoing top-right, incoming bottom-left)
- Plugin library sidebar with search and drag-to-canvas
- Workflow CRUD (save/load/duplicate/delete/rename)

### Execution Engine
- BullMQ-backed DAG execution worker with topological sort
- Unified LLM gateway (Vercel AI SDK) supporting OpenAI, Anthropic, NVIDIA NIM
- SSE-streamed execution monitor with real-time node status
- Custom drag-to-resize execution monitor panel
- Manual Run/Stop with graceful cancellation via Redis
- Cron trigger (BullMQ job schedulers), Webhook trigger (HMAC-SHA256), Chat trigger (Fuse.js fuzzy match)

### AI Look-Ahead System
- LLM-powered inter-node filter with token ceiling (8K) and SHA-256 Redis caching
- Custom React Flow edge (`LookAheadEdge`) with funnel icon badge
- Edge filter popover with auto-enable on typing
- `EdgeFilterCard` in execution monitor with side-by-side diff view
- Per-edge token cost and combined header display
- NVIDIA-first filter model priority (free tier)
- Node-level look-ahead config via advanced settings dialog

### Self-Host & Deployment
- Production 3-stage Dockerfile with Next.js standalone output
- Docker Compose with Traefik v3.3 auto HTTPS, 7 services
- Startup secret guard, `/api/health` endpoint, worker heartbeat
- First-run `/setup` page gated by middleware
- Workflow JSON export/import for cross-deployment portability
- pg_dump backup sidecar with configurable retention

### Launch Hardening
- Security audit: webhook HMAC verification, HTTP headers, path traversal protection
- Performance profiling: canvas stress test, k6 API latency scripts
- Automated security test suite (SC-01 through SC-05)
- Combined audit report and launch checklist

### Deployments
- **Vercel**: https://vulpin-modular.vercel.app (UI only — no worker for execution)
- **Localhost Docker**: Full stack with BullMQ worker for workflow execution

## Known Gaps for Milestone 2

- Gemini and OpenRouter LLM gateway support (user has keys saved but gateway doesn't route them)
- Filter card shows node IDs instead of human-readable names
- Vercel deployment has no execution capability (no BullMQ worker)
- Custom/community plugin system (placeholders in advanced settings, not yet functional)

---
*Last updated: 2026-03-02*
