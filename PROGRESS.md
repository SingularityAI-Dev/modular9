# Progress

> Last updated: 2026-05-05

## Current Status

v1.5 Knowledge Base milestone in flight. Phase 32.1 (server-only DESIGN_MD strings) closed today after live UAT re-verification. Production is stable: Render worker booting cleanly on Upstash, Stitch connector fixed end-to-end, EOL'd `deepseek-ai/deepseek-r1` removed from selectors. Next active phase is **Phase 26 — Document Ingestion Queue + Worker Handler** (CONTEXT/RESEARCH/VALIDATION/3 plans drafted, ready to execute).

## Recently Completed

- **Phase 32.1 UAT re-verified** (`5aec625`, `3d6a0a4`) — live behavioral evidence captured: Linear DESIGN.md tokens appear verbatim in workflow output (Check B); Stitch 6-rule structure mirrors `STITCH_AI_SDK_PROMPT` (Check C); empty-group guard fires both directions in picker (Check A)
- **Worker `server-only` re-regression fix** (`6e8bf8b`) — removed `import 'server-only'` from `custom-skills.server.ts`; same class as commit `2454980` (Render `tsx` runtime crashes on the throw)
- **DeepSeek R1 EOL cleanup** (`1631471`) — NVIDIA NIM EOL'd model on 2026-01-26; removed from `specialist-node.tsx` dropdown, `default-model-selector.tsx`, and `credentials.ts` allowlist; orphan self-heal in `VALID_MODEL_VALUES` now fires
- **Stitch connector fix** (`1e8f310`) — switched from phantom `/v1/projects` REST endpoint to actual MCP-over-HTTP at `stitch.googleapis.com/mcp` with `X-Goog-Api-Key` header; Test Connection and runtime now share auth shape
- **Phase 32.1: Server-Only DESIGN_MD Strings** (`fb3f01b`, `f208cc2`, `3bdc904`, `3a56193`) — moved 534 KB of design-md/Stitch prose out of the client bundle; client keeps metadata, server resolves modifierPrompt via `custom-skills.server.ts`
- **Phase 32: Design Systems Skill Pack** (`91a3f26`, `8606054`, `af1fb4e`) — 31 vendored DESIGN.md skills + Stitch AI SDK prompt-authoring skill, picker grouping by category, applicability via design-keyword regex

## In Progress

- (between phases — nothing active)

## Up Next

- **Phase 26: Document Ingestion Queue + Worker Handler** — execute the 3 drafted wave plans (`46077e2`, `315864b`, `780bf9d`, `5fe10f7`); migration 0009 + worker handler + idempotent retry + enqueue API
- **Phase 27**: REST API + MCP + slash command for KB
- **Phase 30**: `@logic-md/mcp` npm publish (parallel track, non-blocking)

## Blocked

- (none)
