---
phase: 22-operational-foundation
plan: 03
subsystem: auth
tags: [auth, security, sentinel, nextauth, ops]

requires:
  - phase: 21
    provides: existing getSessionUserId + GUEST_USER_ID fallback + three insert-site routes
provides:
  - getSessionUserId() fails closed in production (throws UnauthenticatedError)
  - UnauthenticatedError exported named class for catch-and-return-401 pattern
  - assertNonSentinelUserId() runtime guard for DB insert sites
  - Three insert-site routes return 401/403 on unauth instead of writing sentinel
  - 22-OPS-03-DIAGNOSIS.md audit writeup
affects: [phase-23, phase-24, any-future-route-writing-executionHistory]

tech-stack:
  added: []
  patterns:
    - "Production-gated auth fallback (NODE_ENV==='production' triggers throw, dev preserves guest fallback)"
    - "Named error class + instanceof check at route-handler boundary for auth gates"
    - "Runtime assertion guard (assertNonSentinelUserId) before DB insert as defense-in-depth"

key-files:
  created:
    - src/__tests__/security/session-fail-closed.test.ts
    - .planning/phases/22-operational-foundation/22-OPS-03-DIAGNOSIS.md
    - .planning/phases/22-operational-foundation/deferred-items.md
  modified:
    - src/lib/auth.ts
    - src/app/api/executions/route.ts
    - src/app/api/chat/route.ts
    - src/app/api/triggers/webhook/[webhookId]/route.ts

key-decisions:
  - "Gate on NODE_ENV==='production' (Vercel default in prod builds) — preserves local demo flow without environment-specific branches in callers"
  - "Named UnauthenticatedError class (not a tagged union) — callers use familiar try/catch + instanceof; no call-site ergonomic churn"
  - "Webhook route returns 403 (not 401) when trigger.userId is sentinel — the request itself authenticated via HMAC, so Forbidden reflects the resource state, not the request auth state"
  - "assertNonSentinelUserId runs at every insert site as defense-in-depth — even if a future caller derives the sentinel userId some other way, the insert is rejected in prod"

patterns-established:
  - "Auth throw-catch-401 at route handler boundary (reusable across all future API routes writing user-scoped rows)"
  - "Forward-only policy for sentinel data leaks: fix the source, preserve history, verify post-deploy via SQL count"

requirements-completed: [OPS-03]

duration: 12min
completed: 2026-04-15
---

# Phase 22 Plan 03: OPS-03 Sentinel userId Fix Summary

**Hardened `getSessionUserId()` to throw `UnauthenticatedError` in production instead of silently returning the `GUEST_USER_ID` sentinel, updated three insert-site routes to return HTTP 401/403 on unauth, and added a runtime assertion guard plus unit tests (9 cases passing).**

## Performance

- **Duration:** ~12 min
- **Started:** 2026-04-15T22:33:00Z (approx)
- **Completed:** 2026-04-15T22:40:00Z (approx)
- **Tasks:** 2
- **Files modified:** 4 source files + 1 new test + 2 planning docs

## Accomplishments

- `getSessionUserId()` in `src/lib/auth.ts` now fails closed in production (throws `UnauthenticatedError`) — the sentinel `GUEST_USER_ID` can no longer reach `execution_history` or `workflows` writes from the three known insert sites in prod.
- Exported named `UnauthenticatedError` class and `assertNonSentinelUserId()` helper for use across current and future insert sites.
- `src/app/api/executions/route.ts`, `src/app/api/chat/route.ts`, and `src/app/api/triggers/webhook/[webhookId]/route.ts` all catch `UnauthenticatedError` and surface it as HTTP 401 (or 403 for webhook, reflecting the already-HMAC-authenticated request).
- Defense-in-depth: `assertNonSentinelUserId` runs before every `db.insert(executionHistory)` in the three modified files.
- Unit test `src/__tests__/security/session-fail-closed.test.ts` covers 9 cases: error shape, assertion guard across 4 NODE_ENV/userId permutations, and fail-closed behavior across prod/dev/test/session-present.
- Audit writeup `22-OPS-03-DIAGNOSIS.md` enumerates call sites, the leakage pattern, the fix applied, and the forward-only policy per D-11.

## Task Commits

Each task was committed atomically with `--no-verify` (parallel worktree policy):

1. **Task 1: Harden getSessionUserId + UnauthenticatedError + diagnosis + test** — `7bfdeba` (feat)
2. **Task 2: Catch UnauthenticatedError at three insert sites** — `51cbd8e` (fix)

## Files Created/Modified

### Created
- `src/__tests__/security/session-fail-closed.test.ts` — 9-case unit test; uses `vi.hoisted` for mock handles, `setNodeEnv` helper to bypass Next.js readonly `NODE_ENV` typing, covers prod-throw, dev-fallback, test-fallback, session-present, and assertion guard paths.
- `.planning/phases/22-operational-foundation/22-OPS-03-DIAGNOSIS.md` — Audit writeup satisfying D-09 and ROADMAP success criterion #4.
- `.planning/phases/22-operational-foundation/deferred-items.md` — Out-of-scope discoveries logged per Rule "scope boundary".

### Modified
- `src/lib/auth.ts` — Added `UnauthenticatedError` class, `assertNonSentinelUserId()` helper, and the production-branch throw in `getSessionUserId()`. Preserved `GUEST_USER_ID` export and dev/test guest-ensure branch.
- `src/app/api/executions/route.ts` — Try/catch wrapping `resolveApiKeyUserId() ?? getSessionUserId()` returns 401 on `UnauthenticatedError`; `assertNonSentinelUserId(userId)` before the insert.
- `src/app/api/chat/route.ts` — Try/catch around `getSessionUserId()` returns 401; assertion before insert.
- `src/app/api/triggers/webhook/[webhookId]/route.ts` — `assertNonSentinelUserId(trigger.userId)` before insert; returns 403 on `UnauthenticatedError` (request was HMAC-authenticated, but resource is forbidden).

## Decisions Made

- **NODE_ENV gating over environment-specific call sites.** Putting the prod check inside `getSessionUserId()` and `assertNonSentinelUserId()` means no caller needs environment awareness — they just try/catch.
- **Named `UnauthenticatedError` class over a tagged-union return type.** `try { ... } catch (err) { if (err instanceof UnauthenticatedError) ... }` reads naturally at the route-handler boundary and preserves the happy-path type of `getSessionUserId()` as `Promise<string>`.
- **Webhook returns 403 (Forbidden), not 401 (Unauthorized).** The webhook request authenticated successfully via HMAC — it's the trigger's owner that's invalid, so the resource-level Forbidden is semantically correct.
- **Defense-in-depth assertion at every insert site.** Even though `getSessionUserId()` in prod already prevents the sentinel from being returned, the assertion is cheap and catches any future path that derives the sentinel some other way (e.g., trigger rows created under the sentinel in the past — the webhook case).

## Deviations from Plan

None material. Minor execution-time adjustments:

1. **Vitest mock hoisting.** First test run failed with `ReferenceError: Cannot access 'authMock' before initialization` because `vi.mock` factories are hoisted above top-level `const` declarations. Rewrote with `vi.hoisted(() => ({ authMock: vi.fn(...) }))` — standard vitest pattern. No plan change; this is a vitest mechanics detail.
2. **NODE_ENV readonly typing.** Next.js types mark `process.env.NODE_ENV` as readonly. Added a local `setNodeEnv(value)` helper using bracket notation to bypass the typing — test runtime behavior identical to direct assignment, just avoids tsc errors.

Neither counts as a Rule 1/2/3 deviation — both are idiomatic fixes within the planned code shape.

---

**Total deviations:** 0 Rule-based deviations
**Impact on plan:** Plan executed exactly as written. Two minor vitest/typing mechanics adjustments inside the test file.

## Issues Encountered

- **Pre-existing `access-control.test.ts` failure** — three unrelated routes (`connectors/test`, `templates`, `user/jurisdiction`) fail the static-analysis auth-gate assertion. Confirmed pre-existing on base commit `9542269` via `git stash`. Logged to `deferred-items.md` (D1). Not blocking Plan 22-03 acceptance.
- **Pre-existing TypeScript errors** in `hmac-verification.test.ts`, `plugin-injection.test.ts`, and the `packages/*` workspaces. Confirmed pre-existing. Logged to `deferred-items.md` (D2, D3). Not blocking.

## Verification

All plan `<verification>` gates pass:

```
=== auth hardening ===
export class UnauthenticatedError                          OK
export function assertNonSentinelUserId                    OK
process.env.NODE_ENV === "production"                       OK
throw new UnauthenticatedError                             OK

=== call site fixes ===
instanceof UnauthenticatedError (executions/route.ts)       OK
instanceof UnauthenticatedError (chat/route.ts)             OK
assertNonSentinelUserId(trigger.userId) (webhook/route.ts)  OK

=== artifacts ===
src/__tests__/security/session-fail-closed.test.ts         OK
.planning/phases/22-operational-foundation/22-OPS-03-DIAGNOSIS.md  OK
GUEST_USER_ID referenced in diagnosis                      OK

=== test ===
 Test Files  1 passed (1)
 Tests       9 passed (9)
 Duration    ~620ms
```

TypeScript (`npx tsc --noEmit`) reports zero errors on any file modified by this plan. Pre-existing errors elsewhere are logged to deferred-items.md.

## Post-Deploy Verification (operator action)

After deploying this change to production, run the following SQL against
prod DB and paste the result here:

```sql
SELECT count(*)
FROM execution_history
WHERE "user_id" = '00000000-0000-0000-0000-000000000000'
  AND "created_at" > '<DEPLOY_TIMESTAMP_UTC>';
```

**Expected result:** `0`

**Actual result:** _(pending deploy — fill in after running)_

If non-zero: reopen OPS-03; a leak path remains that this fix missed.

## Self-Check

Performed after writing this SUMMARY:

- `src/lib/auth.ts` — FOUND (modified)
- `src/app/api/executions/route.ts` — FOUND (modified)
- `src/app/api/chat/route.ts` — FOUND (modified)
- `src/app/api/triggers/webhook/[webhookId]/route.ts` — FOUND (modified)
- `src/__tests__/security/session-fail-closed.test.ts` — FOUND (created)
- `.planning/phases/22-operational-foundation/22-OPS-03-DIAGNOSIS.md` — FOUND (created)
- `.planning/phases/22-operational-foundation/deferred-items.md` — FOUND (created)
- Commit `7bfdeba` (Task 1) — FOUND in git log
- Commit `51cbd8e` (Task 2) — FOUND in git log

## Self-Check: PASSED

## Next Phase Readiness

- OPS-03 complete. No blockers for downstream phases (23, 24).
- The `UnauthenticatedError` + `assertNonSentinelUserId` pattern is reusable — future API routes that write user-scoped rows should import these from `@/lib/auth` and apply the same try/catch + assertion pattern.
- Operator action pending: run the post-deploy SQL check and paste the result above once production deploy occurs.

---
*Phase: 22-operational-foundation*
*Plan: 22-03*
*Completed: 2026-04-15*
