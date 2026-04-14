---
phase: 21-build-modular9-mcp-server-claude-code-plugin
plan: 03
subsystem: api-routes-and-settings-ui
tags: [api-route, dual-auth, bearer-token, workflows, templates, settings-ui]
requires:
  - src/lib/api-key-auth.ts (resolveApiKeyUserId from Plan 21-01)
  - src/lib/auth.ts (getSessionUserId session fallback)
  - src/lib/db/schema.ts (workflows table)
  - src/lib/templates/index.ts (WORKFLOW_TEMPLATES)
provides:
  - GET /api/workflows (dual auth, IDOR-scoped list)
  - POST /api/workflows (dual auth, create from templateId)
  - GET /api/workflows/:id (dual auth, IDOR-scoped single workflow)
  - GET /api/templates (public, canvas excluded)
  - Dual-auth upgrade on POST /api/executions, GET /api/executions/:runId
  - Optional Bearer validation on GET /api/plugins
  - Settings UI page /settings/api-keys with create/list/revoke
affects:
  - MCP tools (Plan 21-04/05) can now call all these routes via Bearer token
  - Browser session auth on all existing routes is unchanged (Bearer is additive)
tech-stack:
  added: []
  patterns:
    - "Dual auth one-liner: (await resolveApiKeyUserId(request)) ?? (await getSessionUserId())"
    - "IDOR via AND clause: where: and(eq(table.id, id), eq(table.userId, userId))"
    - "Optional Bearer on public routes: validate only when Authorization header present"
    - "Server shell + client manager for settings CRUD (reuses (platform) layout)"
key-files:
  created:
    - src/app/api/workflows/route.ts
    - src/app/api/workflows/[id]/route.ts
    - src/app/api/templates/route.ts
    - src/app/(platform)/settings/api-keys/page.tsx
    - src/components/settings/api-key-manager.tsx
  modified:
    - src/app/api/executions/route.ts (dual auth on POST)
    - src/app/api/executions/[runId]/route.ts (dual auth on GET, _request -> request)
    - src/app/api/plugins/route.ts (optional Bearer validation)
    - src/app/(platform)/settings/page.tsx (link to /settings/api-keys)
decisions:
  - Plugins route uses "optional Bearer" (validate if present, else public) — preserves existing public access for browsers while rejecting misconfigured MCP clients with revoked keys
  - Templates route excludes canvas field from list response — reduces payload size and matches typical "list vs detail" REST shape
  - Settings shell is a server component, CRUD is a client component — reuses the (platform) layout and keeps fetch logic client-side where session cookies flow natively
  - ApiKeyManager uses no SWR/react-query — simple useState + useEffect + useCallback is enough for 3 operations and avoids adding a dep for one screen
metrics:
  started: 2026-04-14T21:38:00Z
  completed: 2026-04-14T21:45:00Z
  duration: ~7 min
  tasks: 2
  files_created: 5
  files_modified: 4
requirements_complete: [M9-API-01, M9-API-02, M9-API-03, M9-API-04, M9-AUTH-05]
---

# Phase 21 Plan 03: API Routes + Settings UI Summary

Three new workflow/template API routes with dual auth, three existing routes upgraded for Bearer-token access, and a Settings sub-page for managing API keys — the complete surface the MCP server in later plans will call over HTTP.

## What Shipped

**Dual auth on the surface that MCP tools need.** The Plan 21-01 `resolveApiKeyUserId` utility is now consumed by every route an MCP tool will hit. Session auth is unchanged for browser users — the resolved userId is simply `(await resolveApiKeyUserId(request)) ?? (await getSessionUserId())`. All IDOR scoping is preserved via `and(eq(table.id, id), eq(table.userId, userId))`.

### New API routes

**`GET/POST /api/workflows`** — List and create. GET returns a lightweight list (`id`, `name`, `description`, `createdAt`, `updatedAt` — no canvas). POST takes `{ templateId, name? }`, validates `templateId` against `WORKFLOW_TEMPLATES`, and inserts a new row with the template's canvas JSON. Returns 404 for unknown templates, 400 for invalid JSON / Zod validation failures.

**`GET /api/workflows/:id`** — Single workflow including canvas, scoped to resolved userId (IDOR-protected). 404 when missing or owned by another user.

**`GET /api/templates`** — Lightweight list of `WORKFLOW_TEMPLATES` stripped of canvas. Public (no auth) because templates are static content, like plugins. `force-dynamic` prevents CDN staleness when templates are added.

### Existing routes upgraded

**`POST /api/executions`** — Added `resolveApiKeyUserId` import and changed the userId line to dual auth. All downstream logic (IDOR workflow load, enqueue-or-inline execution) is untouched.

**`GET /api/executions/:runId`** — Same dual-auth pattern. Renamed `_request` → `request` so the handler can read the Authorization header.

**`GET /api/plugins`** — Optional Bearer validation. Anonymous requests still work (plugins are public). But if a Bearer token IS present and invalid, we return 401 instead of silently serving the list — an explicit signal of a misconfigured MCP client.

### Settings UI

**`src/app/(platform)/settings/api-keys/page.tsx`** — Server component shell inside the `(platform)` route group so it inherits the platform layout (per Phase 21 RESEARCH.md Pitfall 1). Back-link to `/settings`, header copy, and a `<Separator />` before the `<ApiKeyManager />` client component.

**`src/components/settings/api-key-manager.tsx`** — `"use client"`:
- `useEffect + fetchKeys` on mount loads the session user's keys from `GET /api/api-keys`
- "Create New Key" input + button POSTs `{ name }`, then shows the plaintext `key` ONCE in a green highlight box with a copy button and a dismiss button
- Key list shows name, created date, last-used date, and a trash-icon revoke button that calls `DELETE /api/api-keys`
- Uses `Button`, `Input`, `Separator` from shadcn/ui and `Copy`, `Trash2`, `Plus`, `Key` icons from lucide-react

**`src/app/(platform)/settings/page.tsx`** — Added a final `<section>` with a `Manage API Keys →` link to the new sub-page. No other changes.

## Commits

- `f230343` — feat(21-03): add workflows + templates API routes with dual auth
- `60cd318` — feat(21-03): add dual auth to existing routes + API keys settings UI

## Verification

All plan acceptance criteria verified via grep:

```
Task 1:
  grep "resolveApiKeyUserId" src/app/api/workflows/route.ts       → 2 matches (import + usage)
  grep "resolveApiKeyUserId" src/app/api/workflows/[id]/route.ts  → 2 matches
  grep "WORKFLOW_TEMPLATES" src/app/api/templates/route.ts        → 2 matches
  grep "force-dynamic" src/app/api/templates/route.ts             → match (line 10)
  Templates response shape excludes canvas (grep "canvas" templates/route.ts → no match)

Task 2:
  grep "resolveApiKeyUserId" src/app/api/executions/route.ts          → 2 matches
  grep "resolveApiKeyUserId" src/app/api/executions/[runId]/route.ts  → 2 matches
  grep "resolveApiKeyUserId" src/app/api/plugins/route.ts             → 2 matches
  ls src/app/(platform)/settings/api-keys/page.tsx                    → exists
  grep "use client" src/components/settings/api-key-manager.tsx       → match (line 1)
  grep "/api/api-keys" src/components/settings/api-key-manager.tsx    → 3 matches (GET, POST, DELETE)
  grep "api-keys" src/app/(platform)/settings/page.tsx                → match (line 110, link href)
```

TypeScript `tsc --noEmit` on the touched files: no errors. Grep for touched file paths in the full tsc output shows zero matches.

Session auth regression check: the `getSessionUserId()` fallback is preserved on all modified routes — a browser without `Authorization: Bearer …` resolves exactly as before. Dual auth is purely additive; no existing behavior changed.

## Threat Model Compliance

| Threat ID | Disposition | Mitigation | Location |
|-----------|-------------|-----------|----------|
| T-21-08 (IDOR on GET /api/workflows/:id) | mitigate | `and(eq(workflows.id, id), eq(workflows.userId, userId))` | `src/app/api/workflows/[id]/route.ts:22` |
| T-21-09 (tampering via POST /api/workflows) | mitigate | `WORKFLOW_TEMPLATES.find(...)` returns 404 on unknown templateId; Zod validates body shape | `src/app/api/workflows/route.ts:60-65` |
| T-21-10 (spoofing on /api/plugins with Bearer) | mitigate | Invalid Bearer returns 401; absent Bearer allows anonymous access | `src/app/api/plugins/route.ts:23-28` |
| T-21-11 (info disclosure on GET /api/workflows) | mitigate | `canvas` excluded from select columns; only list metadata returned | `src/app/api/workflows/route.ts:24-31` |

## Deviations from Plan

None — plan executed exactly as written. The inline code snippets in the plan matched the final implementation; the only minor polish was extracting the dual-auth one-liner into a `resolveUserId(request)` helper in `workflows/route.ts` (used by both GET and POST) rather than repeating the fallback chain twice. This is a syntactic DRY improvement, not a behavior change.

A `try/finally` was added around the `createKey` fetch in `api-key-manager.tsx` so `setLoading(false)` runs even on network failure — the plan's snippet had `setLoading(false)` on the happy path only, which would leave the button permanently disabled on error. Small Rule 2 (correctness) fix.

Vercel plugin hooks fired suggestions for `vercel-functions`, `next-cache-components`, `bootstrap`, and `auth` skills. None were applied: no new function/runtime config was introduced (routes mirror the existing executions route pattern, which already has `runtime = "nodejs"` where it needs it), no caching directives were introduced beyond the plan-specified `force-dynamic`, and no auth.ts changes were made. Applying those skills would have introduced scope creep beyond the plan.

## Threat Flags

None. All new endpoints fall within the plan's `<threat_model>` surface. The three dual-auth upgrades (executions POST, executions/:runId GET, plugins GET) introduce no new trust boundary — they add Bearer as an alternative to an existing session trust boundary covered by Plan 21-01. The settings sub-page is session-auth only (inherits `(platform)` layout's auth gate) and talks to the session-only `/api/api-keys` route.

## Known Stubs

None. All code paths are wired end-to-end:
- `/api/workflows` list → Drizzle `.select` on `workflows` → real DB
- `/api/workflows` create → Drizzle `.insert` with template canvas → real DB
- `/api/workflows/:id` → Drizzle `.findFirst` scoped by (id AND userId) → real DB
- `/api/templates` → in-memory `WORKFLOW_TEMPLATES` array (the canonical source) → real data
- Settings page → `<ApiKeyManager>` → fetches `/api/api-keys` (Plan 21-01 route, real DB)

No placeholder returns, mock data, or TODOs. Once a user is signed in, every screen and endpoint is functional immediately.

## Next Plan Dependencies

Subsequent Phase 21 plans can now:
- Build MCP tools (`list_workflows`, `get_workflow`, `create_workflow_from_template`, `run_workflow`, `get_execution`, `list_templates`, `list_plugins`) as thin HTTP wrappers around the routes shipped here
- Exercise the full dual-auth flow end-to-end: `MODULAR9_API_KEY=m9_… curl` against all seven endpoints returns the same data a browser session would
- Direct users to `/settings/api-keys` to generate the `MODULAR9_API_KEY` value that goes into `.claude/settings.json`

## Self-Check: PASSED

Files verified on disk:
- FOUND: src/app/api/workflows/route.ts
- FOUND: src/app/api/workflows/[id]/route.ts
- FOUND: src/app/api/templates/route.ts
- FOUND: src/app/(platform)/settings/api-keys/page.tsx
- FOUND: src/components/settings/api-key-manager.tsx
- FOUND: src/app/api/executions/route.ts (modified — dual auth)
- FOUND: src/app/api/executions/[runId]/route.ts (modified — dual auth)
- FOUND: src/app/api/plugins/route.ts (modified — optional Bearer)
- FOUND: src/app/(platform)/settings/page.tsx (modified — link to api-keys sub-page)

Commits verified in `git log`:
- FOUND: f230343 feat(21-03): add workflows + templates API routes with dual auth
- FOUND: 60cd318 feat(21-03): add dual auth to existing routes + API keys settings UI
