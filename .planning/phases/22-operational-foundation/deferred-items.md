# Phase 22 — Deferred Items

Out-of-scope discoveries logged during execution. Not fixed by the current plan,
left for a follow-up phase or quick-task.

## From Plan 22-03 execution

### D1. Pre-existing access-control.test.ts failure (unrelated to OPS-03)

**Discovered:** 2026-04-15 during `npm test` after Task 2
**Status:** Pre-existing on base commit `9542269` (confirmed via `git stash`)

Three routes fail the "every non-public route file contains getSessionUserId
or auth() call" assertion in `src/__tests__/security/access-control.test.ts`:

- `src/app/api/connectors/test/route.ts`
- `src/app/api/templates/route.ts`
- `src/app/api/user/jurisdiction/route.ts`

These routes were not modified by Plan 22-03 and the failure exists at HEAD
without my changes. Root cause is likely one of:

- The route uses a custom auth helper (like `resolveApiKeyUserId` or a
  server action that has its own session check) and the static grep in the
  access-control test doesn't recognize it
- The route legitimately delegates auth to a wrapper/middleware
- The route is genuinely missing an auth gate (security bug)

**Recommendation:** Separate quick-task or a v1.4 hardening plan —
audit each of the three routes, add them to `PUBLIC_ROUTES` if
legitimately public, add an auth gate if missing, or update the test's
pattern matcher if a custom helper is in play.

### D2. Pre-existing TypeScript errors in other test files

`npx tsc --noEmit` reports missing test globals in
`src/__tests__/security/hmac-verification.test.ts` and
`src/__tests__/security/plugin-injection.test.ts` (e.g., `Cannot find name
'it'`). These files lack `import { describe, it, expect } from "vitest"`
and rely on `globals: true` in vitest config — runtime works, tsc doesn't
see the types.

**Recommendation:** Add `"types": ["vitest/globals"]` to `tsconfig.json`
or import the globals explicitly. Not blocking because `npm test` still
passes those suites.

### D3. Pre-existing TypeScript errors in packages

- `packages/cli/src/commands/watch.ts(191,9)` — object possibly undefined
- `packages/cli/tsup.config.ts`, `packages/mcp/tsup.config.ts`,
  `packages/modular9-mcp/tsup.config.ts` — cannot find module 'tsup'

These exist at base commit and are unrelated to Plan 22-03.

### D4. Observability instrumentation suggestion (Vercel plugin hint)

During Task 2 edits, the post-tool validator surfaced a suggestion to add
logging + error tracking to the three route handlers. Out of scope for
the OPS-03 sentinel fix. Reasonable v1.4+ follow-up: instrument the new
401/403 branches with a structured logger so the operator can confirm
the fix is holding post-deploy by log volume (not just by SQL count).
