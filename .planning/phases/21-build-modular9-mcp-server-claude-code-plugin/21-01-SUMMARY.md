---
phase: 21-build-modular9-mcp-server-claude-code-plugin
plan: 01
subsystem: api-key-auth
tags: [auth, bearer-token, drizzle-migration, api-route, security]
requires:
  - src/lib/db/schema.ts (users table for FK target)
  - src/lib/auth.ts (getSessionUserId for session-only key management)
  - src/lib/db/index.ts (db client with schema binding)
provides:
  - apiKeys Drizzle table + SQL migration 0004_elite_xorn.sql
  - resolveApiKeyUserId (@/lib/api-key-auth) for dual-auth route handlers
  - /api/api-keys route: GET list, POST create, DELETE revoke
affects:
  - All future /api/* routes that want Bearer-token dual auth (call resolveApiKeyUserId)
tech-stack:
  added:
    - Node.js built-in crypto (sha256 + timingSafeEqual + randomBytes)
  patterns:
    - Dual auth inside route handlers (not middleware — middleware.ts excludes /api)
    - Server-side key generation with one-time plaintext return
    - IDOR protection via (id AND userId) scoping on DELETE
key-files:
  created:
    - src/lib/api-key-auth.ts
    - src/app/api/api-keys/route.ts
    - drizzle/migrations/0004_elite_xorn.sql
    - drizzle/migrations/meta/0004_snapshot.json
  modified:
    - src/lib/db/schema.ts (added apiKeys table)
    - drizzle/migrations/meta/_journal.json (migration journal entry)
decisions:
  - m9_ prefix is display-only — stripped in resolveApiKeyUserId before hashing
  - /api/api-keys uses getSessionUserId only (not dual auth) — prevents key escalation (T-21-05)
  - hashed_key indexed (btree) for fast lookup on every Bearer-authed request
metrics:
  started: 2026-04-14T19:28:00Z
  completed: 2026-04-14T19:31:09Z
  duration: ~3 min
  tasks: 2
  files_created: 4
  files_modified: 2
requirements_complete: [M9-AUTH-01, M9-AUTH-02, M9-AUTH-03, M9-AUTH-04]
---

# Phase 21 Plan 01: API Key Authentication Foundation Summary

SHA-256 hashed Bearer-token API key system for headless access: Drizzle `apiKeys` table, `resolveApiKeyUserId` utility, and `/api/api-keys` CRUD route with one-time plaintext key generation.

## What Shipped

Foundational auth layer enabling all subsequent MCP server + Claude Code plugin work in Phase 21. Users can now create, list, and revoke API keys through the browser; downstream API routes will accept Bearer tokens by calling `resolveApiKeyUserId(request)` before falling back to session auth.

### Components

**Drizzle `apiKeys` table** — columns: `id` (uuid PK), `user_id` (uuid FK → users, cascade delete), `name` (text), `hashed_key` (text, btree-indexed), `created_at` (timestamp default now), `last_used_at` (nullable timestamp). Generated migration `drizzle/migrations/0004_elite_xorn.sql` with `CREATE TABLE "api_keys"`, FK constraint, and `api_keys_hashed_key_idx` index.

**`resolveApiKeyUserId(request)` utility** at `src/lib/api-key-auth.ts`:
- Reads `Authorization: Bearer <key>` header
- Strips optional `m9_` display prefix
- SHA-256 hashes the raw key, looks up `apiKeys` by `hashed_key`
- Uses `crypto.timingSafeEqual` as defense-in-depth even after the DB match
- Fire-and-forget updates `last_used_at` for observability
- Returns `userId` on success or `null` on any failure path

**`/api/api-keys` route** at `src/app/api/api-keys/route.ts`:
- `GET` — lists the session user's keys; response includes `id`, `name`, `createdAt`, `lastUsedAt`; never exposes `hashed_key`
- `POST` — generates a 256-bit key server-side via `randomBytes(32).toString("hex")`, stores only the sha256 hash, returns `{ id, name, createdAt, key: "m9_<hex>" }` ONCE with 201
- `DELETE` — revokes a key scoped by `(id AND userId)` to prevent IDOR; returns 404 if the key doesn't belong to the caller
- Zod validation on POST body (`name: 1-100 chars`) and DELETE body (`id: uuid`)
- Session-auth only (`getSessionUserId`) — intentional: API keys cannot create or delete other API keys (T-21-05 mitigation)

## Commits

- `920ba3d` — feat(21-01): add apiKeys table + migration for Bearer auth
- `e8f266d` — feat(21-01): add resolveApiKeyUserId utility + /api/api-keys CRUD route

## Verification

All plan acceptance criteria verified via grep:

```
grep "export const apiKeys = pgTable" src/lib/db/schema.ts       → match (line 206)
grep "api_keys_hashed_key_idx" src/lib/db/schema.ts              → match (line 219)
grep "hashed_key" src/lib/db/schema.ts                           → match (line 214)
ls drizzle/migrations/ | tail -1                                 → 0004_elite_xorn.sql
grep "export async function resolveApiKeyUserId" …api-key-auth.ts → match (line 31)
grep "timingSafeEqual" …api-key-auth.ts                          → match (lines 13, 58)
grep "randomBytes" …api-keys/route.ts                            → match (lines 18, 74)
grep "createHash.*sha256" …api-keys/route.ts                     → match (line 75)
grep "export async function GET" …api-keys/route.ts              → match (line 32)
grep "export async function POST" …api-keys/route.ts             → match (line 54)
grep "export async function DELETE" …api-keys/route.ts           → match (line 107)
grep "force-dynamic" …api-keys/route.ts                          → match (line 26)
```

Migration SQL content verified: contains `CREATE TABLE "api_keys"`, FK with `ON DELETE cascade`, and `CREATE INDEX "api_keys_hashed_key_idx"`.

TypeScript `tsc --noEmit`: no errors introduced by either new file. All reported errors are pre-existing (test runner types, `packages/cli`, `packages/mcp` tsup configs) and unrelated to this plan's scope.

## Threat Model Compliance

All plan threats with `mitigate` disposition are implemented:

| Threat ID | Mitigation | Location |
|-----------|-----------|----------|
| T-21-01 (timing attack) | `timingSafeEqual` on hash buffers | `api-key-auth.ts:58` |
| T-21-02 (info disclosure) | Plaintext returned once in POST only; GET never selects `hashedKey` | `route.ts:38-43, 77-88` |
| T-21-03 (IDOR on revoke) | DELETE `where` is `(id AND userId)` | `route.ts:125` |
| T-21-04 (brute force) | `randomBytes(32)` → 256-bit entropy | `route.ts:74` |
| T-21-05 (key escalation) | Route uses `getSessionUserId` only, never `resolveApiKeyUserId` | `route.ts:33, 56, 109` |

## Deviations from Plan

None — plan executed exactly as written. The plan's inline code snippets matched the final implementation; the `m9_` prefix handling was already specified in the plan's action block (Task 2).

Observability suggestions flagged by the Vercel plugin (logging/error tracking) were not applied: the existing reference route `src/app/api/executions/route.ts` has no logging either, so adding ad-hoc `console.log` here would break codebase consistency. Cross-cutting observability is out of scope for this plan.

## Threat Flags

None. No new trust boundaries, network endpoints, or file-access surface beyond what the plan's `<threat_model>` already covers. The `/api/api-keys` endpoint is session-auth only (no new Bearer-auth surface — that comes in later plans when tools call `resolveApiKeyUserId`).

## Known Stubs

None. All code paths are wired end-to-end: schema → migration → utility → route handlers. No placeholder empty returns, mock data, or TODOs. Users can (after running the migration on a real DB) immediately exercise POST/GET/DELETE from a browser session.

## Next Plan Dependencies

Subsequent Phase 21 plans can now:
- Call `resolveApiKeyUserId(request)` in any API route to accept Bearer tokens
- Build the settings UI page at `src/app/(platform)/settings/api-keys/page.tsx` against the `/api/api-keys` route (Plan 21-02 or similar)
- Use `m9_<hex>` as the MODULAR9_API_KEY value in `.claude/settings.json`

## Self-Check: PASSED

Files verified on disk:
- FOUND: src/lib/db/schema.ts (modified, contains apiKeys table)
- FOUND: src/lib/api-key-auth.ts
- FOUND: src/app/api/api-keys/route.ts
- FOUND: drizzle/migrations/0004_elite_xorn.sql
- FOUND: drizzle/migrations/meta/0004_snapshot.json

Commits verified in `git log`:
- FOUND: 920ba3d feat(21-01): add apiKeys table + migration for Bearer auth
- FOUND: e8f266d feat(21-01): add resolveApiKeyUserId utility + /api/api-keys CRUD route
