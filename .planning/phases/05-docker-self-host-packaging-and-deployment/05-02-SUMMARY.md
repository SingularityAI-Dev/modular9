---
phase: 05-docker-self-host-packaging-and-deployment
plan: 02
subsystem: runtime-safety-and-monitoring
tags: [startup-guard, health-check, worker-heartbeat, version-check, self-host]
dependency_graph:
  requires: []
  provides: [startup-guard, health-endpoint, worker-heartbeat, version-check-api, version-banner]
  affects: [instrumentation, execution-worker, docker-healthcheck]
tech_stack:
  added: []
  patterns: [Next.js instrumentation hook, module-level cache, fire-and-forget version check]
key_files:
  created:
    - src/lib/startup-guard.ts
    - src/instrumentation.ts
    - src/app/api/health/route.ts
    - src/lib/version-check.ts
    - src/app/api/version/route.ts
    - src/components/version-banner.tsx
  modified:
    - src/workers/execution.worker.ts
decisions:
  - "[05-02]: isInsecure() checks both known defaults (case-insensitive) and length < 32 — covers common placeholder patterns and weak secrets"
  - "[05-02]: Health endpoint uses lazyConnect: true with maxRetriesPerRequest: 0 for fast-fail Redis health checks — avoids blocking on unreachable Redis"
  - "[05-02]: Worker heartbeat uses dedicated ioredis client separate from job pub/sub clients — isolates heartbeat from per-run client lifecycle"
  - "[05-02]: checkVersion() wraps entire body in try/catch and sets safe fallback — app starts regardless of GitHub API availability"
  - "[05-02]: VersionBanner gates on NEXT_PUBLIC_SELF_HOST_MODE env var (public prefix required for client components) — SaaS deployments never show banner"
metrics:
  duration_minutes: 2
  completed_date: "2026-03-01"
  tasks_completed: 2
  files_created: 6
  files_modified: 1
---

# Phase 05 Plan 02: Startup Guard, Health Endpoint, Worker Heartbeat, and Version Check Summary

**One-liner:** Default-secret guard via process.exit(1), /api/health with db/redis/worker checks, 30s worker heartbeat in Redis, and non-fatal GitHub version check with dismissable UI banner.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Startup guard, health endpoint, and worker heartbeat | 12669ae | src/lib/startup-guard.ts, src/instrumentation.ts, src/app/api/health/route.ts, src/workers/execution.worker.ts |
| 2 | Version check system and update banner | 837992b | src/lib/version-check.ts, src/app/api/version/route.ts, src/components/version-banner.tsx |

## What Was Built

### Startup Guard (`src/lib/startup-guard.ts`)

`assertSecureSecrets()` checks `ENCRYPTION_KEY` and `NEXTAUTH_SECRET` against a list of known defaults (`CHANGE_ME`, `changeme`, `your-secret-here`, `example`, `""`) using case-insensitive includes, and also rejects any value shorter than 32 characters. On failure it writes a clear error to stderr and calls `process.exit(1)`.

### Next.js Instrumentation Hook (`src/instrumentation.ts`)

The `register()` export (stable since Next.js 14) dynamically imports and calls `assertSecureSecrets` on startup, gated on `NEXT_RUNTIME === "nodejs"` to skip Edge runtime. Also fires `checkVersion()` in a fire-and-forget pattern when `SELF_HOST_MODE=true`.

### Health Endpoint (`src/app/api/health/route.ts`)

`GET /api/health` runs three checks in parallel via `Promise.allSettled`:
- **db**: `SELECT 1` via drizzle — validates PostgreSQL connectivity
- **redis**: `PING` via short-lived ioredis client — validates Redis connectivity
- **worker**: reads `HGET vulpin:worker:heartbeat last_seen` and checks age <= 60s

Returns `{ ok, db, redis, worker }` with HTTP 200 if all pass, 503 if any fail. Uses `runtime="nodejs"` and `dynamic="force-dynamic"`.

### Worker Heartbeat (`src/workers/execution.worker.ts`)

After startup, creates a dedicated `heartbeatClient` and immediately writes `last_seen = Date.now()` to `vulpin:worker:heartbeat`. A `setInterval` at 30 seconds keeps the heartbeat current. Both SIGTERM and SIGINT handlers clear the interval and disconnect the heartbeat client before closing the BullMQ worker.

### Version Check (`src/lib/version-check.ts`)

`checkVersion()` fetches `https://api.github.com/repos/vulpin/vulpin-modular/releases/latest` with a 5-second AbortSignal timeout. Strips the leading `v` from `tag_name`, compares against `npm_package_version` using numeric semver parts. Stores result in a module-level `versionStatus` variable. Any error sets `latest: null, updateAvailable: false` and returns silently.

### Version API (`src/app/api/version/route.ts`)

`GET /api/version` returns the cached `versionStatus` or a safe fallback `{ current: "unknown", latest: null, updateAvailable: false }` if the check hasn't run.

### Version Banner (`src/components/version-banner.tsx`)

Client component that fetches `/api/version` on mount (gated on `NEXT_PUBLIC_SELF_HOST_MODE`). Shows a dismissable amber banner with current/latest version when `updateAvailable` is true. Dismiss is session-scoped via useState.

## Decisions Made

- **isInsecure() double check:** Checks known defaults AND length < 32 — catches both placeholder values and intentionally weak secrets like random 10-character strings.
- **lazyConnect for health checks:** Health Redis clients use `lazyConnect: true, maxRetriesPerRequest: 0` — explicitly connect, check, disconnect. Fails fast when Redis is unreachable without hanging the request.
- **Dedicated heartbeat client:** Worker heartbeat uses its own ioredis client, separate from per-run pub/sub and cancel-check clients. This means heartbeat continues during and between job executions without lifecycle coupling.
- **Non-fatal version check:** Entire `checkVersion()` is in try/catch — app starts even if GitHub API is down, rate-limited, or unreachable. Version check is a convenience feature, not a gate.
- **NEXT_PUBLIC_ prefix for banner:** `NEXT_PUBLIC_SELF_HOST_MODE` required for client component access — differs from server-side `SELF_HOST_MODE` used in instrumentation.ts.

## Deviations from Plan

None - plan executed exactly as written.

## Self-Check: PASSED

All 6 created files verified present on disk. Both task commits (12669ae, 837992b) verified in git history.
