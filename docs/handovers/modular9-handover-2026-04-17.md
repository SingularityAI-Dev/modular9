# Handover Report: Modular9 — AI Workflow Orchestration Platform
**Date**: 2026-04-17
**Session**: Multi-day debugging + WebDevPack scaffold + MCP build + auth hardening

## Executive Summary

This was a marathon session spanning ~8 days (2026-04-09 → 2026-04-17). Started with a phantom "NVIDIA model not found" bug that turned out to be three separate issues layered on top of each other. Ended with v1.4 milestone shipped — auth enforcement on all API routes, key revocation working, WebDevPack v1 scaffolded, and Modular9 MCP + Claude Code plugin live. The platform is now structurally sound but has ~9 open items to address in v1.5.

## Conversation Context

### Original Objective
User arrived with a diagnostic report (report.md) documenting a persistent "NVIDIA model not found" bug that 5 previous Claude Code commits had failed to fix. The session evolved into a full stabilization pass across model resolution, error normalization, auth enforcement, and a new feature pack (WebDevPack).

### What Was Accomplished (Chronological)

**Phase 1 — NVIDIA Bug Diagnosis (2026-04-09)**
1. Diagnosed that `error-normalizer.ts` was mapping every non-2xx NVIDIA response to "model not found" — hiding auth failures (403) behind a misleading error message
2. Discovered the user's NVIDIA API key was revoked/stale (403 Forbidden), not a model string issue
3. After auth was fixed with a new key, discovered `nvidia/llama-3.1-nemotron-70b-instruct` genuinely 404s on the user's NIM account — model deprecated
4. Verified 3 working replacements via curl: `nvidia/llama-3.3-nemotron-super-49b-v1` (chosen as new default), `meta/llama-3.3-70b-instruct`, `meta/llama-3.1-70b-instruct`
5. Found the dead model string hardcoded in 6 files beyond `agent-runner.ts`, including critically in `look-ahead-filter.ts` line 39 — the actual execution path causing failures on the StoryForge connector edge

**Phase 2 — Structural Fixes (2026-04-09 → 2026-04-10)**
- Rewrote `error-normalizer.ts` to map by HTTP status (401/403/404/429/5xx) per provider
- Reverted all 5 phantom-chasing commits (KNOWN_VALID_MODELS, OUTDATED_DB_DEFAULTS, BROKEN_MODELS, credentials.ts migrations)
- Created `src/lib/execution/default-model.ts` as single source of truth for DEFAULT_MODEL
- Replaced all 6 hardcoded dead model references with imports from the constants file
- Created `scripts/audit-node-models.ts` (read-only scan of canvas JSON for persisted model strings)
- Added typed errors: `MissingCredentialError` and `CredentialDecryptionError` in `llm-gateway.ts`

**Phase 3 — WebDevPack v1 (2026-04-12)**
- Ran Stitch SDK spike — PASS (project creation, screen generation, HTML + image URL extraction all work)
- Ran Browserbase spike — PASS (CDP connection, page navigation, screenshot capture all work)
- Scaffolded WebDevPack as 12th pack: 8 specialists, 5 connectors, 3 templates
- Fixed rendering issue: "web-development" category wasn't in PluginManifestSchema Zod enum

**Phase 4 — Modular9 MCP + Claude Code Plugin (2026-04-12 → 2026-04-14)**
- Built `packages/modular9-mcp/` — 8 HTTP-wrapper tools over existing API routes
- Built API key auth system: `apiKeys` table, `/settings/api-keys` UI, dual Bearer + session auth
- Created 5 slash commands in `.claude/commands/modular9/`
- Created Modular9 skill in `.claude/skills/modular9/SKILL.md`
- Applied migration 0004 (`api_keys` table) to prod DB
- v1.3 milestone completed

**Phase 5 — Auth Hardening / v1.4 (2026-04-15 → 2026-04-17)**
- UAT revealed `/api/workflows` and other routes were publicly accessible with zero auth
- Created shared auth helpers: `resolveAuthenticatedUserId()` and `resolveSessionUserId()` with discriminated union return type
- Migrated 14 routes to shared auth pattern
- Fixed settings page 500 (auth redirect for unauthenticated users)
- Updated `AUTH_URL` env var from old domain to `modular9.vercel.app`
- Updated Google + GitHub OAuth callback URLs
- All UAT checks pass: invalid Bearer → 401, zero-auth → 401, key revocation → 401
- v1.4 milestone completed

## Key Decisions

| Decision | Rationale | Impact |
|----------|-----------|--------|
| DEFAULT_MODEL = `nvidia/llama-3.3-nemotron-super-49b-v1` | Verified working via curl against user's NIM account; NVIDIA's instruction-tuned reasoning model, best fit for structured prompts | All nodes default to this model |
| Single source of truth for model strings (`default-model.ts`) | Dead model was hardcoded in 6 files — distributed maintenance caused the 5-commit phantom bug chase | Any future model change is one line in one file |
| Revert all model validation/sanitization layers | KNOWN_VALID_MODELS, OUTDATED_DB_DEFAULTS, BROKEN_MODELS were solving a problem that didn't exist (auth, not model strings) | agent-runner.ts has zero model validation logic — just passes through |
| Error normalizer maps by HTTP status, not response body | Pattern matching mislabeled 403 as "model not found", causing 5 wrong fixes | Auth/model/rate/server errors now have distinct user-facing messages |
| Frontend Builder delegates to Claude Code via MCP, not codegen | Claude Code handles file ops, multi-file edits, error recovery. Modular9 orchestrates, doesn't build. | WebDevPack uses existing Claude Code MCP connector |
| NotebookLM deferred to v2/MediaPack | Unofficial API, Python-only, browser-based auth, legal grey zone | Not in WebDevPack scope |
| Browserbase over self-hosted Playwright | Free tier covers ~100 sessions/month, zero infra, professional traces | Test Strategist connector uses Browserbase API |
| Shared resolveAuthenticatedUserId() helper | Per-route inline try/catch led to inconsistent auth — some routes had it, some didn't | All 14 API routes use the same auth pattern, impossible to miss |
| Open-source BYOK model for Claude Code integration | User runs Claude Code locally with their own subscription. Zero infra cost. | No hosted sandbox in v1 |

## Technical Specifications

### Architecture

```
Browser (Next.js 15 on Vercel)
  ↓ POST /api/executions
Vercel API Route
  ↓ enqueues BullMQ job via Upstash Redis
Render Worker (BullMQ, free tier)
  ↓ agent-runner.ts per node
LLM Providers (NVIDIA NIM, OpenAI, Anthropic)
  ↓ SSE events via Redis pub/sub
Browser
```

### Key Files Modified This Session

| File | Changes |
|------|---------|
| `src/lib/execution/error-normalizer.ts` | Rewrote to map by HTTP status per provider |
| `src/lib/execution/agent-runner.ts` | Deleted KNOWN_VALID_MODELS, OUTDATED_DB_DEFAULTS, validation branching; imports from default-model.ts |
| `src/lib/execution/default-model.ts` | **NEW** — single source of truth: DEFAULT_NVIDIA_MODEL, DEFAULT_OPENAI_MODEL, DEFAULT_ANTHROPIC_MODEL |
| `src/lib/execution/llm-gateway.ts` | Added MissingCredentialError, CredentialDecryptionError typed throws |
| `src/lib/execution/errors.ts` | **NEW** — typed error classes |
| `src/lib/execution/look-ahead-filter.ts` | Replaced hardcoded dead model with import from default-model.ts |
| `src/app/api/executions/route.ts` | Deleted BROKEN_MODELS sanitization; migrated to shared auth helper |
| `src/actions/credentials.ts` | Deleted OUTDATED_DEFAULTS migration; uses default-model.ts |
| `src/actions/agent.ts` | AGENT_MODEL imports from default-model.ts |
| `src/actions/demo-agent.ts` | AGENT_MODEL imports from default-model.ts |
| `src/lib/db/schema.ts` | defaultModel column default updated; apiKeys table added |
| `src/lib/plugins/packs.ts` | WebDevPack registered (id: 'web-dev-pack') |
| `src/types/plugin.ts` | "web-development" added to PLUGIN_CATEGORIES enum |
| `packages/modular9-mcp/` | **NEW** — 8-tool MCP server wrapping Modular9 API routes |
| `.claude/commands/modular9/` | **NEW** — 5 slash commands |
| `.claude/skills/modular9/SKILL.md` | **NEW** — natural-language workflow orchestration skill |
| `.claude/settings.json` | modular9 MCP registered; MODULAR9_BASE_URL updated to modular9.vercel.app |
| `src/lib/auth/auth-helpers.ts` | **NEW** — resolveAuthenticatedUserId(), resolveSessionUserId() |
| 14 API route files | Migrated to shared auth helpers |
| `src/app/settings/page.tsx` | Auth redirect for unauthenticated users |
| `scripts/audit-node-models.ts` | **NEW** — read-only canvas JSON audit |
| `scripts/audit-user-default-models.ts` | **NEW** — read-only user defaults audit |
| `drizzle/migrations/0003_*` | schema.ts column default change |
| `drizzle/migrations/0004_elite_xorn.sql` | apiKeys table + index |

### Dependencies Added
- `@google/stitch-sdk` — Google Stitch design generation (pinned, spike passed)
- `@browserbasehq/sdk` + `playwright-core` — headless browser testing (spike passed)
- `dotenv` — dev dependency for audit scripts
- `@modelcontextprotocol/sdk` — MCP server (in packages/modular9-mcp)

### Deployment Config
- **Production URL**: `https://modular9.vercel.app` (NOT vulpin-modular-nine.vercel.app — old domain disconnected)
- **Render worker**: `https://modular9-worker.onrender.com/health`
- **Auth.js signin**: `/api/auth/signin` (NOT `/auth/signin`)
- **AUTH_URL** env var in Vercel Production: `https://modular9.vercel.app`
- **NVIDIA_DEMO_API_KEY** in Vercel: still points to old revoked key — needs rotation
- **Node version**: 22 LTS (switched from 25 bleeding edge during session)
- `.claude/settings.json` MODULAR9_BASE_URL: `https://modular9.vercel.app`

### Credentials Status
- NVIDIA API key: rotated during session — new key saved in `/settings` in the deployed app via encryptedCredentials (BYOK)
- Stitch API key: used during spike, needs rotation (pasted in chat)
- Browserbase API key: used during spike, needs rotation
- Modular9 API key: `m9_b0b54e065f480cf605c26efdc27ef1f8e5b250665f7ed2a7cad5b986a8ef4b27` (active, in .claude/settings.json)
- Old NVIDIA keys pasted in chat multiple times — should all be considered compromised and rotated

## Open Items (v1.5 Candidates)

### Bugs / Debt
1. **StoryForge connector auth** — returns `401 Unauthorized: {"error":"Invalid or missing X-API-Key"}` when the connector edge fires. The YouTube Scripts workflow runs successfully without StoryForge attached. Need to find where the StoryForge API key is stored/sent and fix the header.
2. **Error attribution** — when a connector fails, the UI blames the previous specialist node (e.g., "YouTube Scripts" shows the error when the actual failure is StoryForge). Need to include the actual failing node's name in the error display.
3. **Sentinel userId** — `00000000-0000-0000-0000-000000000000` appearing in recent execution_history runs. Need to trace where this comes from (likely unauthenticated or demo execution path).
4. **Orphan `running` rows** — execution_history rows stuck in `running` state from crashed/timed-out jobs. Need a reaper (cron or BullMQ event listener) to mark them failed after a timeout.
5. **UI: orphaned selectedModel auto-clear** — nodes with dead model strings persisted in canvas JSON show "Use default model" in dropdown but don't actually clear the stale value until manually toggled. Claude Code prompt for this was drafted but never sent.
6. **UI: Composer bar overlaps node settings panel** — z-index conflict where "Ask AI to modify the workflow..." input renders on top of the node config panel tabs (Strategy/Contracts/Gates/Raw YAML). Claude Code prompt drafted but never sent.
7. **UI: Copy button in output drawer** — pushes text field narrower instead of floating top-right inside the content area.
8. **NVIDIA_DEMO_API_KEY in Vercel** — still points to old revoked key. Update or delete.

### Features Deferred
9. **Phase 20: npm publish @logic-md/mcp** — PUB-01..04 requirements. Deferred from v1.3 → v1.4 → still open.
10. **WebDevPack end-to-end testing** — pack scaffolded with 8 specialists + 5 connectors + 3 templates, but never tested end-to-end with real API calls. Need Stitch + Browserbase + Vercel connector keys configured and a live template run.
11. **GitHub connector** — was in original WebDevPack spec (6 connectors) but dropped during scaffold (shipped 5). Component Library Generator template may need it for committing generated code.
12. **Data Analyst plugin scoping** — outputs fully formed video scripts instead of structured data/insights. System prompt needs tightening to forbid output formats belonging to other node types.
13. **Sidebar white block regression** — code-heavy outputs in right-hand sidebar render as white block. Fixed twice (9eaec35, d46fee8), regressed both times. Tailwind dark mode / iframe interaction.

## Pre-Written Claude Code Prompts (Never Sent)

### UI Fix: Orphaned selectedModel + Composer Bar
A complete prompt was drafted covering both bugs — orphaned model auto-clear on node mount (using SUPPORTED_MODEL_GROUPS as the detection source, no hardcoded bad-model lists) and Composer bar hiding when node settings panel is open. Search this chat for "TASK: Fix two UI bugs — orphaned selectedModel auto-clear" for the full prompt text.

## GSD Framework Notes
- Claude Code uses `/gsd` commands from https://github.com/gsd-build/get-shit-done
- `/gsd:quick` for single-task execution
- `/gsd` for full milestone planning
- `/gsd:complete-milestone` to archive and tag
- `/gsd:execute-phase N` to run a specific phase
- `/gsd:insert-phase N.1` for hotfix phases
- All planning artifacts live in `.planning/` directory
- Milestones archived to `.planning/milestones/`

## Session Metadata
- **Project**: Modular9 (AI Workflow Orchestration Platform)
- **Repo**: SingleSourceStudios/modular9 (or similar — deployed to Vercel under huboneintelligence-2022s-projects)
- **Owner**: Solo technical founder, Durban South Africa
- **Budget**: Zero — all free tiers (Vercel Hobby, Render free, Upstash Redis free, Neon Postgres free)
- **Milestones shipped**: v1.3 (MCP Server), v1.4 (Connector Hardening)
- **Current state**: Clean, stable, auth-enforced, ready for v1.5 scoping
