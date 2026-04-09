# Progress

> Last updated: 2026-04-10

## Current Status

Modular9 is live at modular9.vercel.app with a Render BullMQ worker. The multi-day NVIDIA model debugging saga is fully resolved — root causes were a revoked API key, a deprecated model, and hardcoded dead model strings across 8 files. All three layers are fixed with a single source of truth (`default-model.ts`), status-based error classification, and typed credential errors.

## Recently Completed

- **Single source of truth for default model** — `src/lib/execution/default-model.ts` exports all default model constants; 8 hardcoded references eliminated
- **Error normalizer rewrite** — classifies by HTTP status (401/403/404/429/5xx) per provider, not response body text; dev-mode raw status+body suffix
- **Typed credential errors** — `MissingCredentialError` / `CredentialDecryptionError` with clear user-facing messages that bypass provider error mapping
- **Phantom fix revert** — deleted KNOWN_VALID_MODELS, OUTDATED_DB_DEFAULTS, BROKEN_MODELS, OUTDATED_DEFAULTS and all associated validation/migration logic
- **Look-ahead filter fix** — was hardcoding the dead nvidia/nemotron-70b model for edge-level LLM calls (silent workflow failures)
- **Orphaned selectedModel auto-clear** — nodes with stale model strings auto-clear to null on mount, self-healing via dropdown options
- **Composer bar z-index fix** — hidden when node settings panel is open
- **Audit scripts** — `npm run audit:defaults` (user table) and `npm run audit:nodes` (canvas JSON)
- **Drizzle migration 0003** — schema column default updated to nemotron-super-49b

## Up Next

- **StoryForge connector auth** — 401 from connector outbound call; find where API key is stored and fix the request header
- **Error attribution** — connector failures should blame the connector, not the previous node
- **Phase 20: `@logic-md/mcp` npm publish** — bin entry, template copy, README config
