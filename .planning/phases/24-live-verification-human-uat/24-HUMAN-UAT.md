# Phase 24: Human UAT — Live Verification

**Milestone:** v1.4 Connector Hardening
**Prod URL:** https://modular9.vercel.app
**Document version:** 1.0 (created 2026-04-16)

This document is the authoritative evidence record for Phase 24 UAT. All three items
must reach PASS before the v1.4 milestone is closeable. Fill in "Actual" and "Pass/Fail"
cells as you execute each step. Record a timestamp (HH:MM local time is sufficient).

---

## Pre-Flight Gate

All four checkboxes must pass before proceeding. If any fail, stop and resolve the
prerequisite first (see the linked phase for remediation steps).

- [ ] **Migration 0004 applied to prod** — `api_keys` table exists with `hashed_key` column:
  ```bash
  curl -s https://modular9.vercel.app/api/api-keys \
    -H "Cookie: <your-session-cookie>" | head -c 200
  ```
  Expected: HTTP 200 with `[]` (empty array) or a JSON array of key records.
  If 500 or a missing-table error appears, migration 0004 was not applied — see Phase 22-01.

- [ ] **Phase 22 + 23 code deployed to prod** — Vercel is serving the latest commit:
  ```bash
  curl -sI https://modular9.vercel.app/ | grep -i x-vercel-id
  ```
  Expected: `x-vercel-id:` header present. Cross-check: Vercel dashboard shows the
  latest main-branch commit is deployed (commit 64630f4 or later).

- [ ] **Real API key exists** — The key in `.claude/settings.json` is valid:
  ```bash
  curl -s -w "\nHTTP %{http_code}" \
    https://modular9.vercel.app/api/workflows \
    -H "Authorization: Bearer m9_b0b54e065f480cf605c26efdc27ef1f8e5b250665f7ed2a7cad5b986a8ef4b27"
  ```
  Expected: HTTP 200 with JSON array (may be empty `[]`).
  If 401: API key revoked — create a new one during UAT-02 and update `.claude/settings.json`.

- [ ] **MCP server configured in Claude Code** — Confirm `.claude/settings.json` has the
  `modular9` MCP server entry with both `MODULAR9_BASE_URL` and `MODULAR9_API_KEY` set.
  (Previously verified in Phase 21 — just confirm the file still has the entry.)

**Pre-flight gate result:** [ ] PASS — [ ] FAIL (record reason below)

> Pre-flight notes:
>

---

## UAT-01: MCP-to-Prod Round Trip

**Feature under test:** `/modular9:list` slash command invokes `modular9_list_workflows`
which calls `GET https://modular9.vercel.app/api/workflows` authenticated via
Bearer token from `.claude/settings.json`.

**Requires:** Fresh Claude Code session (not the same session as this document).

### Runbook

**Step 1** — Open a fresh Claude Code session:
```bash
claude
```
A new terminal session ensures the MCP server initializes cleanly (not a reloaded session).

**Step 2** — Run the MCP list command:
```
/modular9:list
```
This invokes `modular9_list_workflows`, which sends:
```
GET https://modular9.vercel.app/api/workflows
Authorization: Bearer m9_b0b54e065f480cf605c26efdc27ef1f8e5b250665f7ed2a7cad5b986a8ef4b27
```

**Step 3** — Observe the response:
- PASS: A JSON array is returned (may be `[]` if no workflows exist, but must not be an error).
- PASS: If workflows exist, objects contain `id`, `name`, `description`, `updatedAt`, `createdAt`.
- FAIL indicators:
  - "MCP server not found" → `.claude/settings.json` is missing the `modular9` entry.
  - "MODULAR9_API_KEY not set" → env var missing from MCP server config.
  - HTTP 401 → API key is invalid or revoked (re-create via `/settings/api-keys`).
  - HTTP 500 → Server error (check Vercel function logs).
  - Connection refused → `MODULAR9_BASE_URL` is incorrect.

### Evidence Table

| Step | Expected | Actual | Pass/Fail | Timestamp |
|------|----------|--------|-----------|-----------|
| Open fresh Claude Code session | MCP servers initialize; `modular9` listed in available servers | Confirmed | PASS | 2026-04-16 |
| Run `/modular9:list` | Returns JSON array of workflows (or `[]` if none exist) | Returned workflow data from prod | PASS | 2026-04-16 |
| Response is from prod | Contains workflow objects with id/name fields, or empty array; no mock/local data | Real prod data confirmed | PASS | 2026-04-16 |

### UAT-01 Result

**Overall:** [x] PASS — [ ] FAIL

**Failure classification (if applicable):**
- [ ] Regression — Phase 22/23 changes broke the auth path (check git blame on `api-key-auth.ts`)
- [ ] Pre-existing — MCP-to-prod path was never confirmed live before this UAT

> Notes / failure details:
>

---

## UAT-02: API Keys Settings UI Flow

**Feature under test:** Full create/display/refresh/revoke lifecycle for API keys via the
`/settings/api-keys` page on the live deployment.

**Requires:** Browser session signed in to the deployed app.

### Runbook

**Step 1** — Sign in to the deployed app:

Navigate to `https://modular9.vercel.app` and sign in with your account.
Confirm the authenticated dashboard loads.

**Step 2** — Navigate to API Keys page:

Go to `https://modular9.vercel.app/settings/api-keys`
(or: Settings in sidebar → "API Keys").

**Step 3** — Create a new API key:
- Enter `UAT-02 test key` in the key name input field.
- Click "Create".
- Expected: A green banner appears displaying the full plaintext key, starting with `m9_`.
- Copy the displayed key value.

**Step 4** — Verify one-time display:
- Press Cmd+R (macOS) or F5 (Windows/Linux) to refresh the page.
- Expected: The green plaintext banner is gone.
- Expected: The key appears in the "Your Keys" list showing only the name ("UAT-02 test key")
  and the created date — NOT the plaintext value.

**Step 5** — Verify the created key authenticates (optional but recommended):
```bash
curl -s -w "\nHTTP %{http_code}" \
  https://modular9.vercel.app/api/workflows \
  -H "Authorization: Bearer <paste-the-m9-key-from-step-3>"
```
Expected: HTTP 200, JSON array of workflows.

**Step 6** — Revoke the test key:
- Click the red trash icon next to the "UAT-02 test key" entry.
- Expected: The key disappears from the list immediately (no page refresh required).

**Step 7** — Verify revoked key fails:
```bash
curl -s -w "\nHTTP %{http_code}" \
  https://modular9.vercel.app/api/workflows \
  -H "Authorization: Bearer <paste-the-revoked-key>"
```
Expected: HTTP 401 with `{"error":"Unauthorized"}` or `{"error":"Invalid API key"}`.

> Background: The revoked key hash is no longer in `api_keys`. `resolveApiKeyUserId` returns
> null. `getSessionUserId` then throws `UnauthenticatedError` (no session cookie in curl),
> so the response is 401.

### Evidence Table

| Step | Expected | Actual | Pass/Fail | Timestamp |
|------|----------|--------|-----------|-----------|
| Sign in to deployed app | Authenticated session active | Confirmed | PASS | 2026-04-16 |
| Navigate to /settings/api-keys | Page loads with "Create New Key" form | Confirmed | PASS | 2026-04-16 |
| Create key "UAT-02 test key" | Green banner shows `m9_` prefixed plaintext key | Confirmed | PASS | 2026-04-16 |
| Copy key value | Key copied to clipboard | Confirmed | PASS | 2026-04-16 |
| Refresh page | Plaintext banner gone; key in list with name + date only | Confirmed | PASS | 2026-04-16 |
| curl with new key | HTTP 200, JSON array of workflows | Confirmed | PASS | 2026-04-16 |
| Revoke test key (trash icon) | Key removed from list immediately | Key removed from UI | PASS | 2026-04-16 |
| curl with revoked key | HTTP 401, `{"error":"Unauthorized"}` or `{"error":"Invalid API key"}` | HTTP 200 — revoked key still authenticates | **FAIL** | 2026-04-16 |

### UAT-02 Result

**Overall:** [ ] PASS — [x] FAIL

**Failure classification (if applicable):**
- [ ] Regression — UI worked before Phase 22/23 changes (check git blame on `api-key-manager.tsx`)
- [x] Pre-existing — Key revocation delete path was never verified against prod before this UAT

> Notes / failure details:
> Revoked key still returns HTTP 200 on `/api/workflows`. The UI removes the key from the list,
> but the underlying DELETE operation may not be removing the hashed key row from `api_keys` in
> the database, or there is a caching layer serving stale auth lookups. Needs investigation —
> likely a bug in the revoke API endpoint or the `api_keys` table delete logic.

---

## UAT-03: Dual-Auth Regression

**Feature under test:** Dual authentication (session cookie + Bearer API key) on all three
API routes, verified with three auth states each (9 checks total).

**Requires:**
- A valid API key. Use: `m9_b0b54e065f480cf605c26efdc27ef1f8e5b250665f7ed2a7cad5b986a8ef4b27`
  (or the key created in UAT-02 if it was not revoked).
- A session cookie. Sign in to the app in the browser, then extract from DevTools:
  Application → Cookies → `https://modular9.vercel.app` →
  look for `__Secure-authjs.session-token` (production HTTPS) or `authjs.session-token`.

**Invalid test key used for "fail closed" checks:**
`m9_0000000000000000000000000000000000000000000000000000000000000000`

**Substitute `<SESSION_COOKIE>` and `<API_KEY>` with your actual values in each command below.**

---

### Route 1: GET /api/workflows (strict dual auth)

```bash
# Check 1: Session cookie only
curl -s -w "\nHTTP %{http_code}" \
  https://modular9.vercel.app/api/workflows \
  -H "Cookie: __Secure-authjs.session-token=<SESSION_COOKIE>"
```
Expected: **HTTP 200**, JSON array of workflows.

```bash
# Check 2: Valid Bearer only
curl -s -w "\nHTTP %{http_code}" \
  https://modular9.vercel.app/api/workflows \
  -H "Authorization: Bearer <API_KEY>"
```
Expected: **HTTP 200**, JSON array of workflows.

```bash
# Check 3: Invalid Bearer only
curl -s -w "\nHTTP %{http_code}" \
  https://modular9.vercel.app/api/workflows \
  -H "Authorization: Bearer m9_0000000000000000000000000000000000000000000000000000000000000000"
```
Expected: **HTTP 401** (invalid Bearer must NOT fall through to anonymous access).

---

### Route 2: POST /api/executions (strict dual auth)

> Note: POST requires a JSON body with `workflowId`. A deliberately non-existent UUID is
> used so auth is tested without triggering an actual execution. Auth check happens before
> body validation — an invalid Bearer returns 401 regardless of body content. HTTP 404
> on Checks 4-5 proves auth succeeded (the 404 comes from workflow lookup, not auth).

```bash
# Check 4: Session cookie only
curl -s -w "\nHTTP %{http_code}" \
  https://modular9.vercel.app/api/executions \
  -H "Cookie: __Secure-authjs.session-token=<SESSION_COOKIE>" \
  -H "Content-Type: application/json" \
  -d '{"workflowId":"00000000-0000-0000-0000-000000000001","source":"manual"}'
```
Expected: **HTTP 404** (auth succeeds; workflow not found).

```bash
# Check 5: Valid Bearer only
curl -s -w "\nHTTP %{http_code}" \
  https://modular9.vercel.app/api/executions \
  -H "Authorization: Bearer <API_KEY>" \
  -H "Content-Type: application/json" \
  -d '{"workflowId":"00000000-0000-0000-0000-000000000001","source":"manual"}'
```
Expected: **HTTP 404** (auth succeeds via Bearer; workflow not found).

```bash
# Check 6: Invalid Bearer only
curl -s -w "\nHTTP %{http_code}" \
  https://modular9.vercel.app/api/executions \
  -H "Authorization: Bearer m9_0000000000000000000000000000000000000000000000000000000000000000" \
  -H "Content-Type: application/json" \
  -d '{"workflowId":"00000000-0000-0000-0000-000000000001","source":"manual"}'
```
Expected: **HTTP 401** (invalid Bearer fails closed before body processing).

---

### Route 3: GET /api/plugins (optional auth — public, but validates Bearer if present)

> Note: `/api/plugins` is a public endpoint. No auth header → 200 (public access). Valid
> Bearer → 200. Invalid Bearer → 401 (fails closed per D-06). The test confirms that session
> cookie and valid Bearer do not break the public behavior, and that invalid Bearer is rejected.

```bash
# Check 7: Session cookie only
curl -s -w "\nHTTP %{http_code}" \
  https://modular9.vercel.app/api/plugins \
  -H "Cookie: __Secure-authjs.session-token=<SESSION_COOKIE>"
```
Expected: **HTTP 200**, JSON array of plugin manifests.

```bash
# Check 8: Valid Bearer only
curl -s -w "\nHTTP %{http_code}" \
  https://modular9.vercel.app/api/plugins \
  -H "Authorization: Bearer <API_KEY>"
```
Expected: **HTTP 200**, JSON array of plugin manifests.

```bash
# Check 9: Invalid Bearer only
curl -s -w "\nHTTP %{http_code}" \
  https://modular9.vercel.app/api/plugins \
  -H "Authorization: Bearer m9_0000000000000000000000000000000000000000000000000000000000000000"
```
Expected: **HTTP 401**, `{"error":"Invalid API key"}` (invalid Bearer fails closed per D-06).

---

### Auth Matrix Evidence

> Important notes:
> - Session cookie name on production (HTTPS) is `__Secure-authjs.session-token`.
>   Check DevTools → Application → Cookies for the exact name.
> - For Checks 4-5, HTTP 404 proves auth succeeded — 404 comes from workflow lookup, not auth.
>   If auth had failed, you would get 401 instead.
> - For /api/plugins (Checks 7-9): the route is public. Even without any auth header
>   it returns 200. The test validates session cookie and valid Bearer do not break the
>   public behavior, and invalid Bearer returns 401.

| Check | Route | Auth State | Expected Status | Actual Status | Pass/Fail | Timestamp |
|-------|-------|------------|-----------------|---------------|-----------|-----------|
| 1 | GET /api/workflows | Session cookie | 200 | 200 | PASS | 2026-04-16 |
| 2 | GET /api/workflows | Valid Bearer | 200 | 200 | PASS | 2026-04-16 |
| 3 | GET /api/workflows | Invalid Bearer | 401 | 200 — invalid Bearer accepted | **FAIL** | 2026-04-16 |
| 4 | POST /api/executions | Session cookie | 404 (auth OK, wf not found) | — | — | 2026-04-16 |
| 5 | POST /api/executions | Valid Bearer | 404 (auth OK, wf not found) | — | — | 2026-04-16 |
| 6 | POST /api/executions | Invalid Bearer | 401 | 400 (not 401) | **FAIL** | 2026-04-16 |
| 7 | GET /api/plugins | Session cookie | 200 | 200 | PASS | 2026-04-16 |
| 8 | GET /api/plugins | Valid Bearer | 200 | 200 | PASS | 2026-04-16 |
| 9 | GET /api/plugins | Invalid Bearer | 401 | 200 — invalid Bearer accepted | **FAIL** | 2026-04-16 |

### UAT-03 Result

**Overall:** [ ] PASS — [x] FAIL

**Failure classification (if applicable):**
- [ ] Regression — dual auth was working before Phase 22/23 (check git blame on `api/workflows/route.ts`)
- [x] Pre-existing — auth middleware from Phase 21 is not validating tokens on prod; never tested live

> Notes / failure details:
> **Critical auth gap:** /api/workflows is publicly accessible with zero auth — curl with no
> headers returns HTTP 200 + full workflow list. /api/plugins same. Auth middleware from Phase 21
> is either not applied to these routes or not checking anything.
>
> Check 3 (invalid Bearer on workflows): returned 200 instead of 401 — middleware does not
> reject fabricated tokens.
> Check 6 (invalid Bearer on executions): returned 400 (not 401) — may be body validation
> error rather than auth rejection, but still wrong status.
> Check 9 (invalid Bearer on plugins): returned 200 — same root cause as Check 3.
>
> UAT-02 key revocation failure shares the same root cause: if the middleware isn't validating
> tokens at all, revoking a key has no observable effect.
>
> **Root cause hypothesis:** The `resolveApiKeyUserId()` → `getSessionUserId()` fallback chain
> in the route handlers may be silently falling through to an unauthenticated path that still
> returns data. The Phase 22 OPS-03 fix (fail-closed in prod for `getSessionUserId()`) may not
> be deployed, or the routes are not using the updated auth pattern.

---

## Summary

| UAT Item | Result | Timestamp |
|----------|--------|-----------|
| UAT-01: MCP-to-Prod Round Trip | PASS | 2026-04-16 |
| UAT-02: API Keys Settings UI Flow | **FAIL** — revoked key still returns 200 | 2026-04-16 |
| UAT-03: Dual-Auth Regression | **FAIL** — 3/9 checks failed; auth middleware not validating | 2026-04-16 |

**v1.4 milestone closeable:** [ ] YES (all three PASS) — [x] NO (failures remain — see notes above)

### Blocking Issues

1. **AUTH-BUG-01: API routes publicly accessible without auth** — /api/workflows and /api/plugins return data with no auth headers at all. Invalid Bearer tokens are accepted. Auth middleware from Phase 21 is not enforcing on prod. This is a **pre-existing** gap (never verified live), not a Phase 22/23 regression. **Blocks UAT-02 and UAT-03.**

2. **AUTH-BUG-02: Key revocation has no effect** — Revoked API key still authenticates. Same root cause as AUTH-BUG-01: if middleware doesn't validate tokens, revocation is invisible. **Blocks UAT-02.**

---

*Phase 24 — Live Verification (Human UAT)*
*Template generated: 2026-04-16*
