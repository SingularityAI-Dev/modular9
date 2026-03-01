---
phase: 06-launch-hardening-and-validation
plan: 01
subsystem: security
tags: [vitest, eslint, eslint-plugin-security, typescript-eslint, csp, hmac, path-traversal, http-headers]

# Dependency graph
requires:
  - phase: 03-execution-engine-llm-gateway-and-triggers
    provides: webhook endpoint with HMAC-SHA256 verification
  - phase: 02-canvas-plugin-system
    provides: plugin registry with filesystem reads

provides:
  - Webhook endpoint returns 403 (not 401) on invalid/missing HMAC signature
  - HTTP security headers on all responses (X-Content-Type-Options, X-Frame-Options, Referrer-Policy, Permissions-Policy, HSTS, CSP)
  - Plugin loader path traversal attack surface eliminated via path.basename sanitization
  - vitest + all Phase 6 test tooling installed as devDependencies
  - eslint-plugin-security configured with flat config (ESLint 9+)
  - npm audit shows no HIGH or CRITICAL vulnerabilities
  - ESLint passes with zero warnings

affects: [06-02-api-endpoint-testing, 06-03-ui-testing, 06-04-audit-report]

# Tech tracking
tech-stack:
  added: [vitest@3.2.4, @vitejs/plugin-react, vite-tsconfig-paths, jsdom, eslint@9.39.3, eslint-plugin-security@4.0.0, typescript-eslint@8.56.1, eslint-plugin-react-hooks@7.0.1, @eslint/js]
  patterns: [ESLint flat config (eslint.config.mjs), targeted eslint-disable comments with justification, path.basename path sanitization, HTTP security headers via next.config.ts headers()]

key-files:
  created:
    - eslint.config.mjs
  modified:
    - src/app/api/triggers/webhook/[webhookId]/route.ts
    - next.config.ts
    - src/lib/plugins/registry.ts
    - package.json
    - package-lock.json
    - src/actions/setup.ts
    - src/app/(auth)/login/page.tsx
    - src/app/(platform)/layout.tsx
    - src/components/canvas/execution-card.tsx
    - src/components/canvas/execution-monitor.tsx
    - src/components/canvas/nodes/specialist-node.tsx
    - src/components/canvas/workflow-list.tsx
    - src/components/settings/api-key-row.tsx
    - src/lib/auth.config.ts
    - src/lib/crypto.ts
    - src/lib/execution/look-ahead-filter.ts
    - src/lib/version-check.ts

key-decisions:
  - "next lint removed in Next.js 16: switched npm run lint script to eslint src/ --max-warnings 0 using ESLint 9 flat config"
  - "CSP uses unsafe-inline/unsafe-eval for React 19 hydration and React Flow styles — nonce-based CSP deferred to v2 per research"
  - "detect-object-injection warnings suppressed with targeted comments where bracket notation uses typed const keys or loop indices — not real injection sinks in TypeScript"
  - "4 moderate esbuild vulnerabilities in drizzle-kit dev dep not fixed — npm audit fix --force would downgrade drizzle-kit to breaking version 0.18.1"
  - "eslint-plugin-react-hooks installed to resolve pre-existing eslint-disable-next-line react-hooks/exhaustive-deps comment in execution-monitor.tsx"

patterns-established:
  - "eslint-disable-next-line with justification comment: always explain WHY the rule is suppressed"
  - "path.basename sanitization before path.join for any user-derived filesystem inputs"
  - "HTTP security headers in next.config.ts headers() function covering all routes with source: /(.*)"

requirements-completed: [SC-04, SC-05]

# Metrics
duration: 9min
completed: 2026-03-01
---

# Phase 6 Plan 01: Security Hardening and Phase 6 Tooling Setup Summary

**Three concrete security fixes (webhook 403, HTTP security headers, path traversal sanitization) plus vitest and eslint-plugin-security toolchain installed and passing**

## Performance

- **Duration:** 9 min
- **Started:** 2026-03-01T11:06:00Z
- **Completed:** 2026-03-01T11:15:00Z
- **Tasks:** 2
- **Files modified:** 17

## Accomplishments

- Webhook HMAC failure responses changed from 401 to 403 (correct HTTP semantics: 401 = no credentials, 403 = bad credentials on public endpoint)
- Six HTTP security headers added to all responses via next.config.ts: X-Content-Type-Options, X-Frame-Options, Referrer-Policy, Permissions-Policy, HSTS (2yr+preload), and CSP
- Plugin loader path traversal eliminated: pluginId and skillName sanitized with path.basename() in loadSkillContent()
- Full Phase 6 test tooling installed: vitest 3.2.4, @vitejs/plugin-react, vite-tsconfig-paths, jsdom
- ESLint 9 flat config created with eslint-plugin-security, typescript-eslint, react-hooks rules — passes with zero warnings

## Task Commits

Each task was committed atomically:

1. **Task 1: Fix webhook status code, add HTTP security headers, sanitize plugin loader paths** - `e45aa31` (fix)
2. **Task 2: Install Phase 6 dev dependencies, configure eslint-plugin-security, run npm audit** - `e54e105` (feat)

## Files Created/Modified

- `eslint.config.mjs` - ESLint 9 flat config with security, typescript-eslint, and react-hooks plugins
- `next.config.ts` - Added async headers() with 6 HTTP security headers on all routes
- `src/app/api/triggers/webhook/[webhookId]/route.ts` - Changed both 401 responses to 403 "Forbidden"
- `src/lib/plugins/registry.ts` - Added path.basename sanitization in loadSkillContent(); fixed fs filename disable comments
- `package.json` - Added 9 devDependencies; fixed lint script (next lint -> eslint src/)
- Various src files - Pre-existing unused var warnings fixed for ESLint --max-warnings 0 compliance

## Decisions Made

- `next lint` was removed from Next.js 16 CLI — switched `npm run lint` to `eslint src/ --max-warnings 0` using proper ESLint 9 flat config
- CSP includes `'unsafe-inline'` and `'unsafe-eval'` required for React 19 hydration and React Flow canvas rendering — nonce-based CSP deferred to v2 per research
- 4 moderate esbuild vulnerabilities in drizzle-kit dev dep not fixed — `npm audit fix --force` would downgrade drizzle-kit to breaking version 0.18.1; MODERATE severity only, not HIGH/CRITICAL
- `eslint-plugin-react-hooks` added to resolve pre-existing `eslint-disable-next-line react-hooks/exhaustive-deps` comment in execution-monitor.tsx (without it, ESLint 9 throws "Definition for rule not found" error)
- All `detect-object-injection` warnings are false positives: bracket notation on typed const string keys from server events — suppressed with targeted comments explaining why

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Fixed broken npm run lint script (next lint removed in Next.js 16)**
- **Found during:** Task 2 (Install Phase 6 dev dependencies)
- **Issue:** `next lint` is not a valid command in Next.js 16.1.6 — the lint subcommand was removed from the CLI
- **Fix:** Changed `package.json` lint script from `next lint` to `eslint src/ --max-warnings 0`; installed eslint, @eslint/js, typescript-eslint as devDeps; created eslint.config.mjs flat config
- **Files modified:** package.json, eslint.config.mjs (created)
- **Verification:** `npm run lint` exits 0 with no output
- **Committed in:** e54e105 (Task 2 commit)

**2. [Rule 2 - Missing Critical] Added eslint-plugin-react-hooks to make pre-existing disable comment valid**
- **Found during:** Task 2 (Configure eslint-plugin-security)
- **Issue:** `execution-monitor.tsx` had `// eslint-disable-next-line react-hooks/exhaustive-deps` from Phase 3 — without the plugin installed, ESLint 9 throws a "Definition for rule not found" error
- **Fix:** Installed `eslint-plugin-react-hooks`, added it to eslint.config.mjs with `exhaustive-deps: warn` (stricter rules off to avoid cascade of false positives in async effects)
- **Files modified:** package.json, eslint.config.mjs
- **Verification:** ESLint passes with zero warnings
- **Committed in:** e54e105 (Task 2 commit)

---

**Total deviations:** 2 auto-fixed (1 bug fix, 1 missing critical)
**Impact on plan:** Both auto-fixes required to make `npm run lint` work at all. No scope creep.

## Issues Encountered

- `detect-non-literal-fs-filename` disable comment in registry.ts was on the wrong line (the path.join assignment instead of the readFile call that ESLint actually flags) — moved disable comments to the correct lines and added additional ones for the loadPlugins() function
- `eslint-disable-next-line` for `react-hooks/exhaustive-deps` in execution-monitor.tsx showed as "unused directive" after enabling the plugin — rule no longer fires there, so removed the comment

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- vitest 3.2.4 is installed and ready for Plan 06-02 (API endpoint tests)
- ESLint security analysis baseline established — subsequent plans can add tests without lint regressions
- HTTP security headers active in dev and production builds
- All three security gaps from research are patched

---
*Phase: 06-launch-hardening-and-validation*
*Completed: 2026-03-01*
