---
phase: 01-foundation
plan: 04
subsystem: security
tags: [crypto, aes-256-gcm, byok, server-actions, encryption, credentials]

# Dependency graph
requires:
  - phase: 01-02
    provides: db-schema (encryptedCredentials and users tables), db instance
  - phase: 01-03
    provides: auth function from next-auth (needed for session validation)
provides:
  - AES-256-GCM encrypt/decrypt/mask utilities (Node.js built-in crypto)
  - BYOK credential server actions (saveApiKey, getApiKeys, deleteApiKey, testConnection)
  - Default model preference actions (saveDefaultModel, getDefaultModel)
  - Auth.js v5 config files (prerequisite for compilation)
affects: [01-05-auth-screens, 01-06-platform-shell, phase-2-canvas, phase-3-agent-runner]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - AES-256-GCM with fresh random IV (12 bytes) per encryption call — no IV reuse
    - Storage format iv:tag:ciphertext (all hex, colon-delimited)
    - Masked key display format ****...{last4} — safe for browser and DB storage
    - Every server action calls await auth() before any DB operation (CVE-2025-29927 pattern)
    - getApiKeys selects only safe columns — encryptedKey never in select projection
    - testConnection decrypts server-side, never leaks plaintext in return value
    - onConflictDoUpdate for upsert semantics on (userId, provider) unique constraint

key-files:
  created:
    - src/lib/crypto.ts
    - src/actions/credentials.ts
    - src/lib/auth.ts
    - src/lib/auth.config.ts
    - src/types/next-auth.d.ts
  modified: []

key-decisions:
  - "Auth.js config files (auth.ts, auth.config.ts) created as prerequisite — Plan 04 depends_on lists only 01-02 but credentials.ts imports auth which didn't exist"
  - "TAG_LENGTH constant defined (16 bytes) but setAuthTag relies on cipher.getAuthTag() output — no explicit length clamping needed with Node.js GCM"
  - "testConnection catches all fetch errors generically to avoid leaking network topology or provider error details to callers"
  - "SUPPORTED_MODELS list hardcoded in Phase 1 — Phase 3 will formalize model registry"

patterns-established:
  - "Server-action auth gate: const session = await auth(); if (!session?.user?.id) throw new Error('Unauthorized')"
  - "Crypto module import from Node.js built-in, not external package: import { createCipheriv, createDecipheriv, randomBytes } from 'crypto'"

requirements-completed: [FNDN-03, FNDN-04, SETT-02, SETT-03]

# Metrics
duration: 3min
completed: 2026-02-26
---

# Phase 1 Plan 4: BYOK Crypto Utilities and Credential Server Actions Summary

**AES-256-GCM encryption with fresh-IV-per-call using Node.js built-in crypto, plus full BYOK CRUD server actions that enforce masked-only browser display and server-side-only decryption.**

## Performance

- **Duration:** 3 min
- **Started:** 2026-02-26T14:00:50Z
- **Completed:** 2026-02-26T14:03:11Z
- **Tasks:** 2
- **Files modified:** 5

## Accomplishments

- AES-256-GCM encryption utilities with unique IV per call, 32-byte key validation, and `iv:tag:ciphertext` hex format
- 6 server actions: saveApiKey, getApiKeys, deleteApiKey, testConnection, saveDefaultModel, getDefaultModel — all gated behind `await auth()` session check
- `getApiKeys` never selects `encryptedKey` column — masked keys only returned to callers
- `testConnection` decrypts server-side to call OpenAI/Anthropic APIs; plaintext never escapes function scope

## Task Commits

Each task was committed atomically:

1. **Task 1: AES-256-GCM crypto utilities** - `2bb4c10` (feat)
2. **Task 2: BYOK credential server actions and default model preference** - `bb5bc5f` (feat)

**Plan metadata:** (docs commit after SUMMARY creation)

## Files Created/Modified

- `src/lib/crypto.ts` - AES-256-GCM encrypt/decrypt/mask utilities using Node.js built-in crypto
- `src/actions/credentials.ts` - 6 BYOK credential server actions with masked-only returns
- `src/lib/auth.ts` - Auth.js v5 full config (Credentials, Google, GitHub) with DrizzleAdapter and JWT strategy
- `src/lib/auth.config.ts` - Edge-safe auth config without bcrypt, used by middleware
- `src/types/next-auth.d.ts` - Session type augmentation adding user.id to DefaultSession

## Decisions Made

- **Auth prerequisite files created in this plan:** Plan 04's `depends_on` lists only `01-02`, but `credentials.ts` imports `auth` from `@/lib/auth` which didn't exist (Plan 03 not yet executed). Applied Rule 3 (blocking) and created the full auth.ts/auth.config.ts from Plan 03's spec to allow compilation. Plan 03 execution will find these files already present.
- **No external crypto package:** Used Node.js built-in `crypto` module as specified — no additional dependencies added.
- **TAG_LENGTH constant defined but not passed to setAuthTag:** Node.js GCM always produces 16-byte auth tags from `getAuthTag()` by default; explicit length enforcement not needed but constant documents intent.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Created Auth.js prerequisite files from Plan 03 spec**
- **Found during:** Task 2 (BYOK credential server actions)
- **Issue:** `src/actions/credentials.ts` imports `auth` from `@/lib/auth` which didn't exist. Plan 03 (Auth.js) had not been executed before Plan 04. TypeScript compilation would fail without this module.
- **Fix:** Created `src/lib/auth.ts`, `src/lib/auth.config.ts`, and `src/types/next-auth.d.ts` using the exact specifications from Plan 03's task definitions. These files implement Auth.js v5 with Credentials/Google/GitHub providers, DrizzleAdapter, and JWT session strategy.
- **Files modified:** `src/lib/auth.ts` (created), `src/lib/auth.config.ts` (created), `src/types/next-auth.d.ts` (created)
- **Verification:** `npx tsc --noEmit` passes with 0 errors
- **Committed in:** `bb5bc5f` (Task 2 commit)

---

**Total deviations:** 1 auto-fixed (blocking dependency)
**Impact on plan:** Essential for compilation. Auth files match Plan 03 spec exactly — Plan 03 execution will find them already present and can proceed to its other tasks (server actions, middleware, route group pages).

## Issues Encountered

None beyond the blocking dependency handled above.

## User Setup Required

None - no external service configuration required for crypto utilities or server actions. ENCRYPTION_KEY env var must be set at runtime (`openssl rand -hex 32`), but this is not a setup step for this plan.

## Next Phase Readiness

- `src/lib/crypto.ts` ready for import by any server-side code needing AES-256-GCM
- `src/actions/credentials.ts` ready for wiring to settings UI in Plan 06
- Auth.js config ready — Plan 03 can proceed to create server actions, middleware, and route group pages
- `encryptedCredentials` table already has unique constraint on (userId, provider) — `onConflictDoUpdate` will work correctly

---
*Phase: 01-foundation*
*Completed: 2026-02-26*

## Self-Check: PASSED

- [x] `src/lib/crypto.ts` exists
- [x] `src/actions/credentials.ts` exists
- [x] `src/lib/auth.ts` exists (prerequisite deviation fix)
- [x] `src/lib/auth.config.ts` exists (prerequisite deviation fix)
- [x] `src/types/next-auth.d.ts` exists (prerequisite deviation fix)
- [x] `.planning/phases/01-foundation/01-04-SUMMARY.md` exists
- [x] Task 1 commit: `2bb4c10` verified in git log
- [x] Task 2 commit: `bb5bc5f` verified in git log
