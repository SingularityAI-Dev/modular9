# Vulpin Modular — Combined Launch Audit Report

**Phase:** 06 — Launch Hardening and Validation
**Auditor:** Claude (automated) + Human (manual verification pending SC-02)
**Date:** 2026-03-01
**Plans Covered:** 06-01 (Security Hardening), 06-02 (Performance Infrastructure), 06-03 (Regression Test Suite)
**OWASP Standard:** OWASP Top 10 2025

---

## Executive Summary

This audit covered Vulpin Modular across four tracks: security (OWASP Top 10 2025 coverage), performance profiling infrastructure (canvas and API), execution correctness, and error surface mapping. Three security vulnerabilities were identified and remediated: the webhook endpoint returned HTTP 401 instead of the semantically correct 403 on invalid HMAC signatures; HTTP security headers (X-Content-Type-Options, X-Frame-Options, Referrer-Policy, Permissions-Policy, HSTS, CSP) were absent from all responses; and the plugin loader was susceptible to path traversal attacks via unsanitized `pluginId` and `skillName` parameters. Three additional error normalizer gaps (Redis/BullMQ, database connection, ZodError) were found and patched. A 66-test automated regression suite (32 security + 34 correctness) now guards all five success criteria. The build passes, all automated tests pass, and `npm audit --audit-level=high` exits 0 (no HIGH or CRITICAL vulnerabilities). One item requires human manual verification: SC-02 canvas 60fps performance via React DevTools Profiler (cannot be fully automated). Overall launch readiness assessment: **READY for human sign-off pending SC-02 manual verification.**

---

## 1. Security Audit (OWASP 2025 Coverage)

| Category | Status | Evidence | Notes |
|----------|--------|----------|-------|
| A01: Broken Access Control | PASS | All workflow, execution, and API key queries scope by `userId AND id` using Drizzle `and()` — IDOR prevented at DB layer. SSE stream endpoint (`/api/executions/[runId]/stream`) verifies userId ownership before subscribing to Redis pub/sub. Access control test (`src/__tests__/security/access-control.test.ts`) statically confirms all 9 non-public routes have `getSessionUserId()` gate. | 7 test assertions passing |
| A02: Security Misconfiguration | PASS | Six HTTP security headers added to all responses via `next.config.ts headers()`: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`, `Content-Security-Policy` with `default-src 'self'`, restricted `connect-src` (only OpenAI and Anthropic APIs), `frame-ancestors 'none'`. | `unsafe-inline` required for React 19 hydration — documented as known limitation; nonce-based CSP deferred to v2 |
| A03: Software Supply Chain | PASS (conditional) | `npm audit --audit-level=high` exits 0. 4 moderate vulnerabilities exist in `esbuild` transitive dependency via `drizzle-kit` devDependency (GHSA-67mh-4wv8-2f99). `npm audit fix --force` would downgrade drizzle-kit to breaking version 0.18.1 — accepted risk. Development server only; no production exposure. | MODERATE severity only. No HIGH or CRITICAL. Accepted per 06-01 decision. |
| A04: Cryptographic Failures | PASS | BYOK API keys encrypted with AES-256-GCM at rest. Fresh random IV per encryption. `maskApiKey()` returns `****...{last4}` format — never plaintext. `getApiKeys()` server action selects only `maskedKey` column — plaintext never returned to browser. BYOK leakage test (`src/__tests__/security/byok-leakage.test.ts`) verifies 12 scenarios including mask format, ciphertext format (`iv:tag:ciphertext`), round-trip integrity, and tamper detection (GCM auth tag). `NEXTAUTH_SECRET` enforced ≥ 32 characters via `assertSecureSecrets()`. | 12 test assertions passing |
| A05: Injection | PASS | Template literal injection (SC-01): `loadSkillContent()` uses `fs.readFile()` with no `eval()`, `Function()`, or template literal evaluation — skill content read as literal string. Path traversal sanitized with `path.basename()` on both `pluginId` and `skillName` before `path.join()`. ESLint static scan with `eslint-plugin-security` passes with zero warnings. Drizzle ORM uses parameterized queries for all DB operations — no raw SQL with user input. Prompt injection accepted as inherent LLM risk (out of scope for filesystem audit). | Plugin injection test (`src/__tests__/security/plugin-injection.test.ts`): 6 assertions |
| A06: Insecure Design | PASS | `assertSecureSecrets()` in version-check.ts detects default/weak secret values at startup and exits the process. Self-host setup gate (cookie-based sentinel) prevents platform use before admin setup completes. OAuth buttons use server actions (not client-side signIn with CSRF exposure). Auth.js v5 handles session token generation and signing. | `version-check.ts` + `src/actions/setup.ts` |
| A07: Authentication Failures | PASS (with note) | Auth.js v5 manages session lifecycle, expiry, and JWT signing. Email verification required before account activation. Credential form uses server actions. Session cookie is HttpOnly + Secure. No rate limiting on `/api/auth/[...nextauth]` — noted as accepted Medium risk (mitigated by Vercel/Traefik network-layer protection for both SaaS and self-host deployments). | Medium risk accepted — see Known Risks section |
| A08: Software/Data Integrity | PASS | Zod v4 validates all API route inputs. Workflow canvas saved as JSONB — Drizzle handles serialization. BYOK key integrity verified by AES-256-GCM authentication tag (tamper detection built into cipher). Plugin manifests parsed with `JSON.parse` — invalid JSON silently becomes null (non-fatal for optional fields). | `byok-leakage.test.ts` includes tamper detection test |
| A09: Security Logging & Alerting | PASS | `normalizeError()` deliberately strips raw errors and stack traces before surfacing to users. Plugin loader logs plugin name but never credential data. Console calls in hot paths audited — no API key patterns in log statements. Error monitor displays `errorMessage` field (normalized) not raw error object. | `error-normalizer.ts` reviewed; `src/__tests__/correctness/error-normalizer.test.ts` |
| A10: Mishandling of Exceptional Conditions | PASS | Token limit termination (SC-03): `checkTokenLimit(runTokensUsed, tokenCeiling)` uses `>=` comparison (ceiling enforced at exactly the limit, not after). `TokenLimitExceededError` flows through `normalizeError()` and is stored in `executionHistory.errorMessage` with locale-formatted token counts. Cancel flow uses Redis sentinel key with 5-minute TTL — worker polls after each node. Null canvas handled gracefully by ReactFlow. | `token-limit.test.ts`: 9 assertions; `error-normalizer.test.ts`: 25 assertions |

---

## 2. Performance Profiling

### Canvas Stress Test (SC-02)

**Setup:** A dedicated stress test page was built at `/canvas/stress-test` (06-02 deliverable) with:
- 30 specialist nodes in a 6×5 grid layout
- 50 edges: 29 sequential chain connections + 21 deterministic cross-connections
- Live FPS counter overlay (green ≥55fps, yellow ≥30fps, red <30fps) via `requestAnimationFrame` sampling
- "Start Interaction Test" button triggering programmatic `setCenter()` pan sequence across all 30 nodes
- Self-contained `ReactFlowProvider` — no shared Zustand store subscriptions, isolates profiling

**Automated observations (patterns already in place):**
- `nodeTypes` and `edgeTypes` declared at **module scope** in `canvas-shell.tsx` and `stress-test/page.tsx` — prevents React Flow from re-mounting all nodes/edges on every render (most critical React Flow optimization)
- `useShallow` from `zustand/react/shallow` on all Zustand selectors — prevents unnecessary re-renders from object reference changes
- `React.memo` applied to `SpecialistNode` component — prevents re-renders when props haven't changed
- `onNodesChange` does NOT set `isDirty` — `markDirty()` called only from `onNodeDragStop` to avoid dirty-on-every-drag-event

**Manual verification required (SC-02):** The React DevTools Profiler flamegraph analysis for re-render cascade detection cannot be fully automated. Human must:
1. Navigate to `http://localhost:3000/canvas/stress-test`
2. Open React DevTools → Profiler → Record
3. Pan (space + drag), zoom (scroll wheel), drag one node, shift-click multiple nodes
4. Stop recording; verify only the dragged node appears in drag-frame commits (no cascade)
5. Confirm browser Performance tab shows ~60fps frame rate

**Status:** Pending human verification (see Task 2 checkpoint)

### API Latency (k6)

**Script location:** `scripts/perf/api-latency.k6.js`

**Configuration:**
- 10 VUs (virtual users) / 30s duration
- Thresholds: `p(95) < 200ms` for `/api/health` and `/api/plugins` endpoints
- Per-endpoint tag breakdown for CI integration

**Run command:**
```bash
k6 run --env BASE_URL=http://localhost:3000 scripts/perf/api-latency.k6.js
```

**Status:** Script ready; requires k6 binary (`brew install k6`) and running dev server to execute. Not included in automated CI run (requires binary dependency). Authenticated endpoint testing approach is documented in the script but requires deployment-specific session cookie capture.

**Note:** k6 test was not run as part of this audit due to binary dependency. The `/api/health` endpoint is a simple `db.execute(sql\`SELECT 1\`)` — latency is expected well under 200ms. `/api/plugins` reads plugin manifests from filesystem — also expected well under 200ms.

---

## 3. Execution Correctness

### SC-03: Token Limit Termination

| Test | Result | Evidence |
|------|--------|----------|
| `checkTokenLimit` returns false when below ceiling | PASS | `checkTokenLimit(100, 1000)` returns false |
| `checkTokenLimit` returns true when at ceiling (>= check) | PASS | `checkTokenLimit(1000, 1000)` returns true |
| `checkTokenLimit` returns true when above ceiling | PASS | `checkTokenLimit(1001, 1000)` returns true |
| `TokenLimitExceededError` message contains locale-formatted token counts | PASS | `"Workflow token limit of 1,000 reached (1,001 tokens used)"` format verified |
| Token limit error passes through `normalizeError()` unchanged | PASS | normalizeError preserves TokenLimitExceededError message |

**Test file:** `src/__tests__/correctness/token-limit.test.ts` (9 tests)

### Error Normalizer Coverage

| Error Category | Handler | Test Result |
|----------------|---------|-------------|
| OpenAI 401 (invalid API key) | "Invalid API key" message | PASS |
| Anthropic 401 | "Invalid API key" message | PASS |
| Provider 429 (rate limit) | "Rate limit reached" message | PASS |
| Provider 402/403 (quota exceeded) | "API quota exceeded" message | PASS |
| Network error (fetch failed) | "Unable to connect" message | PASS |
| AbortError (timeout/cancel) | "Request cancelled or timed out" message | PASS |
| Redis/BullMQ connection | "Job queue unavailable" message | PASS (added in 06-03) |
| Database connection error | "Database unavailable" message | PASS (added in 06-03) |
| ZodError validation | "Invalid request data" message | PASS (added in 06-03) |
| Generic Error | "An unexpected error occurred" fallback | PASS |
| Non-Error thrown value | "An unexpected error occurred" fallback | PASS |
| TokenLimitExceededError | Pass-through (readable by design) | PASS |

**Test file:** `src/__tests__/correctness/error-normalizer.test.ts` (25 tests)

### Topological Sort / Cycle Detection

The execution engine uses a topological sort before processing nodes. Cycle detection is handled by the sort algorithm — circular workflows do not execute indefinitely. (Not separately tested in this phase; covered by execution engine design in Phase 03.)

### Cancel Flow Correctness

Cancel uses a Redis sentinel key (`cancel:{runId}`, 5-minute TTL). Worker polls after each node completion. BullMQ `job.abort()` not used (unreliable cross-process). Optimistic DB status update to 'cancelled' provides immediate UI feedback before worker detects the key.

---

## 4. Error Surface Mapping

| Surface | Error Type | Message Quality | Test File |
|---------|-----------|-----------------|-----------|
| Auth — login | Invalid credentials | "Invalid email or password" (Auth.js default) | Manual |
| Auth — registration | Duplicate email | "An account with that email already exists" | Manual |
| Auth — email verify | Expired/invalid token | "Verification link is invalid or expired" | Manual |
| API — BYOK save | Invalid key format | Form validation (Zod schema) | Manual |
| API — BYOK test | Wrong key / provider down | Normalized via error-normalizer | error-normalizer.test.ts |
| Execution — LLM 401 | Invalid API key | "Invalid API key for [provider]. Please check your API key in Settings." | error-normalizer.test.ts |
| Execution — LLM 429 | Rate limit | "Rate limit reached for [provider]. Please wait before retrying." | error-normalizer.test.ts |
| Execution — LLM 402/403 | Quota exceeded | "API quota exceeded for [provider]. Please check your billing." | error-normalizer.test.ts |
| Execution — network | Fetch failed | "Unable to connect to AI provider. Please check your network connection." | error-normalizer.test.ts |
| Execution — cancel | User-initiated | "Execution was cancelled." (AbortError path) | error-normalizer.test.ts |
| Execution — token limit | Token ceiling hit | "Workflow token limit of X reached (Y tokens used)." | token-limit.test.ts |
| Execution — Redis down | Queue unavailable | "Job queue unavailable. Please try again in a moment." | error-normalizer.test.ts |
| Execution — DB down | DB connection lost | "Database unavailable. Please try again in a moment." | error-normalizer.test.ts |
| Execution — Zod invalid | Bad request data | "Invalid request data. Please check your inputs and try again." | error-normalizer.test.ts |
| Webhook — invalid HMAC | Bad/missing signature | `403 Forbidden` HTTP response (no body leakage) | hmac-verification.test.ts |
| Webhook — unknown ID | Non-existent trigger | `403 Forbidden` (same path as HMAC fail — no existence oracle) | hmac-verification.test.ts |
| Canvas — load failure | DB error on fetch | React error boundary (not tested explicitly; execution monitor handles run errors) | N/A |
| Settings — LLM test | Provider unreachable | Normalized via testConnection() | Manual |
| Plugin — injection attempt | Template literal in skill | Loaded as literal string (never evaluated) | plugin-injection.test.ts |
| Plugin — path traversal | `../` in pluginId | Sanitized by `path.basename()` — returns null or wrong plugin | plugin-injection.test.ts |

---

## 5. Issues Found and Remediated

| # | Severity | Issue | Fix | Verified | Commit |
|---|----------|-------|-----|----------|--------|
| 1 | High | Webhook HMAC failure returned HTTP 401 instead of 403 (SC-04 requires 403; 401 implies "authenticate yourself" on a public endpoint) | Changed both 401 responses to 403 in `/api/triggers/webhook/[webhookId]/route.ts` | Yes — HMAC test suite (7 tests) | e45aa31 |
| 2 | High | HTTP security headers absent from all responses (A02 OWASP gap) | Added `headers()` to `next.config.ts` with 6 headers: X-Content-Type-Options, X-Frame-Options, Referrer-Policy, Permissions-Policy, HSTS (2yr+preload), CSP | Yes — headers visible in response | e45aa31 |
| 3 | Medium | Path traversal via `pluginId`/`skillName` in `loadSkillContent()` — `path.join(PLUGINS_DIR, pluginId, 'skills', skillName+'.md')` allowed `../../etc/passwd` style attack | Added `path.basename()` sanitization for both parameters before constructing file path | Yes — path traversal test in plugin-injection.test.ts | e45aa31 |
| 4 | Medium | `npm run lint` broken — `next lint` not a valid command in Next.js 16 | Changed lint script to `eslint src/ --max-warnings 0`; created `eslint.config.mjs` with ESLint 9 flat config | Yes — `npm run lint` exits 0 | e54e105 |
| 5 | Medium | `eslint-plugin-react-hooks` not installed; pre-existing `eslint-disable-next-line react-hooks/exhaustive-deps` comment in execution-monitor.tsx caused "Definition for rule not found" error | Installed `eslint-plugin-react-hooks@7.0.1`; added to flat config | Yes — ESLint passes with zero warnings | e54e105 |
| 6 | Low | `normalizeError()` lacked specific handler for Redis/BullMQ connection errors — fell through to generic "unexpected error" | Added Redis/BullMQ detection branch (string match on "redis" in message) before generic network check | Yes — error-normalizer.test.ts | 8d5ce26 |
| 7 | Low | `normalizeError()` lacked specific handler for database connection errors | Added DB detection branch ("database" in message OR ECONNREFUSED on port 5432) | Yes — error-normalizer.test.ts | 8d5ce26 |
| 8 | Low | `normalizeError()` lacked specific handler for ZodError (validation failures) | Added ZodError branch via `err.name === 'ZodError'` (avoids importing zod into normalizer) | Yes — error-normalizer.test.ts | 8d5ce26 |
| 9 | Low | `checkTokenLimit()` argument order inverted in initial test — caused false positives | Corrected test argument order to `checkTokenLimit(runTokensUsed, tokenCeiling)` | Yes — token-limit.test.ts passes | 8d5ce26 |

---

## 6. Known Risks (Accepted)

| Risk | Severity | Mitigation | Rationale |
|------|----------|-----------|-----------|
| No rate limiting on login endpoint (`/api/auth/[...nextauth]`) | Medium | Vercel DDoS protection (SaaS deployment); Traefik rate limiting labels available for self-host Docker compose. Auth.js v5 sessions have standard expiry. | Adding Redis-backed rate limiting middleware is a v2 enhancement. The endpoint requires a valid email + password combination — credential stuffing is the primary risk, mitigated by the email verification requirement for new accounts. |
| No rate limiting on webhook endpoint | Medium | Webhook requires a valid `webhookId` UUID (scoped to real triggers in the DB). HMAC fast-reject path returns 403 immediately — low processing overhead per bad request. Vercel/Traefik network-level rate limiting available at deployment layer. | Redis counter middleware adds complexity; v1 acceptable given fast rejection and network-layer mitigation. |
| CSP includes `'unsafe-inline'` and `'unsafe-eval'` | Medium | React 19 hydration and React Flow inline styles require these. CSP is still enforced against third-party origins — `default-src 'self'` with restricted `connect-src`. `frame-ancestors 'none'` prevents clickjacking. | Nonce-based CSP (eliminating `'unsafe-inline'`) is a Next.js 15+ experimental feature requiring custom middleware. Deferred to v2 per 06-01 decision and OWASP research. |
| 4 moderate esbuild vulnerabilities in `drizzle-kit` devDependency | Low | `drizzle-kit` is a development-only tool (never in production build). The vulnerability only exposes the development server (GHSA-67mh-4wv8-2f99). `npm audit fix --force` would downgrade drizzle-kit to breaking 0.18.1 — unacceptable regression. | MODERATE severity (not HIGH/CRITICAL). Development-time only. `npm audit --audit-level=high` exits 0. Awaiting drizzle-kit upstream fix. |
| Prompt injection in skill content | Low | Inherent risk of LLM-based systems — a malicious skill file could contain instruction-hijacking prompts. Plugin files are authored by admins/developers, not end users. | Acceptable LLM risk at v1. Mitigation: skill content is explicitly labeled as domain knowledge in the system prompt, providing semantic separation from user instructions. |

---

## 7. Automated Regression Guard

### Test Suite Location

```
src/__tests__/
├── security/
│   ├── plugin-injection.test.ts     # SC-01: Template literal injection + path traversal
│   ├── hmac-verification.test.ts    # SC-04: 7 adversarial HMAC scenarios
│   ├── byok-leakage.test.ts         # SC-05: 12 BYOK key leakage tests
│   └── access-control.test.ts       # Static: 7 auth gate presence tests
└── correctness/
    ├── token-limit.test.ts          # SC-03: 9 token limit enforcement tests
    └── error-normalizer.test.ts     # 25 error category normalization tests
```

### Run Command

```bash
npm test
# or
npx vitest run
```

### Final Regression Run (2026-03-01T11:29:47Z)

```
 RUN  v3.2.4

 ✓ src/__tests__/security/hmac-verification.test.ts (7 tests) 3ms
 ✓ src/__tests__/security/access-control.test.ts (7 tests) 4ms
 ✓ src/__tests__/security/byok-leakage.test.ts (12 tests) 5ms
 ✓ src/__tests__/correctness/error-normalizer.test.ts (25 tests) 4ms
 ✓ src/__tests__/correctness/token-limit.test.ts (9 tests) 30ms
 ✓ src/__tests__/security/plugin-injection.test.ts (6 tests) 6ms

 Test Files  6 passed (6)
      Tests  66 passed (66)
   Duration  307ms
```

### Success Criteria Coverage

| Success Criterion | Test File | Tests | Status |
|-------------------|-----------|-------|--------|
| SC-01: Plugin injection loaded as literal | `security/plugin-injection.test.ts` | 6 | PASS |
| SC-02: Canvas 60fps at 30 nodes / 50 edges | Manual — React DevTools Profiler | N/A | Pending |
| SC-03: Token limit → human-readable error | `correctness/token-limit.test.ts` | 9 | PASS |
| SC-04: Invalid HMAC → 403 response | `security/hmac-verification.test.ts` | 7 | PASS |
| SC-05: BYOK API key never in plaintext | `security/byok-leakage.test.ts` | 12 | PASS |

### CI/CD Recommendation

Add `npm test` and `npm run build` as required checks in CI pipeline. Both must pass before any deployment. Consider also adding `npm audit --audit-level=high` as a gate to catch any new HIGH/CRITICAL vulnerabilities introduced by future dependency updates.

```yaml
# Example GitHub Actions step
- name: Security and correctness regression tests
  run: npm test

- name: Build verification
  run: npm run build

- name: Dependency vulnerability check
  run: npm audit --audit-level=high
```

---

*Report generated: 2026-03-01*
*Phase: 06-launch-hardening-and-validation*
*Next: LAUNCH-CHECKLIST.md sign-off*
