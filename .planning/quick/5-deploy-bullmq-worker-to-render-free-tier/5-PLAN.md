---
phase: quick-5
plan: 01
type: execute
wave: 1
depends_on: []
files_modified:
  - src/workers/execution.worker.ts
  - src/lib/execution/queue.ts
  - render.yaml
  - package.json
  - README.md
  - .env.example
autonomous: false
requirements:
  - Q5-01  # Worker runs as Render web service with /health keepalive
  - Q5-02  # Upstash Redis (TLS) connection works from queue + worker
  - Q5-03  # Deployment docs + env vars documented
must_haves:
  truths:
    - "Render worker process starts, connects to Upstash Redis, and logs 'waiting for jobs'"
    - "GET /health on the Render service returns 200 with heartbeat info"
    - "Self-ping keepalive hits /health every 10 minutes using RENDER_EXTERNAL_URL"
    - "Vercel API enqueues a job and the Render worker picks it up and executes"
    - "SSE events still stream to the browser via Redis pub/sub channel run:{runId}"
    - "Local development (no REDIS_URL or NODE_ENV=development) continues to work unchanged"
  artifacts:
    - path: "src/workers/execution.worker.ts"
      provides: "Worker bootstraps an HTTP keepalive server + self-ping in addition to existing BullMQ Worker"
      contains: "createServer"
    - path: "src/lib/execution/queue.ts"
      provides: "Upstash rediss:// TLS-aware connection config (family:0, tls, password, username)"
      contains: "rediss"
    - path: "render.yaml"
      provides: "Render blueprint — web service, build + start commands, env var declarations"
      contains: "type: web"
    - path: "README.md"
      provides: "Deployment architecture + Upstash/Render setup steps + env var matrix"
      contains: "Render"
  key_links:
    - from: "Render worker process"
      to: "Upstash Redis (rediss://)"
      via: "ioredis TLS connection in queue.ts + execution.worker.ts"
      pattern: "rediss://|tls:"
    - from: "Render worker HTTP server"
      to: "self /health endpoint"
      via: "setInterval fetch(RENDER_EXTERNAL_URL + '/health') every 10 minutes"
      pattern: "RENDER_EXTERNAL_URL"
    - from: "Vercel API routes (executions, chat, webhook)"
      to: "Upstash via getExecutionQueue().add(...)"
      via: "BullMQ Queue — already wired"
      pattern: "getExecutionQueue"
---

<objective>
Deploy the existing Modular9 BullMQ worker (`src/workers/execution.worker.ts`) as a Render free-tier **web service** backed by Upstash Redis, so workflow execution runs outside Vercel's 10s serverless timeout.

The worker code is already complete (DAG traversal, agent runner, connector bridge, KB retrieval, pub/sub, heartbeat, cancel polling). This plan adds only:
1. An HTTP keepalive server + self-ping loop around the existing worker
2. Upstash `rediss://` TLS-aware Redis connection config
3. `render.yaml` blueprint + build/start scripts
4. Env var + deployment documentation

Purpose: Long-running workflows (multi-node LLM pipelines) currently die at Vercel's 10s boundary. Moving execution to an always-on Render worker removes the cap.
Output: A deployable worker service + updated docs. Vercel hosting is untouched.
</objective>

<execution_context>
@/Users/rainierpotgieter/.claude/get-shit-done/workflows/execute-plan.md
@/Users/rainierpotgieter/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@CLAUDE.md
@src/workers/execution.worker.ts
@src/lib/execution/queue.ts
@src/app/api/executions/route.ts
@package.json
</context>

<tasks>

<task type="auto">
  <name>Task 1: Upstash TLS connection config in queue.ts and worker</name>
  <files>src/lib/execution/queue.ts, src/workers/execution.worker.ts</files>
  <action>
Upstash Redis requires TLS (`rediss://`) and password authentication. The current `parseRedisConnection()` and `getRedisConnectionConfig()` only extract `{ host, port }` — they drop `username`, `password`, and the TLS flag, which will fail against Upstash.

Update both functions (there are two near-identical copies — refactor or update both) to return an ioredis-compatible config:

```ts
function parseRedisConnection() {
  const url = process.env.REDIS_URL
  if (!url) {
    return {
      host: process.env.REDIS_HOST ?? "localhost",
      port: Number(process.env.REDIS_PORT ?? 6379),
    }
  }
  const parsed = new URL(url)
  const isTls = parsed.protocol === "rediss:"
  return {
    host: parsed.hostname,
    port: Number(parsed.port) || (isTls ? 6380 : 6379),
    username: parsed.username || undefined,
    password: parsed.password ? decodeURIComponent(parsed.password) : undefined,
    ...(isTls ? { tls: {} } : {}),
    // Upstash/serverless: prefer IPv4+IPv6 auto, and disable offline queue on the
    // short-lived Vercel side so enqueue fails fast instead of buffering.
    family: 0 as const,
  }
}
```

Also update `createRedisClient()` in `execution.worker.ts`: when `REDIS_URL` is a `rediss://` URL, pass it directly to `new Redis(url, { maxRetriesPerRequest: null, family: 0 })` — ioredis handles TLS + auth natively from the URL. Keep `maxRetriesPerRequest: null` (required by BullMQ for blocking commands).

Do NOT change the `concurrency: 5` or any DAG/execution logic — only the connection layer.

Add a startup log in `execution.worker.ts` that prints the redacted Redis host (e.g. `wise-mongoose-12345.upstash.io:6380 (tls)`) so deployment sanity checks are obvious.
  </action>
  <verify>
    <automated>npx tsc --noEmit</automated>
    <manual>Run a local Upstash test: `REDIS_URL="rediss://default:&lt;pass&gt;@&lt;host&gt;:6380" npm run worker` — worker should log "Execution worker started, waiting for jobs..." without ECONNREFUSED or auth errors.</manual>
    <sampling_rate>after task commits, before Task 2</sampling_rate>
  </verify>
  <done>
    - `queue.ts` and `execution.worker.ts` correctly parse `rediss://user:pass@host:port` URLs (TLS, auth, port).
    - `npx tsc --noEmit` passes.
    - Worker connects to a real Upstash instance when `REDIS_URL` is set to an Upstash `rediss://` URL.
    - Local dev without `REDIS_URL` still falls back to `localhost:6379` unchanged.
  </done>
</task>

<task type="auto">
  <name>Task 2: HTTP keepalive server + self-ping in execution.worker.ts, render.yaml, build scripts</name>
  <files>src/workers/execution.worker.ts, render.yaml, package.json, .env.example</files>
  <action>
**Part A — HTTP server inside the worker process.** Render free tier requires the service to bind to `PORT` and respond to HTTP health checks; "background workers" on Render are paid-only, so we run the worker as a **web service** with an inline HTTP server.

In `src/workers/execution.worker.ts`, after the `Worker` instantiation and heartbeat block (near the bottom, before the `SIGTERM` handler), add:

```ts
import { createServer } from "node:http"

const PORT = Number(process.env.PORT ?? 3001)

const httpServer = createServer(async (req, res) => {
  if (req.url === "/health" || req.url === "/") {
    // Read heartbeat freshness from Redis
    let lastSeen: string | null = null
    try {
      lastSeen = await heartbeatClient.hget(HEARTBEAT_KEY, "last_seen")
    } catch {}
    const ageMs = lastSeen ? Date.now() - Number(lastSeen) : null
    const healthy = ageMs !== null && ageMs < 90_000
    res.writeHead(healthy ? 200 : 503, { "content-type": "application/json" })
    res.end(JSON.stringify({
      status: healthy ? "ok" : "degraded",
      heartbeatAgeMs: ageMs,
      service: "modular9-worker",
    }))
    return
  }
  res.writeHead(404).end()
})

httpServer.listen(PORT, () => {
  console.log(`[worker] HTTP keepalive server listening on :${PORT}`)
})
```

**Part B — Self-ping keepalive.** After `httpServer.listen`, add a 10-minute self-ping loop that uses `RENDER_EXTERNAL_URL` (provided automatically by Render) to prevent the 15-min free-tier spin-down:

```ts
const KEEPALIVE_INTERVAL_MS = 10 * 60 * 1000
const externalUrl = process.env.RENDER_EXTERNAL_URL
const keepaliveTimer = externalUrl
  ? setInterval(() => {
      fetch(`${externalUrl}/health`)
        .then((r) => console.log(`[worker] keepalive ping ${r.status}`))
        .catch((e) => console.warn(`[worker] keepalive ping failed:`, e?.message))
    }, KEEPALIVE_INTERVAL_MS)
  : null
```

Extend the SIGTERM/SIGINT handlers to `clearInterval(keepaliveTimer)` and `httpServer.close()` before `worker.close()`.

**Part C — `render.yaml` blueprint** at the repo root:

```yaml
services:
  - type: web
    name: modular9-worker
    runtime: node
    plan: free
    region: oregon
    branch: main
    autoDeploy: true
    buildCommand: npm ci
    startCommand: npx tsx src/workers/execution.worker.ts
    healthCheckPath: /health
    envVars:
      - key: NODE_ENV
        value: production
      - key: REDIS_URL
        sync: false     # set via Render dashboard (secret)
      - key: DATABASE_URL
        sync: false
      - key: OPENAI_API_KEY
        sync: false
      - key: ANTHROPIC_API_KEY
        sync: false
      - key: STORYFORGE_API_KEY
        sync: false
      # RENDER_EXTERNAL_URL and PORT are injected automatically by Render
```

Note: we use `npx tsx` directly instead of a compile step so the worker reuses the existing `tsconfig.json` path aliases (`@/...`) without a bundler. Startup is well under 30s on free tier.

**Part D — package.json:** Add `"worker:start": "tsx src/workers/execution.worker.ts"` so the start command is script-addressable and Render logs show a clean invocation. (Optional — `npx tsx ...` in `render.yaml` also works.)

**Part E — `.env.example`:** Append (create file if absent):

```
# Worker / Queue (Upstash Redis)
REDIS_URL=rediss://default:<password>@<host>.upstash.io:6380
# Optional: force queue mode in local dev (defaults: dev=inline, prod=queue)
# USE_QUEUE=true
```

Do not break local dev: `REDIS_URL` unset still falls back to `localhost:6379`, and the HTTP server binds to whatever `PORT` is set (default 3001 — doesn't collide with Next's 3000).
  </action>
  <verify>
    <automated>npx tsc --noEmit &amp;&amp; node -e "require('js-yaml').load(require('fs').readFileSync('render.yaml','utf8'))"</automated>
    <manual>Local smoke test: `PORT=3001 npm run worker` in one terminal, then `curl -s http://localhost:3001/health | jq` — should return `{status:"ok", heartbeatAgeMs:&lt;small&gt;, service:"modular9-worker"}`. Then enqueue a job from the Vercel dev server and confirm the worker logs `[worker] processing job for run ...`.</manual>
    <sampling_rate>after task commits, before Task 3</sampling_rate>
  </verify>
  <done>
    - Worker process exposes GET /health returning 200 with heartbeat age.
    - `render.yaml` exists at repo root, is valid YAML, and declares a `type: web` `plan: free` service with build/start commands.
    - Self-ping timer installed when `RENDER_EXTERNAL_URL` is present; skipped otherwise.
    - SIGTERM/SIGINT cleanly stop the HTTP server, keepalive timer, heartbeat client, and BullMQ worker.
    - `.env.example` documents `REDIS_URL` format.
  </done>
</task>

<task type="checkpoint:human-verify" gate="blocking">
  <name>Task 3: Deploy to Render + Upstash, verify end-to-end, update README</name>
  <what-built>
    Tasks 1 & 2 produced a worker that speaks Upstash TLS Redis, exposes /health, self-pings, and is described by `render.yaml`. Task 3 is the human-required deployment steps that Claude cannot automate (account signups, dashboard secrets, first deploy). Claude will also update README.md with the final architecture once verification passes.
  </what-built>
  <how-to-verify>
**Step 1 — Upstash Redis (free, no credit card):**
1. Go to https://console.upstash.com → Sign up → Create Database → Redis → Free plan, Global region closest to your Render region.
2. Copy the `UPSTASH_REDIS_URL` in the "ioredis" tab — it should look like `rediss://default:AbC...@wise-mongoose-12345.upstash.io:6380`.

**Step 2 — Render deploy:**
1. https://dashboard.render.com → New → Blueprint → connect the Modular9 GitHub repo → it reads `render.yaml`.
2. When prompted for secrets, paste:
   - `REDIS_URL` = the Upstash rediss:// URL from step 1
   - `DATABASE_URL` = same Postgres URL Vercel uses (must be reachable from Render — if it's Vercel Postgres, use the direct/non-pooled URL)
   - `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `STORYFORGE_API_KEY` = same values as Vercel
3. Click Apply → wait for first deploy (~2-4 min).
4. Expected in Render logs:
   ```
   [worker] HTTP keepalive server listening on :10000
   [worker] Execution worker started, waiting for jobs...
   ```
5. Visit `https://modular9-worker.onrender.com/health` → should return `{"status":"ok", ...}`.

**Step 3 — Vercel env vars:**
1. In the Vercel project settings, add `REDIS_URL` with the **same** Upstash URL (Vercel enqueues, Render consumes).
2. Redeploy Vercel (or trigger any commit).

**Step 4 — End-to-end smoke test:**
1. Open the deployed Modular9 UI.
2. Run any multi-node workflow that used to hit the 10s timeout.
3. Expected behavior:
   - API returns immediately with `{ executionId, status: "queued" }` (check Network tab).
   - Monitor panel streams node:start / node:complete events in real time.
   - Run completes past the 10s mark without a FUNCTION_INVOCATION_TIMEOUT.
   - Render logs show `[worker] processing job for run ...` and `[worker] publish run:complete for run ...`.
4. Check Upstash dashboard: commands/day should be &lt;&lt; 10k for a single run.

**Step 5 — Keepalive verification (after ~15 min of idle):**
1. Watch Render logs for `[worker] keepalive ping 200` lines every 10 min.
2. Service should remain "Live" (not spun down) after 20+ minutes of idle.

**Step 6 — Have Claude update README.md** with:
- ASCII architecture diagram (Browser → Vercel → Upstash → Render Worker → DB/LLMs → SSE back to Browser)
- Env var matrix (Vercel side / Render side)
- Local dev notes (inline executor used when `REDIS_URL` unset)
- Link to `render.yaml` and Upstash setup
  </how-to-verify>
  <resume-signal>
Type "approved" once /health returns 200 on Render AND a real workflow run on the deployed Vercel UI completes past 10s via the Render worker. If anything fails, paste the failing Render log line or Vercel response and Claude will patch it.
  </resume-signal>
</task>

</tasks>

<verification>
- `npx tsc --noEmit` passes after Tasks 1 and 2.
- `render.yaml` is valid YAML and Render Blueprint import succeeds.
- Live `/health` endpoint returns 200 from the Render URL.
- A real workflow run executed via the deployed UI completes successfully past the 10s Vercel timeout, end-to-end.
- Upstash daily command count stays well below the 10k free-tier limit per run.
- Local dev (no REDIS_URL) still works unchanged (inline executor fallback preserved).
</verification>

<success_criteria>
- Render free-tier web service `modular9-worker` is live and auto-deploys from `main`.
- Upstash Redis is the job queue; Vercel enqueues, Render consumes.
- SSE events reach the browser via the existing Redis pub/sub channel `run:{runId}` — no SSE code changes required.
- Self-ping keepalive prevents the 15-min spin-down.
- README documents the deployment.
- No paid services. No credit card. Backward compatible with local dev.
</success_criteria>

<output>
After completion, create `.planning/quick/5-deploy-bullmq-worker-to-render-free-tier/5-SUMMARY.md` capturing: the Upstash/Render URLs used, the exact `render.yaml` shipped, any snags during first deploy (TLS, Postgres reachability, cold-start timing), and the Upstash command-count observed for a representative run.
</output>
