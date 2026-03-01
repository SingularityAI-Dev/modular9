# Vulpin Modular — Launch Checklist

**Date:** 2026-03-01
**Auditor:** Claude (automated) + Human (manual verification)
**Audit Report:** `.planning/phases/06-launch-hardening-and-validation/06-AUDIT-REPORT.md`

---

## Security

- [ ] SC-01: Plugin template literal injection loads as literal text
  - Run: `npx vitest run src/__tests__/security/plugin-injection.test.ts`
  - Expected: 6 tests pass — `${process.env.SECRET}` loaded as string, path traversal blocked

- [ ] SC-04: Webhook without valid HMAC returns 403
  - Run: `npx vitest run src/__tests__/security/hmac-verification.test.ts`
  - Expected: 7 tests pass — missing, tampered, wrong-secret, truncated, bit-flipped, zero-filled signatures all rejected

- [ ] SC-05: BYOK API key never appears in plaintext
  - Run: `npx vitest run src/__tests__/security/byok-leakage.test.ts`
  - Expected: 12 tests pass — mask format, ciphertext format, round-trip, tamper detection all verified

- [ ] HTTP security headers configured on all responses
  - Evidence: `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`, `Content-Security-Policy` configured in `next.config.ts`
  - Verify: `curl -I http://localhost:3000` shows all 6 headers

- [ ] npm audit: no HIGH/CRITICAL vulnerabilities
  - Run: `npm audit --audit-level=high`
  - Expected: exits 0 (4 moderate esbuild vulnerabilities in drizzle-kit devDep are accepted — see audit report)

- [ ] ESLint security scan: no flagged patterns
  - Run: `npm run lint`
  - Expected: exits 0 with zero warnings

- [ ] All authenticated API routes have auth gates
  - Run: `npx vitest run src/__tests__/security/access-control.test.ts`
  - Expected: 7 tests pass — all 9 non-public routes confirmed to have `getSessionUserId()` gate

---

## Performance

- [ ] SC-02: Canvas 30 nodes / 50 edges renders at 60fps (MANUAL — React DevTools Profiler required)
  - Steps:
    1. Start dev server: `npm run dev`
    2. Navigate to: `http://localhost:3000/canvas/stress-test`
    3. Verify 30 nodes and 50 edges are visible on the canvas
    4. Confirm FPS counter overlay shows green (≥55fps) during load
  - Expected: FPS counter shows stable green reading; canvas loads without lag

- [ ] SC-02: No React re-render cascades on drag/pan/zoom (MANUAL — React DevTools Profiler required)
  - Steps:
    1. Open React DevTools → Profiler tab
    2. Click Record
    3. Perform: pan (hold space + drag), zoom (scroll wheel), drag one node, select multiple nodes (shift+click)
    4. Stop recording
    5. Inspect flamegraph: only the dragged node should appear in drag-frame commits
  - Expected: No "cascade" — surrounding nodes do not re-render when one node is dragged
  - Key patterns verified in code: `nodeTypes`/`edgeTypes` at module scope, `useShallow`, `React.memo` on SpecialistNode

- [ ] API p95 latency < 200ms (optional — requires k6 binary)
  - Install k6: `brew install k6`
  - Run: `k6 run --env BASE_URL=http://localhost:3000 scripts/perf/api-latency.k6.js`
  - Expected: Both `/api/health` and `/api/plugins` p95 < 200ms threshold assertions pass

---

## Correctness

- [ ] SC-03: Token limit exceeded produces human-readable error
  - Run: `npx vitest run src/__tests__/correctness/token-limit.test.ts`
  - Expected: 9 tests pass — `>=` enforcement, locale-formatted token counts in message, normalizeError pass-through

- [ ] Error normalizer covers all execution error paths
  - Run: `npx vitest run src/__tests__/correctness/error-normalizer.test.ts`
  - Expected: 25 tests pass — all provider errors (401/429/402/403), network, AbortError, Redis, DB, Zod, and generic fallback covered

---

## Overall

- [ ] All automated tests pass
  - Run: `npm test`
  - Expected: 6 test files, 66 tests, all pass

- [ ] Build succeeds
  - Run: `npm run build`
  - Expected: Next.js build completes without errors; all 20 routes generated

- [ ] Audit report reviewed
  - File: `.planning/phases/06-launch-hardening-and-validation/06-AUDIT-REPORT.md`
  - Expected: All 9 issues documented and remediated; 5 known risks accepted with documented mitigations

---

## Issues and Risks Acknowledged

The following items are accepted risks, not launch blockers:

| Item | Severity | Decision |
|------|----------|---------|
| No rate limiting on login endpoint | Medium | Accepted — Vercel/Traefik network-level protection; email verification required for new accounts |
| No rate limiting on webhook endpoint | Medium | Accepted — HMAC fast-reject, UUID scoping, network-layer protection |
| CSP `unsafe-inline` / `unsafe-eval` | Medium | Accepted — required for React 19 hydration and React Flow; nonce CSP deferred to v2 |
| 4 moderate esbuild vulnerabilities (drizzle-kit devDep) | Low | Accepted — dev-only, MODERATE severity, fix would break drizzle-kit |
| Prompt injection in skill content | Low | Accepted — inherent LLM risk; skill content admin-controlled only |

---

## Sign-Off

- [ ] **Human approval:** All items above verified. Platform is ready for external users.

  - Signed by: _______________
  - Date: _______________
  - Notes: _______________
