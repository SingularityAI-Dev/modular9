# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-02-24)

**Core value:** Users can build sophisticated multi-agent AI workflows by wiring together specialist nodes on a visual canvas — each node is a complete AI agent with domain skills, commands, and tool connections — without touching code.
**Current focus:** Phase 1 — Foundation (complete), Phase 2 next

## Current Position

Phase: 1 of 6 (Foundation)
Plan: 6 of 6 in current phase (01-01, 01-02, 01-03, 01-04, 01-05, and 01-06 complete)
Status: Phase complete
Last activity: 2026-02-26 — Completed 01-06: Platform shell (sidebar + top bar) and /settings page with full BYOK credential UI

Progress: [█████░░░░░] 25%

## Performance Metrics

**Velocity:**
- Total plans completed: 6
- Average duration: 7.0 minutes
- Total execution time: 0.70 hours

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| 01-foundation | 6 | 42 min | 7.0 min |

**Recent Trend:**
- Last 5 plans: 01-06 (10 min), 01-05 (2 min), 01-04 (3 min), 01-03 (18 min), 01-02 (15 min)
- Trend: Establishing baseline

*Updated after each plan completion*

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

### Pending Todos

None.

### Blockers/Concerns

- [Phase 2]: Plugin spec format (plugin.json + skills schema) is novel — no reference implementation exists. Needs research-phase before Phase 2 planning.
- [Phase 3]: Agent Runner + MCP client lifecycle per-execution not covered in official MCP SDK tutorials. BullMQ worker concurrency for LLM workloads is LOW confidence single-source. Needs research-phase before Phase 3 planning.
- [Phase 4]: Look-ahead prompt engineering and fast-model selection need validation. Cache safety with BYOK (user namespace isolation) needs explicit design.

## Session Continuity

Last session: 2026-02-26
Stopped at: Completed 01-06-PLAN.md — Platform shell (sidebar + top bar) and /settings BYOK credential UI. Phase 1 Foundation complete.
Resume file: None
