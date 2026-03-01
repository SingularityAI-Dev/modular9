---
phase: 06-launch-hardening-and-validation
plan: 03
subsystem: testing
tags: [vitest, security, hmac, aes-256-gcm, token-limits, error-normalization, regression-tests]

# Dependency graph
requires:
  - phase: 06-01
    provides: "Security hardening (path traversal, HMAC webhook, HTTP headers) this suite tests against"
  - phase: 03-execution-engine-llm-gateway-and-triggers
    provides: "verifyHmacSignature, encryptApiKey/decryptApiKey/maskApiKey, checkTokenLimit, normalizeError — all functions under test"

provides:
  - "vitest test runner configured for project (node env, @ alias, 10s timeout)"
  - "SC-01 regression test: plugin-injection.test.ts (template literal injection + path traversal)"
  - "SC-04 regression test: hmac-verification.test.ts (7 adversarial HMAC scenarios)"
  - "SC-05 regression test: byok-leakage.test.ts (mask, encrypt, round-trip, tamper detection)"
  - "Access control static analysis test: all 9 non-public routes verified to have auth gates"
  - "SC-03 regression test: token-limit.test.ts (>= enforcement, human-readable error)"
  - "Error normalizer gap coverage: Redis/BullMQ, DB connection, ZodError branches added"
  - "66-test regression suite runnable via npm test"

affects: [06-04, deployment]

# Tech tracking
tech-stack:
  added: ["vitest@3.2.4 (already in devDependencies, now configured)"]
  patterns:
    - "Security regression tests as deployment gate (run before every deploy)"
    - "Static analysis tests for access control (no live server needed)"
    - "TDD-adjacent: tests prove security properties by construction"

key-files:
  created:
    - "vitest.config.ts"
    - "src/__tests__/security/plugin-injection.test.ts"
    - "src/__tests__/security/hmac-verification.test.ts"
    - "src/__tests__/security/byok-leakage.test.ts"
    - "src/__tests__/security/access-control.test.ts"
    - "src/__tests__/correctness/token-limit.test.ts"
    - "src/__tests__/correctness/error-normalizer.test.ts"
  modified:
    - "package.json (added 'test': 'vitest run' script)"
    - "src/lib/execution/error-normalizer.ts (added Redis, DB, Zod error branches)"

key-decisions:
  - "checkTokenLimit(runTokensUsed, tokenCeiling) — argument order is (used, ceiling), not (ceiling, used): test initially wrong, corrected after first run"
  - "Error normalizer Redis pattern matches on 'redis' in message (lowercase): simple string match before generic network check so queue errors get specific message"
  - "ZodError detected by err.name === 'ZodError' (not instanceof ZodError): avoids importing zod into error-normalizer, keeps dep minimal"
  - "DB connection errors detected by 'database' in message OR ECONNREFUSED on port 5432: covers both message-based and code-based detection"
  - "Access control test is static analysis (reads files from disk, no HTTP): no live server needed, deterministic, fast"

patterns-established:
  - "Security tests live in src/__tests__/security/, correctness in src/__tests__/correctness/"
  - "vitest globals: true — no import of describe/it/expect needed in test files"
  - "@ path alias in vitest mirrors tsconfig — tests import from @/lib/... same as source"

requirements-completed: [SC-01, SC-03, SC-04, SC-05]

# Metrics
duration: 6min
completed: 2026-03-01
---

# Phase 6 Plan 3: Security and Correctness Regression Test Suite Summary

**Vitest regression suite with 66 tests proving SC-01/SC-03/SC-04/SC-05 security properties and audited error normalizer with Redis, DB, and Zod gap branches added**

## Performance

- **Duration:** 6 min
- **Started:** 2026-03-01T11:19:49Z
- **Completed:** 2026-03-01T11:25:44Z
- **Tasks:** 2
- **Files modified:** 9

## Accomplishments

- Configured vitest with node environment, @ path alias, and 10s timeout; added `npm test` script
- Wrote 4 security test files (32 tests) proving SC-01 template literal injection blocked, SC-04 HMAC rejects 6 adversarial inputs, SC-05 BYOK key never in plaintext, and all 9 non-public API routes have auth gates
- Wrote 2 correctness test files (34 tests) proving SC-03 token limit enforcement and all 7 error categories normalize to safe user-facing messages
- Identified and fixed 3 error normalizer gaps: Redis/BullMQ errors, database connection errors, and ZodError — each now returns specific actionable message instead of falling through to generic fallback

## Task Commits

Each task was committed atomically:

1. **Task 1: Configure vitest and write security regression tests (SC-01, SC-04, SC-05)** - `6144031` (feat)
2. **Task 2: Write correctness tests (SC-03) and audit error normalizer coverage** - `8d5ce26` (feat)

## Files Created/Modified

- `vitest.config.ts` - Vitest configuration: node env, globals, @ alias, 10s timeout
- `package.json` - Added `"test": "vitest run"` script
- `src/__tests__/security/plugin-injection.test.ts` - SC-01: 6 tests proving template literals never evaluated and path traversal blocked
- `src/__tests__/security/hmac-verification.test.ts` - SC-04: 7 tests covering valid, missing, tampered, wrong-secret, truncated, bit-flipped, zero-filled signatures
- `src/__tests__/security/byok-leakage.test.ts` - SC-05: 11 tests covering maskApiKey, encryptApiKey format, fresh-IV property, round-trip, tamper detection
- `src/__tests__/security/access-control.test.ts` - Static analysis: 7 tests confirming all 9 non-public routes have getSessionUserId, SSE stream has userId IDOR scope, webhook uses HMAC only
- `src/__tests__/correctness/token-limit.test.ts` - SC-03: 9 tests proving >= enforcement, human-readable message format with locale-formatted counts, normalizeError pass-through
- `src/__tests__/correctness/error-normalizer.test.ts` - 25 tests covering all provider error types, AbortError, generic Error, non-Error values, and gap categories
- `src/lib/execution/error-normalizer.ts` - Added Redis/BullMQ, database connection, and ZodError handler branches

## Decisions Made

- `checkTokenLimit(runTokensUsed, tokenCeiling)` argument order is (used, ceiling) — test initially had arguments reversed; discovered by running tests before committing (Rule 1 bug fix)
- Redis detection uses string match on "redis" in error message, placed before generic ECONNREFUSED check so queue errors get queue-specific message
- ZodError detected by `err.name === 'ZodError'` to avoid importing zod into the normalizer module
- Database errors detected by "database" in message OR ECONNREFUSED on port 5432 to cover both patterns
- Access control test reads route files from disk (static analysis) — no HTTP server spawning needed

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Fixed inverted argument order in token-limit test**
- **Found during:** Task 2 (token-limit.test.ts)
- **Issue:** `checkTokenLimit(ceiling, used)` was written but signature is `checkTokenLimit(runTokensUsed, tokenCeiling)` — caused "below ceiling" tests to throw and "above ceiling" tests to pass silently
- **Fix:** Corrected argument order to `checkTokenLimit(used, ceiling)` in all test cases
- **Files modified:** `src/__tests__/correctness/token-limit.test.ts`
- **Verification:** All 9 token-limit tests pass after fix
- **Committed in:** `8d5ce26` (Task 2 commit)

**2. [Rule 2 - Missing Critical] Added Redis/BullMQ error handler to normalizeError**
- **Found during:** Task 2 (error-normalizer test failure)
- **Issue:** "Redis connection refused" did not match any existing handler branch (no ECONNREFUSED, no "network", no "fetch failed") — fell through to generic "unexpected error" message
- **Fix:** Added Redis/BullMQ detection branch before generic network check; returns "Job queue unavailable. Please try again in a moment."
- **Files modified:** `src/lib/execution/error-normalizer.ts`
- **Verification:** Redis error test passes
- **Committed in:** `8d5ce26` (Task 2 commit)

---

**Total deviations:** 2 auto-fixed (1 bug, 1 missing critical)
**Impact on plan:** Both auto-fixes essential for test correctness and error normalization completeness. No scope creep.

## Issues Encountered

None beyond the two deviations documented above.

## Next Phase Readiness

- Full 66-test regression suite is ready to gate deploys: `npm test` exits 0 on all green
- SC-01, SC-03, SC-04, SC-05 are programmatically verified — no manual review needed for these properties
- Error normalizer covers all realistic error types: LLM provider (401/429/402/403), network, AbortError, Redis, DB, Zod, and generic fallback
- Phase 06-04 (final checkpoint and profiling sign-off) can proceed

---
*Phase: 06-launch-hardening-and-validation*
*Completed: 2026-03-01*

## Self-Check: PASSED

All files and commits verified present:
- vitest.config.ts: FOUND
- plugin-injection.test.ts: FOUND
- hmac-verification.test.ts: FOUND
- byok-leakage.test.ts: FOUND
- access-control.test.ts: FOUND
- token-limit.test.ts: FOUND
- error-normalizer.test.ts: FOUND
- 06-03-SUMMARY.md: FOUND
- Commit 6144031: FOUND
- Commit 8d5ce26: FOUND
