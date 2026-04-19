# OPS-03 Diagnosis: Sentinel userId Leakage

**Date:** 2026-04-15
**Requirement:** OPS-03
**Phase:** 22-operational-foundation
**Plan:** 22-03
**Author:** gsd-executor (Claude Opus 4.6 1M)

## Summary

New `execution_history` and `workflows` rows were being written with
`userId = 00000000-0000-0000-0000-000000000000` (the `GUEST_USER_ID` sentinel
defined in `src/lib/auth.ts`). Root cause: `getSessionUserId()` silently
fell back to `GUEST_USER_ID` whenever `auth()` returned no session — which
happens in production any time an unauthenticated request (expired cookie,
missing session, direct POST from a rogue client) reached a route that
writes to the DB. The fallback is intentional for local demo flows but
must not operate in production.

## Call sites that could reach the fallback

Grepped via `grep -rn "getSessionUserId" src/`. Sites that actually write
a userId into `execution_history` / `workflows` / their children (leak paths):

| File | Line(s) | What it writes |
|------|---------|----------------|
| `src/app/api/executions/route.ts` | ~60-61, ~101-111 | `executionHistory.userId` (via `getSessionUserId()` fallback when API key lookup misses) |
| `src/app/api/chat/route.ts` | ~42, ~97-107 | `executionHistory.userId` (via direct `getSessionUserId()`) |
| `src/app/api/triggers/webhook/[webhookId]/route.ts` | ~101-112 | `executionHistory.userId` (via `trigger.userId`; leaks if the trigger row itself was created under the sentinel in a prior unauth workflow-create) |

Sites that call `getSessionUserId` for read-only IDOR scoping or list/create
flows on other tables (NOT `execution_history` / `workflows` leak paths, but
still hardened by the prod throw): `src/app/api/workflows/**`,
`src/app/api/plugins/**`, `src/app/api/templates/**`,
`src/app/api/triggers/route.ts`, `src/app/api/executions/[runId]/**`,
`src/app/api/api-keys/**`, `src/app/api/credentials/**`. Those routes now
surface HTTP 500 from the unhandled throw unless the caller ends up
catching `UnauthenticatedError`; since they were already access-gated by
the userId scoping, the prod throw is a stricter failure mode, not a new
leak surface. The three routes above are the only sites this plan
changes behaviorally (catch-and-return-401/403).

## Production access pattern that triggered the leak

Exact caller unknown at time of fix — no preserved request IDs on the
legacy rows. The fail-closed change prevents any future leakage regardless
of caller. Likely vectors include:

- Cron trigger invocations reaching `/api/executions` without a session
  context (system-initiated, not user-initiated)
- Direct-from-script POSTs against `/api/chat` or `/api/executions`
  without an API key AND without a logged-in cookie
- Webhook triggers whose underlying `workflow_triggers.userId` was already
  `GUEST_USER_ID` from a prior unauth workflow create (perpetuation)

The Task 2 guard on `src/app/api/triggers/webhook/[webhookId]/route.ts`
specifically addresses the perpetuation case: even if historical trigger
rows exist under the sentinel, new webhook invocations of those triggers
now 403 in production instead of writing more sentinel-attributed rows.

## Fix applied

1. **`getSessionUserId()` fails closed in production.** When
   `process.env.NODE_ENV === "production"` and `auth()` returns no
   session, it now throws `UnauthenticatedError` (D-07). Non-production
   behavior (dev/test) is unchanged — the guest fallback preserves local
   demo flows.

2. **`UnauthenticatedError` is an exported named class** in
   `src/lib/auth.ts` — callers check `err instanceof UnauthenticatedError`
   and return HTTP 401, never let it fall through to a 500.

3. **`assertNonSentinelUserId(userId)` is exported** as a shared runtime
   guard (D-10). Callers invoke it just before `db.insert(executionHistory)`
   — in production it throws `UnauthenticatedError` if the userId is the
   sentinel, in dev it is a no-op.

4. **Three insert-site callers updated (D-08):**
   - `src/app/api/executions/route.ts`: wraps `getSessionUserId()` +
     `resolveApiKeyUserId()` in try/catch, returns 401 on
     `UnauthenticatedError`. Calls `assertNonSentinelUserId(userId)`
     before the insert as defense-in-depth.
   - `src/app/api/chat/route.ts`: same pattern — try/catch around
     `getSessionUserId()`, 401 on `UnauthenticatedError`,
     `assertNonSentinelUserId` before insert.
   - `src/app/api/triggers/webhook/[webhookId]/route.ts`: explicit
     `assertNonSentinelUserId(trigger.userId)` before the insert — any
     webhook-invoked run whose trigger was owned by the sentinel now
     returns HTTP 403 in production instead of inserting.

5. **Unit test `src/__tests__/security/session-fail-closed.test.ts`**
   exercises the prod-throw branch, the dev/test fallback branches, the
   session-present happy path, and the assertion guard across all
   relevant NODE_ENV values.

## Forward-only policy (D-11)

Historical `execution_history` rows with
`userId = '00000000-0000-0000-0000-000000000000'` are **preserved**. No
backfill, no DELETE, no UPDATE. Rationale: the rows are retrospective
data, not worth surgery, and deleting them would destroy the audit trail
that this phase itself serves as the remediation for.

Post-deploy verification (paste result into `22-03-SUMMARY.md` once run):

```sql
SELECT count(*)
FROM execution_history
WHERE "user_id" = '00000000-0000-0000-0000-000000000000'
  AND "created_at" > '<deploy timestamp (UTC)>';
```

Expected: `0`. Any non-zero result indicates a leak path this fix
missed — reopen OPS-03 immediately.

## Threat register satisfaction

This fix satisfies the T-22-03-01 through T-22-03-07 mitigations defined
in the plan's `<threat_model>` block. See `22-03-PLAN.md` for the STRIDE
disposition table.
