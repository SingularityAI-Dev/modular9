---
phase: 01-foundation
plan: 03
subsystem: auth
tags: [auth-js, next-auth, credentials, google-oauth, github-oauth, jwt, email-verification, resend, bcrypt, middleware]
dependency_graph:
  requires: [01-01, 01-02]
  provides: [auth-config, session-jwt, route-protection, email-verification-flow, server-actions-auth]
  affects: [01-04-byok, 01-05-auth-screens, 01-06-platform-shell]
tech_stack:
  added: []
  patterns:
    - Two-file Auth.js config pattern — auth.config.ts (edge-safe, no bcrypt) + auth.ts (full, server-only)
    - DrizzleAdapter with JWT session strategy (no DB session lookups per request)
    - Lazy Resend initialization inside function (avoids build-time crash when API key absent)
    - Generic registration response — never reveals whether email already exists
    - emailVerified null check in Credentials authorize blocks unverified accounts silently
key_files:
  created:
    - src/lib/auth.ts
    - src/lib/email.ts
    - src/app/api/auth/[...nextauth]/route.ts
    - src/actions/auth.ts
    - src/app/(auth)/verify-email/page.tsx
    - src/app/(auth)/login/page.tsx
    - src/app/(auth)/register/page.tsx
    - src/app/(platform)/layout.tsx
    - src/app/(platform)/canvas/page.tsx
    - middleware.ts
  modified:
    - src/lib/auth.config.ts (pre-existing from prior work)
    - src/types/next-auth.d.ts (pre-existing from prior work)
decisions:
  - "Resend client initialized inside sendVerificationEmail function — avoids Next.js build crash when RESEND_API_KEY is absent (process.env reads happen at build for module-level initializers)"
  - "Zod v4 uses .issues[] (not .errors[]) on ZodError — updated safeParse error access in registerUser"
  - "middleware.ts imports from auth.config.ts (edge-safe) — never from auth.ts which imports bcrypt (Node.js native binding, incompatible with Edge Runtime)"
metrics:
  duration: 18 minutes
  completed: 2026-02-26
  tasks_completed: 2
  files_created: 10
  files_modified: 0
---

# Phase 1 Plan 3: Auth.js v5 Authentication Stack Summary

**One-liner:** Auth.js v5 with Credentials (email/password + emailVerified gate), Google OAuth, GitHub OAuth, Resend email verification, JWT sessions, and edge-safe middleware route protection using two-config pattern.

## What Was Built

### Authentication Providers

| Provider | Strategy | Notes |
|----------|----------|-------|
| Credentials | Email + password | bcrypt.compare, emailVerified null check blocks unverified |
| Google | OAuth 2.0 | Standard NextAuth Google provider |
| GitHub | OAuth 2.0 | Standard NextAuth GitHub provider |

### Session Strategy

- **Strategy:** JWT (not database sessions)
- **Persistence:** JWT stored in HTTP-only cookie — persists across browser refresh without DB roundtrip
- **User ID in token:** `jwt` callback copies `user.id` to `token.id`; `session` callback copies to `session.user.id`
- **Type safety:** `src/types/next-auth.d.ts` augments Session interface to include `user.id: string`

### Email Verification Flow

```
User registers → registerUser() hashes password (bcrypt rounds=12) →
inserts user (emailVerified: null) → generates 32-byte hex token →
inserts into verificationTokens (expires 24h) →
sendVerificationEmail() sends via Resend →
User clicks link → /verify-email?token=... →
verifyEmail() validates token + expiry → sets emailVerified = now → deletes token →
User can now sign in via Credentials
```

### Route Protection (middleware.ts)

```
isPlatformRoute (/canvas, /settings) + !isLoggedIn → redirect /login
isAuthRoute (/login, /register, /verify-email) + isLoggedIn → redirect /canvas
All other routes → pass through
```

Middleware imports from `auth.config.ts` (no bcrypt, edge-safe). Full `auth.ts` is never imported in middleware.

### File Structure Created

```
src/
  lib/
    auth.ts                    # Full Auth.js config (Credentials + Google + GitHub + bcrypt)
    auth.config.ts             # Edge-safe config (no bcrypt) — used by middleware only
    email.ts                   # Resend sendVerificationEmail helper
  actions/
    auth.ts                    # registerUser + verifyEmail server actions
  types/
    next-auth.d.ts             # Session type augmentation (user.id)
  app/
    api/auth/[...nextauth]/
      route.ts                 # Auth.js GET/POST handlers
    (auth)/
      login/page.tsx           # Placeholder (built in Plan 05)
      register/page.tsx        # Placeholder (built in Plan 05)
      verify-email/page.tsx    # Email verification landing page (functional)
    (platform)/
      layout.tsx               # Placeholder shell (built in Plan 06)
      canvas/page.tsx          # Placeholder canvas (built in Plan 02)
middleware.ts                  # Route protection (project root)
```

## Task Commits

| Task | Description | Commit |
|------|-------------|--------|
| 1 | Auth.js v5 config, email helper, route handler | c3050ca |
| 2 | Server actions, verify page, middleware, placeholders | de7132d |

## Verification Results

- `npx tsc --noEmit`: PASS (0 errors)
- `npm run build`: PASS — all 7 routes compiled (3 static, 2 dynamic, 1 API, 1 middleware)
- `middleware.ts` imports: from `auth.config` only — no bcrypt in scope
- `src/lib/auth.ts`: 3 providers present (Credentials, Google, GitHub)
- `src/actions/auth.ts`: registerUser and verifyEmail exported
- `src/lib/email.ts`: sendVerificationEmail exported
- `src/app/api/auth/[...nextauth]/route.ts`: GET and POST handlers exported

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Zod v4 .errors[] renamed to .issues[]**
- **Found during:** Task 2 — TypeScript compilation check
- **Issue:** The plan used `parsed.error.errors[0].message` which is Zod v3 API. The project uses Zod v4 (v4.3.6) which renamed the property to `.issues[]`. TypeScript error: `Property 'errors' does not exist on type 'ZodError'`
- **Fix:** Changed `parsed.error.errors[0].message` to `parsed.error.issues[0].message` in `src/actions/auth.ts`
- **Files modified:** `src/actions/auth.ts`
- **Commit:** de7132d

**2. [Rule 3 - Blocking] Resend module-level initialization crashes Next.js build**
- **Found during:** Task 2 — `npm run build` execution
- **Issue:** `const resend = new Resend(process.env.RESEND_API_KEY)` at module level causes Resend to throw `Missing API key` during Next.js static page data collection (build-time execution). The verify-email page imports from email.ts, triggering module evaluation. `RESEND_API_KEY` is not set in the build environment.
- **Fix:** Moved `new Resend(...)` inside the `sendVerificationEmail` function body so it only runs at call time (runtime), not module load time (build time).
- **Files modified:** `src/lib/email.ts`
- **Commit:** de7132d

### Pre-existing Work Noted

`src/lib/auth.config.ts` and `src/types/next-auth.d.ts` were already created by prior work (found during initial file discovery). These files matched the plan exactly — no changes needed.

## Auth Gates

None encountered during execution. External service setup (Resend, Google OAuth, GitHub OAuth) requires user configuration via `.env.local` before the email verification flow will operate at runtime. The build succeeds without these keys.

## User Setup Required

Before email verification and OAuth work at runtime:

| Service | Required Env Var | Source |
|---------|-----------------|--------|
| Resend | `RESEND_API_KEY` | resend.com → API Keys |
| Google OAuth | `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | console.cloud.google.com → OAuth 2.0 Credentials |
| GitHub OAuth | `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET` | github.com → Settings → Developer settings → OAuth Apps |
| Auth.js | `AUTH_SECRET` | `openssl rand -base64 32` |
| Auth.js | `AUTH_URL` | `http://localhost:3000` for local dev |

## Self-Check: PASSED

- [x] `src/lib/auth.ts` exists — exports auth/handlers/signIn/signOut
- [x] `src/lib/auth.config.ts` exists — no bcrypt import
- [x] `src/lib/email.ts` exists — exports sendVerificationEmail
- [x] `src/app/api/auth/[...nextauth]/route.ts` exists — exports GET/POST
- [x] `src/actions/auth.ts` exists — exports registerUser/verifyEmail
- [x] `src/app/(auth)/verify-email/page.tsx` exists
- [x] `src/app/(auth)/login/page.tsx` exists
- [x] `src/app/(auth)/register/page.tsx` exists
- [x] `src/app/(platform)/layout.tsx` exists
- [x] `src/app/(platform)/canvas/page.tsx` exists
- [x] `middleware.ts` exists at project root — imports from auth.config only
- [x] Task 1 commit: c3050ca
- [x] Task 2 commit: de7132d
- [x] `npx tsc --noEmit` passes
- [x] `npm run build` exits 0
