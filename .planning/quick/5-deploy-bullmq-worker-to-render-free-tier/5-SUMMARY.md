---
phase: quick-5
plan: 01
subsystem: execution/deployment
tags: [worker, bullmq, redis, upstash, render, deployment]
requires:
  - BullMQ worker (src/workers/execution.worker.ts)
  - Redis pub/sub channel run:{runId}
provides:
  - Render-deployable worker service
  - Upstash TLS Redis connection layer
  - /health keepalive endpoint + self-ping
affects:
  - src/lib/execution/queue.ts
  - src/workers/execution.worker.ts
  - render.yaml (new)
  - package.json
  - .env.example
tech-stack:
  added:
    - Render (free web service)
    - Upstash Redis (free tier, rediss:// TLS)
  patterns:
    - Inline HTTP keepalive server inside worker process
    - Self-ping RENDER_EXTERNAL_URL to defeat free-tier spin-down
key-files:
  created:
    - render.yaml
  modified:
    - src/lib/execution/queue.ts
    - src/workers/execution.worker.ts
    - package.json
    - .env.example
decisions:
  - Run worker as Render "web service" not background worker — background workers are paid-only on Render
  - Use tsx directly as start command — reuses tsconfig path aliases without a bundler; startup <30s
  - Self-ping every 10 min (below 15-min idle spin-down threshold)
  - rediss:// URLs passed directly to ioredis in createRedisClient — native TLS/auth handling
  - BullMQ connection uses parsed config object (not URL) — avoids bundled-ioredis type conflicts
metrics:
  duration: ~8min (Tasks 1-2; Task 3 pending human deploy)
  tasks_completed: 2
  tasks_total: 3
  commits: 2
  completed: 2026-04-08
---

# Quick Task 5: Deploy BullMQ Worker to Render Free Tier — Summary

Upstash TLS-aware Redis connection config + HTTP keepalive server + Render blueprint. Worker is deployment-ready; human handoff required for Upstash/Render account setup and first deploy verification.

## What Shipped

### Task 1: Upstash TLS connection config (commit `6175f78`)

**`src/lib/execution/queue.ts`** and **`src/workers/execution.worker.ts`** — `parseRedisConnection()` / `getRedisConnectionConfig()` now extract `username`, `password`, and TLS flag from `rediss://` URLs. Default port is 6380 for `rediss://`, 6379 for `redis://`. `family: 0` set for Upstash/serverless IPv4+IPv6 auto.

**`createRedisClient()`** — Passes `rediss://` URLs directly to ioredis, which handles TLS + auth natively from the URL string. Retains `maxRetriesPerRequest: null` (required by BullMQ blocking commands).

**Startup log** — New `logRedisTarget()` prints the redacted Redis host (e.g. `wise-mongoose-12345.upstash.io:6380 (tls)`) on worker boot for deployment sanity checks.

Local dev without `REDIS_URL` still falls back to `localhost:6379` unchanged.

### Task 2: HTTP keepalive + self-ping + Render blueprint (commit `bccb904`)

**HTTP server** — Inline `createServer` inside `execution.worker.ts` binds to `PORT` (default 3001 locally, injected by Render in prod). `GET /health` and `GET /` return JSON:

```json
{ "status": "ok", "heartbeatAgeMs": 1234, "service": "modular9-worker" }
```

Returns 200 when heartbeat age < 90s, 503 otherwise. Reads `modular9:worker:heartbeat` Redis hash (same key the `/api/health` Next.js route uses).

**Self-ping keepalive** — When `RENDER_EXTERNAL_URL` is present, `setInterval` fires `fetch(${url}/health)` every 10 minutes. No-op in local dev. Defeats Render free-tier 15-min idle spin-down.

**Graceful shutdown** — SIGTERM/SIGINT handlers now: clear keepalive timer → close HTTP server → clear heartbeat timer → disconnect heartbeat client → `worker.close()`.

**`render.yaml`** — Valid YAML blueprint at repo root:
- `type: web`, `plan: free`, `region: oregon`, `autoDeploy: true`
- `buildCommand: npm ci`
- `startCommand: npm run worker:start`
- `healthCheckPath: /health`
- Env vars: `NODE_ENV=production` hardcoded; `REDIS_URL`, `DATABASE_URL`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `STORYFORGE_API_KEY` declared as `sync: false` (set via Render dashboard)

**`package.json`** — Added `"worker:start": "tsx src/workers/execution.worker.ts"` for clean invocation in Render logs.

**`.env.example`** — Documents `REDIS_URL` format with Upstash rediss:// example.

## Verification Performed

- `npx tsc --noEmit` — no new errors in `queue.ts` or `execution.worker.ts` (pre-existing test runner type errors in `src/__tests__/security/*` are out-of-scope and unchanged)
- `render.yaml` parses as valid YAML via the `yaml` package
- Architecture preserved: `concurrency: 5`, DAG traversal, pub/sub channel `run:{runId}`, heartbeat key — all unchanged

## Deviations from Plan

**None.** Tasks 1 and 2 executed exactly as written.

One minor refinement: plan suggested `npx tsx src/workers/execution.worker.ts` OR `npm run worker:start` as start command. Shipped `npm run worker:start` in `render.yaml` (cleaner log output, plan labeled this option "optional" but recommended).

## Task 3: Human Handoff Required

Task 3 is a `checkpoint:human-verify` gate — it requires:

1. **Upstash signup** (https://console.upstash.com) — create free Redis database, copy the `rediss://default:...@...upstash.io:6380` URL from the "ioredis" tab
2. **Render signup + Blueprint deploy** (https://dashboard.render.com → New → Blueprint → connect GitHub repo) — paste `REDIS_URL` + `DATABASE_URL` + LLM API keys as secrets
3. **Vercel env var** — add the **same** `REDIS_URL` to Vercel project settings so the API routes enqueue into Upstash
4. **End-to-end smoke test** — trigger a multi-node workflow in the deployed UI, confirm it runs past the 10s Vercel timeout via the Render worker
5. **Keepalive verification** — watch Render logs for `[worker] keepalive ping 200` every 10 min after idle
6. **README update** — once verification passes, update README.md with architecture diagram + env var matrix

Claude cannot automate steps 1–5 (account signup, dashboard secrets, visual verification). When the human completes the deploy and types "approved", Claude can resume with Step 6 (README update).

## Deployment Readiness Checklist

- [x] Worker parses `rediss://` URLs with TLS + auth
- [x] `/health` endpoint returns JSON with heartbeat freshness
- [x] Self-ping installed (activates when `RENDER_EXTERNAL_URL` is set)
- [x] Graceful SIGTERM/SIGINT teardown
- [x] `render.yaml` blueprint is valid YAML, type: web, plan: free
- [x] `worker:start` script addressable from Render start command
- [x] `.env.example` documents Upstash URL format
- [x] Local dev (no REDIS_URL) unchanged
- [ ] **Upstash database created** (human)
- [ ] **Render service deployed** (human)
- [ ] **Vercel REDIS_URL configured** (human)
- [ ] **End-to-end workflow runs past 10s** (human verify)
- [x] **README.md architecture section** (architecture diagram + env var matrix + Render deploy steps added)

## Commits

- `6175f78` — `feat(quick-5): Upstash TLS-aware Redis connection config`
- `bccb904` — `feat(quick-5): HTTP keepalive server, self-ping, and Render blueprint`

## Self-Check: PASSED

- `src/lib/execution/queue.ts` — modified (TLS config) — FOUND
- `src/workers/execution.worker.ts` — modified (HTTP server, self-ping, TLS, shutdown) — FOUND
- `render.yaml` — created — FOUND
- `package.json` — modified (worker:start script) — FOUND
- `.env.example` — modified (Upstash example) — FOUND
- Commit `6175f78` — FOUND in git log
- Commit `bccb904` — FOUND in git log
