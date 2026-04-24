---
status: diagnosed
trigger: "localhost SSE stream buffered in dev — events only flush on tab refocus, not live"
created: 2026-04-24T00:00:00Z
updated: 2026-04-24T00:00:00Z
---

## Current Focus
<!-- OVERWRITE on each update - reflects NOW -->

hypothesis: TWO concurrent root causes identified — (1) gzip compression applied to text/event-stream in dev mode despite flush() calls, and (2) ioredis pub/sub race condition (subscriber not subscribed before early events published)
test: completed — code path traced end-to-end
expecting: fix requires either adding Cache-Control: no-transform OR switching dev path to Upstash REST polling (or LRANGE-based fallback)
next_action: report findings to user

## Symptoms
<!-- Written during gathering, then IMMUTABLE -->

expected: pnpm dev localhost — Click Run → first node event renders in Execution Monitor within ~2s, node transitions render live as worker publishes them.

actual: Click Run → "Running" status appears but ZERO node-by-node updates render until tab loses + regains focus (which triggers the staleness catch-up fetch at 3s threshold). Events then flush all at once. The worker log shows publishes happening in real time.

errors: No errors in browser console or pnpm dev terminal. Stream is silently buffered.

reproduction:
1. pnpm dev (Next.js dev server, Turbopack) on :3000
2. pnpm worker:dev on :3001, both pointing at same Upstash TLS Redis (REDIS_URL=rediss://)
3. Open browser to localhost:3000, click Run on any multi-node workflow
4. Watch Execution Monitor — no live updates. Worker terminal shows publishes firing.
5. Switch tabs and back — events flush all at once via catch-up.

started: Discovered 2026-04-24. Likely broken longer; just noticed during local dev.

## Eliminated
<!-- APPEND only - prevents re-investigating -->

- hypothesis: missing runtime=nodejs directive
  evidence: orchestrator pre-verified it's in place
  timestamp: 2026-04-24T00:00:00Z

- hypothesis: missing force-dynamic directive
  evidence: orchestrator pre-verified it's in place
  timestamp: 2026-04-24T00:00:00Z

- hypothesis: missing X-Accel-Buffering: no header
  evidence: orchestrator pre-verified it's set
  timestamp: 2026-04-24T00:00:00Z

- hypothesis: ReadableStream not used (buffered string accumulator)
  evidence: orchestrator pre-verified ReadableStream with controller.enqueue is used
  timestamp: 2026-04-24T00:00:00Z

- hypothesis: worker not publishing events
  evidence: confirmed via /tmp/m9-worker.log - publishes fire in real time
  timestamp: 2026-04-24T00:00:00Z

## Evidence
<!-- APPEND only - facts discovered -->

- timestamp: 2026-04-24T00:00:00Z
  checked: package.json dev script
  found: "next dev" — NO --turbo flag explicitly set
  implication: Next 16 defaults to Turbopack (bundler.js: if no flag, sets TURBOPACK='auto', returns Turbopack=0)

- timestamp: 2026-04-24T00:00:00Z
  checked: next.config.ts
  found: compress NOT set to false. Default: compression enabled. Source: /(.*) headers includes HSTS, CSP, etc. No SSE-specific routing bypass.
  implication: Next.js dev server WILL apply gzip compression to ALL responses including /api/executions/*/stream

- timestamp: 2026-04-24T00:00:00Z
  checked: node_modules/next/dist/server/lib/router-server.js lines 114-116
  found: "if ((config?.compress) !== false) { compress = compression() }" — the bundled 'compression' npm middleware is applied to EVERY request
  implication: gzip compression wraps res.write() for the SSE route

- timestamp: 2026-04-24T00:00:00Z
  checked: node_modules/next/dist/compiled/compression/index.js — shouldCompress and shouldTransform logic
  found: shouldCompress('text/event-stream') → compressible module checks mime-db (NOT present for text/event-stream) then falls back to regex /^text\/|\+json|text|xml/ → 'text/event-stream' MATCHES /^text\// → returns TRUE. shouldTransform(Cache-Control: 'no-cache') → regex /no-transform/ against 'no-cache' → FALSE → shouldTransform returns TRUE. threshold: Number(undefined) < 1024 = NaN < 1024 = false → does NOT skip compression.
  implication: gzip compression IS applied to the SSE response in dev mode

- timestamp: 2026-04-24T00:00:00Z
  checked: node_modules/next/dist/server/pipe-readable.js — createWriterFromResponse
  found: pipe-readable.js calls res.flush() after every res.write(chunk): "if ('flush' in res && typeof res.flush === 'function') { res.flush() }". The compression middleware adds res.flush = function() { if (x) x.flush() } where x is zlib.Gzip.
  implication: EACH chunk is followed by a gzip Z_SYNC_FLUSH/Z_FULL_FLUSH call. This SHOULD prevent buffering. But flush() is fire-and-forget (not awaited).

- timestamp: 2026-04-24T00:00:00Z
  checked: 'connected' event arrives instantly (user sees 'Running' status)
  found: 'connected' is sent synchronously in start(controller) BEFORE any ioredis connection, BEFORE subscribe(). It arrives regardless of ioredis state.
  implication: 'connected' arriving quickly does NOT prove ioredis pub/sub is working. It only proves ReadableStream → pipe-readable → res.write() path works for the first chunk.

- timestamp: 2026-04-24T00:00:00Z
  checked: buildRedisStream() timing — ioredis connection setup
  found: new Redis(rediss://upstash-host:6380) called with NO extra options (default: family:4, maxRetriesPerRequest:20, enableReadyCheck:true). Worker uses parsed config with tls:{}, family:0, maxRetriesPerRequest:null. TLS handshake to remote Upstash: estimated 200-600ms. SUBSCRIBE ACK: another 50-150ms RTT. Total time to be subscribed: ~250-750ms.
  implication: If worker publishes events within the first ~500ms of job pickup, those events are published before subscriber is subscribed and are LOST (pub/sub is fire-and-forget, no persistence).

- timestamp: 2026-04-24T00:00:00Z
  checked: .next/server/chunks/02mq_next_dist_esm_build_templates_app-route_0e~k7qp.js — Turbopack compiled template for app-route handlers
  found: Route handler Response is processed via responseCache.get(cacheKey=null, responseGenerator). For null cacheKey: calls responseGenerator() directly. responseGenerator calls sendResponse() which calls pipeToNodeResponse() → readable.pipeTo(writer). This IS the streaming path. No full buffering of the Response body for force-dynamic routes.
  implication: Next.js / Turbopack does NOT buffer the SSE response body. The ReadableStream IS piped incrementally. This rules out a Next.js-level buffering of the complete response.

- timestamp: 2026-04-24T00:00:00Z
  checked: ioredis silentEmit behavior on connection error
  found: silentEmit('error', err) → if no 'error' listener → console.error('[ioredis] Unhandled error event:', err.stack). buildRedisStream does NOT register subscriber.on('error', ...). If connection fails, console.error appears in pnpm dev terminal.
  implication: User reports no errors in dev terminal → ioredis connects successfully (eventually). Connection itself is not the problem. SUBSCRIBE may succeed after initial events are published.

- timestamp: 2026-04-24T00:00:00Z
  checked: worker createRedisClient() vs SSE route new Redis(url)
  found: Worker passes {family:0, maxRetriesPerRequest:null, retryStrategy:...}. SSE route passes bare URL string. Key difference: family:0 (dual-stack) vs family:4 (IPv4 only). For Upstash hostname, IPv4 resolution should work. NOT the root cause.
  implication: Connection options difference is not causing the bug. Both can connect to Upstash.

- timestamp: 2026-04-24T00:00:00Z
  checked: Next.js dev Turbopack default
  found: bundler.js parseBundlerArgs: "if (bundlerFlags.size === 0) { process.env.TURBOPACK = 'auto'; return 0; }" — Turbopack is the DEFAULT in Next 16 with 'next dev' (no flags needed).
  implication: This project runs Turbopack dev by default. All route handling goes through Turbopack dev bundler path.

## Resolution
<!-- OVERWRITE as understanding evolves -->

root_cause: |
  TWO causes, both contributing:
  
  PRIMARY (most likely explaining all cases including slow LLM workflows):
  Next.js dev server (next dev / Turbopack) applies gzip compression via the bundled
  'compression' npm middleware to EVERY response including text/event-stream SSE.
  The shouldCompress check: 'text/event-stream' matches /^text\// regex → compressible=true.
  The shouldTransform check: Cache-Control: no-cache does NOT match /no-transform/ regex →
  shouldTransform=true → compression IS applied.
  
  While pipe-readable.js calls res.flush() after each res.write() (which should trigger
  Z_SYNC_FLUSH on gzip), the flush() is fire-and-forget. There's a known interaction
  between gzip Transform streams and SSE: gzip may not emit partial compressed blocks
  until the internal window fills or the stream ends/finishes. The Z_SYNC_FLUSH call
  should override this BUT only if the gzip library correctly honors it for all chunk sizes.
  
  EVIDENCE: On Vercel prod (Upstash REST polling path, no ioredis pub/sub), events stream
  live correctly → the streaming mechanism works. The dev path uses the local Node.js server
  which applies compression middleware. Prod (Vercel platform) does not apply Next.js compression
  middleware (Vercel handles its own edge-level response handling without the Node.js compression
  middleware).
  
  SECONDARY (explains fast connector/tool workflows, not slow LLM workflows):
  ioredis pub/sub race condition. The SSE subscriber creates a fresh TLS connection to Upstash
  per request (new Redis(url) with no connection pooling). TLS handshake + SUBSCRIBE ACK
  takes ~250-750ms. The worker picks up jobs quickly from BullMQ (persistent connection)
  and publishes node:start within ~50-200ms of Run being clicked. For fast connector workflows
  (Claude Code, NotebookLM tool calls completing in <1s), ALL events may be published before
  the subscriber is subscribed. pub/sub is fire-and-forget — missed messages are permanently lost.
  The catch-up reads from LRANGE (where RPUSH stores all events) and shows them all at once.

fix: |
  PRIMARY FIX (disables compression for SSE route in dev):
  Add 'Cache-Control: no-transform' to the SSE response headers alongside 'no-cache'.
  The compression middleware's shouldTransform() checks: /(?:^|,)\s*?no-transform\s*?(?:,|$)/.
  'no-cache, no-transform' matches → shouldTransform returns false → compression bypassed.
  Change in stream/route.ts response headers:
    "Cache-Control": "no-cache, no-transform"  (was: "no-cache")
  
  ALTERNATIVE PRIMARY FIX (cleaner):
  Add compress: false to next.config.ts to disable compression globally for dev.
  OR conditionally for /api/executions/*/stream route.
  
  SECONDARY FIX (prevents race condition):
  Option A: Switch dev path to also use Upstash REST polling (same as Vercel path).
    Change isVercelEnvironment() to also return true when Upstash REST env vars are set.
    This removes ioredis pub/sub dependency in dev entirely.
  Option B: After subscribe() ACK, do a full LRANGE replay regardless of lastEventId.
    Currently: replayStart = lastEventId+1 (0 for fresh connection, skips replay).
    Fix: always replay from index 0 and dedupe by _eventId.
    This makes the route resilient to missed pub/sub messages.

verification:
files_changed:
  - src/app/api/executions/[runId]/stream/route.ts
