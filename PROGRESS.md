# Progress

> Last updated: 2026-04-10

## Current Status

Modular9 is live at modular9.vercel.app with a Render BullMQ worker. The NVIDIA model debugging saga is fully resolved with a single source of truth (`default-model.ts`), status-based error classification, and typed credential errors. CLAUDE.md and project memory updated to reflect current architecture. Agent chat JSON parsing hardened against malformed LLM output.

## Recently Completed

- **Single source of truth for default model** — `default-model.ts` exports all default model constants; 8 hardcoded references eliminated
- **Error normalizer rewrite** — classifies by HTTP status per provider; typed `MissingCredentialError` / `CredentialDecryptionError`
- **Phantom fix revert** — deleted all model validation/migration logic (KNOWN_VALID_MODELS, OUTDATED_DB_DEFAULTS, etc.)
- **Look-ahead filter fix** — was hardcoding dead nvidia/nemotron-70b for edge LLM calls
- **Orphaned selectedModel auto-clear** — self-healing via `VALID_MODEL_VALUES` derived from dropdown
- **Composer bar z-index fix** — hidden when node settings panel is open
- **Agent chat JSON repair** — strips comments, fixes single quotes, removes trailing commas before parse; shows raw output on failure
- **CLAUDE.md overhaul** — fixed stale key paths, added SSOT/error rules, diagnose-first workflow rule
- **Removed 33 duplicate skill files** from `.claude/skills/` (-9,736 lines)

## Up Next

- **StoryForge connector auth** — 401 from connector outbound call; find where API key is stored/sent
- **Error attribution** — connector failures should blame the connector, not the previous node
- **Phase 20: `@logic-md/mcp` npm publish**
