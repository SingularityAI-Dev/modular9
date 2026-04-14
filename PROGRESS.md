# Progress

> Last updated: 2026-04-14

## Current Status

Phase 21 implementation complete: Modular9 now exposes its workflow engine to Claude Code via an MCP server. 8 HTTP-wrapper tools, API-key auth system, `/settings/api-keys` UI, dual Bearer+session auth across API routes, 5 slash commands, and a natural-language skill. Verifier passed 22/22 must-haves; 5 items pending live human UAT (MCP CLI call, DB migration, UI flow, dual-auth regression, clean-room build).

## Recently Completed

- **Phase 21 — Modular9 MCP server + Claude Code plugin** — `@modular9/mcp` package, stdio + StreamableHTTP transports, 8 tools (list/get/run workflows, execution status, templates, load, packs, plugins)
- **API key auth system** — `apiKeys` table (migration 0004), SHA-256 hashed, `resolveApiKeyUserId` utility, `/api/api-keys` CRUD route
- **Dual-auth on API routes** — Bearer token OR session cookie across `/api/workflows`, `/api/executions`, `/api/templates`, `/api/plugins`
- **`/settings/api-keys` UI** — one-time key display, copy-to-clipboard, revoke
- **Claude Code plugin** — 5 slash commands (`/modular9:list|run|templates|load|packs`), `modular9` skill, settings.json MCP registration

## Up Next

- **Apply migration 0004_elite_xorn.sql** to prod Postgres (creates `api_keys` table)
- **Human UAT items** — see `.planning/phases/21-.../21-HUMAN-UAT.md` (5 live-env tests)
- **StoryForge connector auth** — 401 on outbound call; find where API key is stored/sent
- **Error attribution** — connector failures should blame the connector, not the previous node
- **Phase 20: `@logic-md/mcp` npm publish**
