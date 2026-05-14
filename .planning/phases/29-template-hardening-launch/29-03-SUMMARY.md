---
phase: 29-template-hardening-launch
plan: "03"
subsystem: knowledge-base
tags: [rate-limiting, upstash, redis, kb-ingest, security]
dependency_graph:
  requires: []
  provides: [KB-LAUNCH-03]
  affects:
    - src/app/api/knowledge-bases/[id]/documents/route.ts
    - src/app/api/knowledge-bases/[id]/documents/url/route.ts
tech_stack:
  added:
    - "@upstash/ratelimit@2.0.8 — sliding window rate limiting via Upstash Redis"
  patterns:
    - "Lazy-init Ratelimit instances to avoid cold-start Redis connections (Pitfall 6)"
    - "Dual env-var fallback: REDIS_KV_REST_API_URL ?? UPSTASH_REDIS_REST_URL"
    - "Fail-OPEN pattern for Redis unavailability (D-13)"
key_files:
  created:
    - src/lib/knowledge-base/rate-limit.ts
  modified:
    - src/app/api/knowledge-bases/[id]/documents/route.ts
    - src/app/api/knowledge-bases/[id]/documents/url/route.ts
    - package.json
    - pnpm-lock.yaml
decisions:
  - "Upload route (kind: 'upload') checks BOTH hourly upload limiter AND daily ingest limiter in sequence — URL-ingest route checks daily ingest limiter only (D-11)"
  - "Rate-limit gate placed AFTER auth, BEFORE any DB read or expensive operation (D-14)"
  - "Math.max(1, ...) on retryAfterSeconds guards against clock-skew producing 0 or negative values"
metrics:
  duration: "~7 minutes"
  completed: "2026-05-14"
  tasks_completed: 3
  files_changed: 5
---

# Phase 29 Plan 03: KB Upload/Ingest Rate Limits Summary

Per-user sliding-window rate limits on KB ingest routes: 20 uploads/hour and 100 ingests/day via `@upstash/ratelimit@2.0.8` against the existing Upstash Redis instance, with fail-OPEN on Redis errors.

## Tasks Completed

| # | Task | Commit | Files |
|---|------|--------|-------|
| 1 | Install @upstash/ratelimit and create rate-limit.ts helper | 8fd2c5b | package.json, pnpm-lock.yaml, src/lib/knowledge-base/rate-limit.ts |
| 2 | Gate multipart upload route with checkKBRateLimit('upload') | 5852c60 | src/app/api/knowledge-bases/[id]/documents/route.ts |
| 3 | Gate URL ingest route with checkKBRateLimit('url-ingest') | 0409548 | src/app/api/knowledge-bases/[id]/documents/url/route.ts |

## Installed Package Version

`@upstash/ratelimit@2.0.8` — installed as requested. Version confirmed in package.json.

## Call Site Placement Verification

Both call sites verified via awk line-order assertions:

| Route | Rate-limit line | Auth line | enqueueIngest line |
|-------|-----------------|-----------|--------------------|
| `/api/knowledge-bases/[id]/documents` (upload) | 43 | 39 | 106 |
| `/api/knowledge-bases/[id]/documents/url` (url-ingest) | 30 | 25 | 126 |

- Upload route: `auth (39) < rate-limit (43) < enqueueIngest (106)` — PASS
- URL route: `auth (25) < rate-limit (30) < enqueueIngest (126)` — PASS
- URL route: `rate-limit (30) < request.json() (37)` — PASS (before body parse + SSRF check + Firecrawl)

## Sample 429 Response Payloads

**Upload hourly limit hit** (kind: 'upload', hourly cap of 20 exhausted):
```json
{
  "error": "Rate limit exceeded — 20 uploads per hour",
  "retryAfterSeconds": 3542,
  "limit": 20,
  "used": 20
}
```
Headers: `Retry-After: 3542`

**Daily ingest limit hit** (either kind, daily cap of 100 exhausted):
```json
{
  "error": "Rate limit exceeded — 100 ingests per day",
  "retryAfterSeconds": 47123,
  "limit": 100,
  "used": 100
}
```
Headers: `Retry-After: 47123`

## Fail-OPEN Behavior

On any Redis error (network failure, Upstash outage, unconfigured env vars):
- `console.error("[kb-rate-limit] Redis failure — failing OPEN:", err)` is logged
- The request is allowed through (returns `{ ok: true }`)
- No 429 is returned during Redis incidents

## Known Follow-up

The reindex endpoint (`KB-API-09`, `src/app/api/knowledge-bases/[id]/documents/[docId]/reindex/route.ts`) re-triggers the ingest pipeline. If abuse patterns emerge via repeated reindex calls, that route may also need a rate-limit gate. Deferred to v1.6 or if traffic analysis surfaces the pattern.

## Deviations from Plan

None — plan executed exactly as written.

## Verification Results

```
pnpm tsc --noEmit: 0 errors in modified files (pre-existing test type errors in
  src/__tests__/security/hmac-verification.test.ts and plugin-injection.test.ts
  are unrelated to this plan — missing @types/jest config)

pnpm vitest run: 205 passed | 7 failed
  All 7 failures are pre-existing (access-control route audit for unrelated
  execution/trigger/cron routes; sse.test.ts tier backoff timing; token-limit
  error message format) — none caused by this plan's changes.
```

## Self-Check: PASSED

| Check | Result |
|-------|--------|
| src/lib/knowledge-base/rate-limit.ts exists | FOUND |
| src/app/api/knowledge-bases/[id]/documents/route.ts exists | FOUND |
| src/app/api/knowledge-bases/[id]/documents/url/route.ts exists | FOUND |
| commit 8fd2c5b (Task 1) | FOUND |
| commit 5852c60 (Task 2) | FOUND |
| commit 0409548 (Task 3) | FOUND |
