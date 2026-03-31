# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-02-24)

**Core value:** Users can build sophisticated multi-agent AI workflows by wiring together specialist nodes on a visual canvas — each node is a complete AI agent with domain skills, commands, and tool connections — without touching code.
**Current focus:** Phase 6 — Launch Hardening and Validation (executing)

## Current Position

Phase: 6 of 6 (Launch Hardening and Validation)
Plan: 4 of 4 in current phase (06-01, 06-02, 06-03, 06-04 complete — awaiting human sign-off on SC-02 canvas profiling)
Status: Checkpoint — Phase 6 Task 1 complete; audit report and launch checklist created; awaiting human verification of SC-02 (React DevTools Profiler) and LAUNCH-CHECKLIST.md sign-off
Last activity: 2026-03-01 — Completed 06-04: combined audit report (249 lines), LAUNCH-CHECKLIST.md at project root, 66/66 tests pass, build succeeds

Progress: [███████████████] 98%

## Performance Metrics

**Velocity:**
- Total plans completed: 12
- Average duration: 5.9 minutes
- Total execution time: 1.18 hours

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| 01-foundation | 6 | 42 min | 7.0 min |
| 02-canvas-plugin-system | 5 | 27 min | 5.4 min |
| 03-execution-engine-llm-gateway-and-triggers | 5 | 33 min | 6.6 min |

**Recent Trend:**
- Last 5 plans: 03-05 (12 min), 03-04 (3 min), 03-03 (5 min), 03-02 (8 min), 03-01 (5 min)
- Trend: Stable — UI-heavy plans take slightly longer than API plans

*Updated after each plan completion*
| Phase 03-execution-engine-llm-gateway-and-triggers P05 | 12 | 2 tasks | 6 files |
| Phase 03-execution-engine-llm-gateway-and-triggers P04 | 3 | 2 tasks | 4 files |
| Phase 03-execution-engine-llm-gateway-and-triggers P03 | 5 | 2 tasks | 3 files |
| Phase 03-execution-engine-llm-gateway-and-triggers P02 | 8 | 1 task | 1 file |
| Phase 03-execution-engine-llm-gateway-and-triggers P01 | 5 | 2 tasks | 9 files |
| Phase 02-canvas-plugin-system P05 | 15 | 3 tasks | 7 files |
| Phase 02-canvas-plugin-system P04 | 3 | 2 tasks | 3 files |
| Phase 02-canvas-plugin-system P02 | 2 | 2 tasks | 7 files |
| Phase 02-canvas-plugin-system P01 | 7 | 2 tasks | 23 files |
| Phase 03-execution-engine-llm-gateway-and-triggers P06 | 10 | 2 tasks | 7 files |
| Phase 03-execution-engine-llm-gateway-and-triggers P07 | 7 | 2 tasks | 8 files |
| Phase 04-ai-look-ahead-system P01 | 4 | 2 tasks | 5 files |
| Phase 04-ai-look-ahead-system P02 | 2 | 2 tasks | 4 files |
| Phase 04-ai-look-ahead-system P03 | 3 | 2 tasks | 3 files |
| Phase 05-docker-self-host-packaging-and-deployment P01 | 2 | 2 tasks | 7 files |
| Phase 05-docker-self-host-packaging-and-deployment P03 | 5 | 2 tasks | 9 files |
| Phase 05-docker-self-host-packaging-and-deployment P04 | 0 | 0 tasks | 0 files |
| Phase 06-launch-hardening-and-validation P01 | 9 | 2 tasks | 17 files |
| Phase 06-launch-hardening-and-validation P02 | 2 | 2 tasks | 3 files |
| Phase 06-launch-hardening-and-validation P03 | 6 | 2 tasks | 9 files |
| Phase 06-launch-hardening-and-validation P04 | 5 | 1 tasks | 2 files |

## Accumulated Context

### Decisions

Decisions are logged in PROJECT.md Key Decisions table.
Recent decisions affecting current work:

- [Init]: Nodes are full AI specialists, not simple operations (core differentiator from n8n)
- [Init]: BYOK model selection — avoids provider lock-in, users bring own API keys
- [Init]: Hybrid execution — AI for reasoning/decisions, deterministic code for routing/state
- [Init]: Both SaaS and self-host from day one — Docker Compose makes self-host feasible
- [Init]: 4 MVP plugins: Marketing, Sales, Data Analyst, Productivity
- [01-02]: encryptedCredentials has both index AND unique constraint on (userId, provider) — DB enforces one key per provider per user
- [01-02]: accounts.expires_at uses integer (not timestamp) — matches @auth/drizzle-adapter OAuth token expiry expectations
- [01-02]: Docker Compose uses migrate service with service_completed_successfully to prevent race condition on first start
- [01-02]: drizzle-kit and tsx added to package.json devDependencies — npm ci in Docker requires these to be in the manifest
- [01-01]: Dark-only tokens placed in :root (not .dark class) — forcedTheme means .dark is always present; single token block is simpler
- [01-01]: Removed package.json type:commonjs — conflicts with Next.js App Router bundler module resolution
- [01-01]: shadcn init appends dual light/dark tokens to globals.css; must restore dark-only set after init
- [01-03]: Resend client initialized inside sendVerificationEmail function — avoids Next.js build crash when RESEND_API_KEY is absent (module-level new Resend() throws at build time)
- [01-03]: Zod v4 uses .issues[] (not .errors[]) on ZodError — updated safeParse error access in registerUser
- [01-03]: middleware.ts imports from auth.config.ts (edge-safe) — never from auth.ts which imports bcrypt (Node.js native, incompatible with Edge Runtime)
- [01-04]: testConnection decrypts server-side only — plaintext key never returned to caller; getApiKeys selects only masked columns
- [01-04]: SUPPORTED_MODELS hardcoded in Phase 1 (gpt-4o-mini, gpt-4o, claude-3-5-haiku, claude-3-5-sonnet) — Phase 3 will formalize model registry
- [01-05]: OAuth buttons use inline async server actions in server component — no separate API route or client signIn call for Google/GitHub
- [01-05]: LoginForm imports signIn from next-auth/react (client); LoginPage imports signIn from @/lib/auth (server) — different import sources for different rendering contexts
- [01-06]: Sidebar uses bg-sidebar (not bg-sidebar-background) — CSS token in globals.css is --sidebar; matched actual token
- [01-06]: DropdownMenuItem uses variant=destructive prop (not className override) — shadcn v3 exposes variant prop for destructive styling
- [01-06]: Platform shell pattern: layout.tsx calls auth(), redirects if no session, renders Sidebar + TopBar with session.user passed as prop
- [02-03]: canvas JSONB passed directly to Drizzle insert/update without JSON.stringify — Drizzle handles JSONB serialization internally
- [02-03]: All workflow queries scope by userId AND id using AND() — prevents IDOR at DB layer
- [Phase 02-canvas-plugin-system]: useShallow from zustand/react/shallow (not shallow from zustand/shallow) — zustand v5 removed two-argument create selector
- [Phase 02-canvas-plugin-system]: ReactFlowProvider in canvas layout.tsx (not canvas-shell.tsx) — scopes provider to entire canvas route including future plugin sidebar
- [Phase 02-canvas-plugin-system]: onNodesChange does NOT set isDirty — markDirty() called from onNodeDragStop only, avoids dirty-on-every-drag-event
- [Phase 02-01]: outputFileTracingIncludes is top-level NextConfig property (not inside experimental) in Next.js 16 — plan specified experimental but type definitions required top-level
- [Phase 02-01]: loadSkillContent() parses YAML frontmatter with regex split on --- — no external yaml/gray-matter dependency added
- [02-04]: data as unknown as SpecialistNodeData double cast required — React Flow NodeProps.data is typed as Record<string,unknown> and cannot be directly cast to a concrete interface
- [02-04]: usePlugins() module-level pluginCache variable — avoids redundant /api/plugins fetches when multiple specialist nodes are on canvas
- [02-04]: useCanvasStore.getState() for write-only store access in node event handlers — avoids unnecessary re-render subscriptions
- [02-05]: HTML5 drag API (not Pointer Events) for drag-to-canvas — simpler cross-component flow: card sets dataTransfer, shell reads on drop
- [02-05]: CanvasSidebar fetches workflow list on Workflows tab click (not on mount) — avoids unnecessary server action call when user only uses Plugins tab
- [02-05]: Canvas page converted to server component — removed use-client since CanvasShell handles all client-side interactivity
- [02-05]: Lucide icon lookup map for 4 MVP plugins with fallback colored initial letter — no dynamic icon import complexity
- [03-02]: AI SDK v6 text-delta chunk field is chunk.text (not chunk.textDelta as in older SDK versions) — verified against installed types
- [03-02]: AI SDK v6 token fields are inputTokens/outputTokens on LanguageModelUsage — LLMCallResult maps them to promptTokens/completionTokens for interface stability
- [03-02]: onFinish callback uses totalUsage (aggregated across all steps) not usage (last step only) — critical for multi-step generations
- [03-02]: callLLM creates fresh createOpenAI/createAnthropic instance per invocation inside function body — never at module level (EXEC-05 isolation)
- [03-01]: AI SDK v6 installed (confirmed 6.0.104) — uses totalUsage.inputTokens/outputTokens (not promptTokens/completionTokens) and chunk.text (not chunk.textDelta); llm-gateway.ts accounts for v6 field names
- [03-01]: normalizeError uses dual detection: HTTP status code + message-based fallback — handles cases where Vercel AI SDK wraps errors without exposing HTTP status
- [03-01]: checkTokenLimit uses >= comparison (not >) so ceiling is enforced when reached, not after — prevents one additional LLM call past the limit
- [03-03]: BullMQ Worker connection must use host/port config object (not ioredis instance) — BullMQ 5.x bundles its own internal ioredis; passing standalone Redis instance causes TS2322 AbstractConnector type conflict
- [03-03]: REDIS_URL parsed to host/port via URL constructor for BullMQ connection — more portable than relying on ioredis URL support through BullMQ internals
- [03-03]: Per-run pub/cancel ioredis clients created inside job processor body — complete isolation between concurrent runs (EXEC-05)
- [03-03]: Fire-and-forget onChunk publish (void onEvent()) — avoids blocking streaming pipeline; chunk delivery errors are non-fatal
- [03-04]: SSE route requires both runtime='nodejs' (ioredis TCP) and dynamic='force-dynamic' (no caching) — missing either breaks SSE silently
- [03-04]: cancel:{runId} Redis key with 5-minute TTL for cross-process cancellation — worker polls after each node, BullMQ job.abort() not used (unreliable cross-process)
- [03-04]: Optimistic DB status update to 'cancelled' in cancel endpoint — immediate UI feedback before worker detects the cancel key
- [03-05]: react-resizable-panels v4 uses orientation prop (not direction) — shadcn wrapper passes GroupProps through; TypeScript enforced correct prop name
- [03-05]: isExecuting derived from monitorOpen && activeRunId !== null — avoids duplicating execution status tracking; monitor open = execution active in UI
- [03-05]: ExecutionMonitor calls useExecutionStream internally — runId is only coupling point, no prop drilling of event state through CanvasShell
- [03-05]: Stop confirmation uses AlertDialog (modal) per locked user decision — "One-click stop with brief confirmation dialog"
- [Phase 03-execution-engine-llm-gateway-and-triggers]: [03-06]: triggerId as BullMQ scheduler key — idempotent upsert, updating schedule without duplicating
- [Phase 03-execution-engine-llm-gateway-and-triggers]: [03-06]: Webhook endpoint is PUBLIC (no auth session) — security via HMAC-SHA256 x-modular9-signature header only
- [Phase 03-execution-engine-llm-gateway-and-triggers]: [03-06]: timingSafeEqual requires equal-length buffers — explicit length check returns false before comparison
- [Phase 03-execution-engine-llm-gateway-and-triggers]: [03-06]: runtime='nodejs' required on webhook route — node:crypto HMAC fails on Edge Runtime
- [Phase 03-execution-engine-llm-gateway-and-triggers]: [03-07]: ExecutionMonitor exposes onCurrentNodeChange + onNodeStatusChange callbacks — CanvasShell owns currentNodeId state to drive auto-pan without prop drilling through ReactFlow
- [Phase 03-execution-engine-llm-gateway-and-triggers]: [03-07]: Triggers popover fetches on popover open (not on mount) — avoids unnecessary getTriggers server action calls
- [Phase 03-execution-engine-llm-gateway-and-triggers]: [03-07]: Webhook HMAC secret shown in-band at creation time (from TriggerRecord.config.webhookSecret), masked by default with reveal toggle — user must copy before closing
- [Phase 04-ai-look-ahead-system]: [04-01]: nodeOutputs Map<string, string> replaces linear previousOutput — required for fan-out topologies where one node feeds multiple downstream nodes via separate edges
- [Phase 04-ai-look-ahead-system]: [04-01]: totalLookAheadTokens tracked separately — look-ahead filter tokens do NOT count toward per-workflow tokenCeiling enforced by checkTokenLimit (Pitfall 7)
- [Phase 04-ai-look-ahead-system]: [04-01]: filteredInputs Map<string, string> carries post-filter output to downstream nodes separately from nodeOutputs (raw outputs preserved for outgoing edge processing)
- [Phase 04-ai-look-ahead-system]: [04-01]: No TTL on look-ahead Redis cache — redis.set(key, value) without NX/EX flags avoids ioredis TypeScript overload conflict; content hash guarantees correctness
- [Phase 04-ai-look-ahead-system]: [04-01]: inputSchema stored as JSON string literal in skill frontmatter — JSON.parse validation at load time; invalid JSON silently becomes null (non-fatal)
- [Phase 04-ai-look-ahead-system]: [04-02]: edgeTypes={lookahead:LookAheadEdge} at module scope in canvas-shell.tsx — prevents React Flow re-mounting all edges on every render (Pitfall 2)
- [Phase 04-ai-look-ahead-system]: [04-02]: updateEdgeData merges partial data into edge.data and marks isDirty — same pattern as updateNodeData, filter config auto-persists with next workflow save
- [Phase 04-ai-look-ahead-system]: [04-02]: Auto-enable on typing: EdgeFilterPopover automatically sets filterEnabled=true when user types non-empty instruction — zero extra clicks for common flow
- [Phase 04-ai-look-ahead-system]: [04-03]: timelineOrder as ordered array of id references — Maps hold actual data; avoids stale closures from direct object references
- [Phase 04-ai-look-ahead-system]: [04-03]: EdgeFilterCard defaults to collapsed state — reduces visual noise for large graphs with many filter edges
- [Phase 05-docker-self-host-packaging-and-deployment]: [05-01]: tsx moved from devDependencies to dependencies — worker and migrate containers run npx tsx at runtime outside Next.js standalone bundle
- [Phase 05-docker-self-host-packaging-and-deployment]: [05-01]: Runner stage copies full node_modules from deps stage — worker/migrate are separate processes needing full dep access; Next.js app uses standalone traced files only
- [Phase 05-docker-self-host-packaging-and-deployment]: [05-01]: migrate command is npx tsx scripts/migrate.ts (not npm run db:migrate) — drizzle-kit stays devDep, migration only needs drizzle-orm + postgres + tsx
- [Phase 05-docker-self-host-packaging-and-deployment]: [05-01]: Traefik exposedbydefault=false + explicit traefik.enable=true labels on app service only — only ports 80/443 exposed, all backend services on internal network
- [Phase 05-docker-self-host-packaging-and-deployment]: [05-01]: SELF_HOST_MODE=true set on app service only — worker/migrate/backup do not need it; setup gate reads it in middleware
- [Phase 05-docker-self-host-packaging-and-deployment]: [05-03]: Setup gate is cookie-based sentinel (modular9-setup-complete, non-HttpOnly) — middleware reads it directly, not a security token; avoids DB lookup on every request
- [Phase 05-docker-self-host-packaging-and-deployment]: [05-03]: export const dynamic=force-dynamic on setup page — prevents build-time prerender failure when no database is available at build time
- [Phase 05-docker-self-host-packaging-and-deployment]: [05-03]: Export v1 schema includes only name + canvas (nodes/edges/viewport) — no user IDs, workflow IDs, API keys, or run history; locked portability decision
- [Phase 06-launch-hardening-and-validation]: [06-01]: next lint removed from Next.js 16 CLI — switched npm run lint to eslint src/ --max-warnings 0 with ESLint 9 flat config (eslint.config.mjs)
- [Phase 06-launch-hardening-and-validation]: [06-01]: CSP includes unsafe-inline/unsafe-eval for React 19 hydration and React Flow styles — nonce-based CSP deferred to v2 per research decision
- [Phase 06-launch-hardening-and-validation]: [06-01]: 4 moderate esbuild vulnerabilities in drizzle-kit dev dep not fixed — npm audit fix --force would downgrade drizzle-kit to breaking 0.18.1; audit --audit-level=high exits 0 (no HIGH/CRITICAL)
- [Phase 06-launch-hardening-and-validation]: [06-02]: Stress test page uses own ReactFlowProvider (not shared canvas store) — isolates profiling from application state; no Zustand subscriptions in measurement context
- [Phase 06-launch-hardening-and-validation]: [06-02]: Seed script cross-connection edge pairs are deterministic (hardcoded list) — reproducible test topology for consistent profiling comparison across runs
- [Phase 06-launch-hardening-and-validation]: [06-02]: k6 does NOT implement authenticated endpoint testing — session cookie capture is deployment-specific; documented approach for future extension
- [Phase 06-03]: [06-03]: vitest globals:true and node environment chosen — tests are server-side only, no browser env needed
- [Phase 06-03]: [06-03]: checkTokenLimit(runTokensUsed, tokenCeiling) argument order — (used, ceiling) not (ceiling, used)
- [Phase 06-03]: [06-03]: ZodError detected by err.name === 'ZodError' in normalizeError — avoids importing zod into error-normalizer module
- [Phase 06-03]: [06-03]: Access control test is static file analysis (reads route files from disk) — no live server, deterministic, fast
- [Phase 06-launch-hardening-and-validation]: Single combined audit report covers all four tracks — no separate reports; coordination overhead exceeds benefit at v1 scale
- [03-08]: Phase 3 approved with notes — BullMQ worker requires Docker self-host (not Vercel serverless); execution engine correctly implemented but needs docker compose up -d + npm run worker:dev to run
- [03-08]: NEXTAUTH_URL was missing on Vercel deployment causing webhook URLs to show localhost:3000 — added to Vercel env vars, redeploy required
- [03-08]: Chat trigger send button non-responsive for certain inputs — deferred to post-launch bug triage
- [03-08]: Cron trigger lacks inline validation feedback for invalid expressions — deferred UX improvement

### Pending Todos

None.

### Blockers/Concerns

- [Phase 2]: Plugin spec format (plugin.json + skills schema) is novel — no reference implementation exists. Needs research-phase before Phase 2 planning.
- [Phase 3]: Agent Runner + MCP client lifecycle per-execution not covered in official MCP SDK tutorials. BullMQ worker concurrency for LLM workloads is LOW confidence single-source. Needs research-phase before Phase 3 planning.
- [Phase 4]: Look-ahead prompt engineering and fast-model selection need validation. Cache safety with BYOK (user namespace isolation) needs explicit design.

## Session Continuity

Last session: 2026-03-01
Stopped at: 03-08-PLAN.md Task 1 complete (checkpoint:human-verify approved with notes) — Phase 3 human verification complete. Phase 3 is fully done. All phases (1, 2, 3, 5, 6) complete; Phase 4 (AI Look-Ahead System) partial (2/4 plans). Previous session context: 06-04-PLAN.md audit report and launch checklist created; Phase 6 complete.
Resume file: None
