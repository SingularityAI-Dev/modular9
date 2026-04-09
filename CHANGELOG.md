# Changelog

> Rolling log of last 20 notable changes. Full history in git.

## [Unreleased]

### Added
- **Single source of truth** — `src/lib/execution/default-model.ts` exports `DEFAULT_NVIDIA_MODEL`, `DEFAULT_OPENAI_MODEL`, `DEFAULT_ANTHROPIC_MODEL`; all 8 hardcoded references now import from here
- **Typed credential errors** — `MissingCredentialError` / `CredentialDecryptionError` in `errors.ts` with user-facing messages that bypass provider error mapping
- **Audit scripts** — `npm run audit:defaults` (user defaultModel table) and `npm run audit:nodes` (canvas JSON node models)
- **Orphaned model auto-clear** — `specialist-node.tsx` useEffect clears stale `selectedModel` on mount using `VALID_MODEL_VALUES` derived from dropdown options
- **Drizzle migration 0003** — schema column default updated to `nvidia/llama-3.3-nemotron-super-49b-v1`

### Fixed
- **Error normalizer rewrite** — classifies by HTTP status (401/403/404/429/5xx) per provider; 403 no longer misdiagnosed as "model not found"; dev-mode appends raw status + body snippet
- **Look-ahead filter dead model** — was hardcoding `nvidia/llama-3.1-nemotron-70b-instruct` for edge-level LLM calls, causing silent 404 failures on workflow edges
- **Composer bar z-index overlap** — hidden when node settings panel is open; reappears on deselect
- **DEFAULT_MODEL updated** — `nvidia/llama-3.3-nemotron-super-49b-v1` (verified working via curl)

### Removed
- **Phantom model validation** — deleted `KNOWN_VALID_MODELS`, `OUTDATED_DB_DEFAULTS`, `BROKEN_MODELS`, `OUTDATED_DEFAULTS` and all associated validation/migration/sanitization logic across 4 files
- **Dead model string** — `nvidia/llama-3.1-nemotron-70b-instruct` removed from all dropdown options and fallback defaults

---

## [v1.6.0-dev] — 2026-04-09

### Fixed
- **Double-normalization of execution errors** — node-level catch re-threw `new Error(normalizedMsg)`, stripping `status`/`provider`; now re-throws original error

### Added
- **Content Editor example dropdown** — curated example payloads per plugin type (~50 plugins covered)
- **Errors tab in LivePreviewDrawer** — aggregates all run-level and per-node errors; red count badge; auto-activates on failed run
- **Collapsible Input/Output in ExecutionCard** — chevron toggles; Raw/Rendered toggle preserved
- **NIM model list expanded** — per-node dropdown now has ~45 models in 9 grouped sections

---

## [v1.5.0] — 2026-04-05

### Added
- MCP Server (`packages/mcp/`) — ESM package with stdio + StreamableHTTP transports, 7 tools, path traversal guard, 18 integration tests

---

## [v1.4.0] — 2026-04-04

### Added
- `logic-md` CLI — validate, lint, compile, fmt, init, test, watch, diff, completion; 12 agent archetype templates
