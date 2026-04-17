# Changelog

> Rolling log of last 20 notable changes. Full history in git.

## [v1.4] - 2026-04-17

### Added
- **Shared auth helpers** — `resolveAuthenticatedUserId` (dual Bearer+session) and `resolveSessionUserId` (session-only) in `api-key-auth.ts` with discriminated union return type
- **Error attribution** — `failed_node_id` nullable column on `execution_history` via migration 0006; connector failures now blame the connector node
- **Orphan execution reaper** — `/api/cron/reap-stale` route with daily Vercel cron, `CRON_SECRET` gated, 15-minute staleness threshold
- **`failureReason` column** — nullable text on `execution_history` via migration 0005; reaper writes `'stale'`
- **Settings page auth guard** — redirect to `/auth/signin` for unauthenticated access

### Fixed
- **Auth enforcement on all API routes** — 14 routes migrated to shared helpers; invalid Bearer returns 401 on all routes including `/api/plugins`
- **StoryForge connector auth** — `render_url` source mismatch between `testConnectorAuth` and `executeStoryForgeRenderer`; now reads `auth.render_url` with params fallback
- **Sentinel userId fail-closed** — `getSessionUserId()` throws `UnauthenticatedError` in production instead of returning `GUEST_USER_ID`
- **Prod URL** — corrected `MODULAR9_BASE_URL` from `vulpin-modular-nine.vercel.app` to `modular9.vercel.app`
- **Vercel cron** — changed reaper schedule from `*/5 * * * *` to daily (`0 0 * * *`) for Hobby plan compatibility

### Verified
- MCP-to-prod round trip (`/modular9:list` returns real workflow data via Bearer auth)
- API keys UI lifecycle (create, one-time display, refresh hides, revoke returns 401)
- Dual-auth regression (9/9 checks pass: 3 routes x 3 auth states)
- MCP clean-room build (shebang + 8/8 tool registrations)
- Orphaned `selectedModel` auto-clear still works
- Composer bar z-index toggle still works

## [v1.3] - 2026-04-14

### Added
- `@logic-md/mcp` — 7 tools, 2 resources, stdio + StreamableHTTP transports, path-traversal hardened
- `@modular9/mcp` — 8 HTTP-wrapper tools for Claude Code, dual Bearer+session auth
- API key auth system — `apiKeys` table, SHA-256 hashed, `/api/api-keys` CRUD
- Claude Code plugin — 5 slash commands, natural-language skill

## [v1.2] - 2026-04-04

### Added
- `logic-md` CLI — validate, lint, compile, fmt, init, test, watch, diff, completion
