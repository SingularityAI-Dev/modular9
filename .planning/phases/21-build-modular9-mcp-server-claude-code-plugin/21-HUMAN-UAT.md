---
status: partial
phase: 21-build-modular9-mcp-server-claude-code-plugin
source: [21-VERIFICATION.md]
started: 2026-04-14T22:15:00Z
updated: 2026-04-14T22:15:00Z
---

## Current Test

[awaiting human testing]

## Tests

### 1. End-to-end MCP tool call via Claude Code CLI
expected: Start Claude Code with .claude/settings.json loaded, set MODULAR9_API_KEY to a real generated key, invoke `/modular9:list` and verify a real workflow list is returned from https://vulpin-modular-nine.vercel.app (or localhost). Confirm the MCP process is spawned by Claude Code and that `tools/list` surfaces 8 modular9_* tools.
result: [pending]

### 2. Apply migration 0004_elite_xorn.sql against target Postgres
expected: Run `npm run db:migrate` with DATABASE_URL pointing at the production/staging DB. Migration applies cleanly, `api_keys` table exists with `api_keys_hashed_key_idx` index. Subsequent POST /api/api-keys creates a row; GET lists it; DELETE removes it.
result: [pending]

### 3. Generate API key via /settings/api-keys and confirm one-time display
expected: Sign in to a platform session, navigate to /settings/api-keys, click Create with a name, confirm a plaintext `m9_<hex>` key is displayed in a green box with a copy button. Refresh — key must NOT appear again in the GET list response. Revoke via trash icon — key row disappears.
result: [pending]

### 4. Dual auth regression — session + Bearer both work on /api/workflows
expected: (1) Browser with active session → GET /api/workflows returns the session user's workflows. (2) curl with `Authorization: Bearer m9_<key>` and no cookies → same list for the key's owner. (3) curl with no auth → empty list (GUEST_USER_ID). (4) curl with `Authorization: Bearer m9_invalid` → falls through on /api/workflows, 401 on /api/plugins (strict path when Bearer is present).
result: [pending]

### 5. Verify packages/modular9-mcp/ builds cleanly in a clean checkout
expected: Fresh clone → `npm install` at repo root → `npm run build` inside packages/modular9-mcp/ → dist/index.js is produced with shebang, 11-12 KB, contains 8 modular9_* tool registrations.
result: [pending]

## Summary

total: 5
passed: 0
issues: 0
pending: 5
skipped: 0
blocked: 0

## Gaps
