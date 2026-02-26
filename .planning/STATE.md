# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-02-24)

**Core value:** Users can build sophisticated multi-agent AI workflows by wiring together specialist nodes on a visual canvas — each node is a complete AI agent with domain skills, commands, and tool connections — without touching code.
**Current focus:** Phase 1 — Foundation

## Current Position

Phase: 1 of 6 (Foundation)
Plan: 2 of 6 in current phase (01-01 and 01-02 complete)
Status: In progress
Last activity: 2026-02-26 — Completed 01-01: Next.js scaffold, Tailwind v4 OKLCH tokens, shadcn/ui

Progress: [██░░░░░░░░] 10%

## Performance Metrics

**Velocity:**
- Total plans completed: 2
- Average duration: 12 minutes
- Total execution time: 0.38 hours

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| 01-foundation | 2 | 23 min | 11.5 min |

**Recent Trend:**
- Last 5 plans: 01-02 (15 min), 01-01 (8 min)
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

### Pending Todos

None.

### Blockers/Concerns

- [Phase 2]: Plugin spec format (plugin.json + skills schema) is novel — no reference implementation exists. Needs research-phase before Phase 2 planning.
- [Phase 3]: Agent Runner + MCP client lifecycle per-execution not covered in official MCP SDK tutorials. BullMQ worker concurrency for LLM workloads is LOW confidence single-source. Needs research-phase before Phase 3 planning.
- [Phase 4]: Look-ahead prompt engineering and fast-model selection need validation. Cache safety with BYOK (user namespace isolation) needs explicit design.

## Session Continuity

Last session: 2026-02-26
Stopped at: Completed 01-01-PLAN.md — Next.js scaffold, Tailwind v4 OKLCH dark theme, shadcn/ui
Resume file: None
