# Changelog

> Rolling log of last 20 notable changes. Full history in git.

## [Unreleased]

### Added
- **Modular9 MCP server** (`packages/modular9-mcp/`) — `@modular9/mcp` package, stdio + StreamableHTTP transports, 8 HTTP-wrapper tools (list_workflows, get_workflow, run_workflow, get_execution_status, list_templates, load_template, list_packs, list_plugins)
- **API key auth system** — `apiKeys` table, migration 0004_elite_xorn.sql, SHA-256 hashed storage with `api_keys_hashed_key_idx`, `resolveApiKeyUserId` utility, `/api/api-keys` GET/POST/DELETE route
- **Dual Bearer+session auth** on `/api/workflows`, `/api/workflows/[id]`, `/api/templates`, `/api/executions`, `/api/executions/[runId]`, `/api/plugins`
- **Settings UI** — `/settings/api-keys` page + `ApiKeyManager` client component (one-time plaintext display, copy, revoke)
- **New API routes** — GET/POST `/api/workflows`, GET `/api/workflows/[id]`, GET `/api/templates`
- **Claude Code plugin** — 5 slash commands at `.claude/commands/modular9/`, natural-language skill at `.claude/skills/modular9/SKILL.md`, MCP registration in `.claude/settings.json`

## [v1.6.0-dev] — 2026-04-09

### Added
- **Single source of truth** — `default-model.ts` exports `DEFAULT_NVIDIA_MODEL`, `DEFAULT_OPENAI_MODEL`, `DEFAULT_ANTHROPIC_MODEL`; all 8 hardcoded refs import from here
- **Typed credential errors** — `MissingCredentialError` / `CredentialDecryptionError` with user-facing messages that bypass provider error mapping
- **Audit scripts** — `npm run audit:defaults` (user table) and `npm run audit:nodes` (canvas JSON)
- **Orphaned model auto-clear** — `specialist-node.tsx` useEffect clears stale `selectedModel` on mount using `VALID_MODEL_VALUES`
- **Drizzle migration 0003** — schema column default updated to `nvidia/llama-3.3-nemotron-super-49b-v1`

### Fixed
- **Agent chat JSON repair** — strips `//` comments, single quotes, trailing commas before `JSON.parse`; shows raw LLM output in summary on failure instead of generic error
- **Error normalizer rewrite** — classifies by HTTP status (401/403/404/429/5xx) per provider; 403 no longer misdiagnosed as "model not found"
- **Look-ahead filter dead model** — was hardcoding dead NVIDIA model for edge-level LLM calls, causing silent 404s
- **Composer bar z-index overlap** — hidden when node settings panel is open; reappears on deselect
- **Double-normalization of execution errors** — node-level catch now re-throws original error

### Removed
- **Phantom model validation** — deleted `KNOWN_VALID_MODELS`, `OUTDATED_DB_DEFAULTS`, `BROKEN_MODELS`, `OUTDATED_DEFAULTS` across 4 files
- **Dead model string** — `nvidia/llama-3.1-nemotron-70b-instruct` removed from all code and UI

---

## [v1.5.0] — 2026-04-05

### Added
- LOGIC.md MCP Server (`packages/mcp/`) — ESM package with stdio + StreamableHTTP transports, 7 tools, 18 integration tests

## [v1.4.0] — 2026-04-04

### Added
- `logic-md` CLI — validate, lint, compile, fmt, init, test, watch, diff, completion; 12 agent archetype templates
