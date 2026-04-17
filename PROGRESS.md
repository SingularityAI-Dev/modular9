# Progress

> Last updated: 2026-04-17

## Current Status

v1.4 Connector Hardening shipped. All 11 requirements verified, 4 phases complete (including Phase 24.1 inserted mid-milestone for auth enforcement fix). Production is stable with auth enforcing on all API routes. Ready to start v1.5.

## Recently Completed

- **v1.4 milestone shipped** (2026-04-17) — 4 phases, 10 plans, 17 tasks
- **Phase 24.1: Auth enforcement fix** — shared `resolveAuthenticatedUserId`/`resolveSessionUserId` helpers migrated to 14 API routes; all return 401 for unauthenticated/invalid requests
- **Phase 24: Human UAT** — MCP round trip (PASS), API keys UI lifecycle (PASS), 9-cell dual-auth matrix (PASS)
- **Phase 23: Connector fixes** — StoryForge auth fix (render_url mismatch), error attribution (`failed_node_id`), MCP clean-room build + UI carryover verified
- **Phase 22: Operational foundation** — migration 0004 applied to prod, orphan execution reaper (daily cron), sentinel userId fail-closed in production
- **Settings page auth guard** — redirect to signin for unauthenticated SSR access

## Up Next

- **v1.5 milestone planning** — `/gsd:new-milestone` to define scope
- **Phase 20: `@logic-md/mcp` npm publish** — deferred from v1.3, carried to v1.5
- **Delete orphaned Render env vars** — `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `STORYFORGE_API_KEY`
