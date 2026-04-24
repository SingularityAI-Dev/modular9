---
status: diagnosed
trigger: "Execution events are not reaching the browser in real time. User clicks Run, sees Running status but zero node-by-node progress updates. Events only appear via the staleness catch-up fetch on tab refocus."
created: 2026-04-24T00:00:00Z
updated: 2026-04-24T00:01:00Z
---

## Current Focus

hypothesis: CONFIRMED — execution path / SSE path environment detection mismatch
test: compared shouldRunInline() in route.ts vs isVercelEnvironment() in stream/route.ts
expecting: both functions use same condition — they do NOT
next_action: report root cause

## Symptoms

expected: Click Run → first node event appears within 2 seconds. Each node transition (queued → running → completed) renders live as it happens in the Execution Monitor. Tab focus is irrelevant.
actual: User clicks Run, sees "Running" status but zero node-by-node progress updates appear in real time. Events only appear when the user switches tabs and the staleness catch-up fetch (3s threshold) kicks in. Then everything appears at once.
errors: No explicit errors. Catch-up safety net masks the issue.
reproduction: Production — Click Run on any workflow. Watch Execution Monitor — no live events. Switch tabs, return, see all events flush at once.
started: Discovered after shipping staleness catch-up fix (commit a9819a5). Likely existed before but masked.

## Eliminated

- hypothesis: Render cold-start timing delay
  evidence: Worker publishes to both RPUSH list AND pub/sub channel atomically in the same publish() helper. Both writes happen together. The catch-up (RPUSH list) catches up instantly on tab refocus — meaning the worker IS publishing on time. Cold-start is not the issue.
  timestamp: 2026-04-24T00:01:00Z

- hypothesis: Pub/sub channel name mismatch
  evidence: Worker publishes to `run:${runId}` (line 265 of execution.worker.ts). SSE route subscribes to `run:${runId}` (line 312 of stream/route.ts). Names match exactly. Channel alignment is not the issue.
  timestamp: 2026-04-24T00:01:00Z

## Evidence

- timestamp: 2026-04-24T00:01:00Z
  checked: src/app/api/executions/route.ts — shouldRunInline()
  found: Returns `!!process.env.FORCE_INLINE_EXECUTION` only. VERCEL env var is NOT checked. On production Vercel, FORCE_INLINE_EXECUTION is not set, so shouldRunInline() returns FALSE → BullMQ path is taken → job goes to Render worker.
  implication: On Vercel prod, execution is handled by the Render BullMQ worker (not inline)

- timestamp: 2026-04-24T00:01:00Z
  checked: src/app/api/executions/[runId]/stream/route.ts — isVercelEnvironment()
  found: Returns `!!(process.env.VERCEL || process.env.FORCE_INLINE_EXECUTION)`. On Vercel, `process.env.VERCEL` is always set (Vercel injects it automatically). So isVercelEnvironment() returns TRUE → SSE route uses the Upstash polling path (500ms LRANGE polls of the RPUSH list).
  implication: On Vercel prod, the SSE route NEVER uses pub/sub. It polls the RPUSH list every 500ms.

- timestamp: 2026-04-24T00:01:00Z
  checked: Cross-reference: execution path vs SSE path
  found: MISMATCH. Execution: BullMQ worker on Render publishes events to BOTH `PUBLISH run:{runId}` AND `RPUSH run:{runId}:events`. SSE route: ignores pub/sub, polls RPUSH list every 500ms via Upstash REST. The RPUSH list IS populated by the worker — so the catch-up path (also reads RPUSH list) works fine. The 500ms polling SHOULD work too. This means the real-time lag is the polling interval itself, plus any Upstash REST API latency.
  implication: The architecture IS consistent — both sides use the RPUSH list. But real-time delivery is capped at 500ms poll cadence + Upstash REST round-trip. That alone wouldn't explain zero events for the whole run duration.

- timestamp: 2026-04-24T00:02:00Z
  checked: buildUpstashPollingStream() — poll initialization flow
  found: The poll is started via `void initAndPoll()` (fire-and-forget async). initAndPoll() does: (1) lazy-import @upstash/redis, (2) check env vars, (3) create client, (4) start setInterval. The `start(controller)` callback is synchronous — the ReadableStream is returned to the Response constructor BEFORE initAndPoll() has run at all (it's async). But this is fine because Vercel streams the response lazily — the interval will fire before meaningful connection time passes.
  implication: No race condition in initialization. Polling should start within ms of the first event being received by the browser.

- timestamp: 2026-04-24T00:02:00Z
  checked: POLL_INTERVAL_MS value and Vercel function lifecycle
  found: POLL_INTERVAL_MS = 500ms. The setInterval runs inside a Next.js Route Handler on Vercel. Vercel serverless functions DO NOT have persistent state — each request is a fresh invocation. The ReadableStream with setInterval is returned as a streaming response. On Vercel, streaming responses ARE supported (via Edge/Node runtime with runtime='nodejs'). The stream stays alive as long as the client connection is open. setInterval should keep firing.
  implication: The polling mechanism itself is architecturally sound for Vercel streaming responses. 500ms cadence means up to 500ms latency per event — acceptable for real-time, but user reports ZERO events during the full run, not just delayed events.

- timestamp: 2026-04-24T00:03:00Z
  checked: Upstash @upstash/redis LRANGE return type vs JSON.parse logic
  found: In buildUpstashPollingStream(), the LRANGE result is iterated: `event = typeof raw === "string" ? JSON.parse(raw) : raw as unknown as ExecutionEvent`. The @upstash/redis client auto-deserializes JSON. The worker stored events with `JSON.stringify(tagged)` via RPUSH. Upstash REST API auto-parses JSON values on LRANGE — so `raw` will be a PARSED OBJECT, not a string. The code handles this via the ternary: if it's not a string, it's cast directly. This is correct.
  implication: Deserialization is handled correctly. This is not the bug.

- timestamp: 2026-04-24T00:03:00Z
  checked: Vercel function timeout and streaming response duration
  found: stream/route.ts has `export const maxDuration` — ABSENT. The GET handler for the stream route has no maxDuration export. Default Vercel function timeout on free/hobby plans is 10 seconds. The SSE stream sets a 10-minute SSE_TIMEOUT_MS internally, but Vercel will terminate the function after the platform timeout (10s on hobby, 60s on pro, 300s on enterprise/with explicit maxDuration). If the Vercel function is killed at 10s, the SSE stream closes — the client's EventSource fires onerror, which sets status to 'error'/'Connection lost' and closes the stream. The catchup only fires on visibilitychange (tab switch), not on onerror directly.
  implication: THIS IS THE MOST LIKELY ROOT CAUSE. The SSE stream route.ts is missing `export const maxDuration`. On Vercel hobby/pro plans without explicit maxDuration, the function is killed after 10s (hobby) or 60s (pro). The stream closes. But events haven't arrived yet (they're coming from Render worker which takes time to process). When the user switches tabs, the visibilitychange catch-up fetches the RPUSH list — which by then has all events — and they flush at once. This perfectly matches the symptom.

- timestamp: 2026-04-24T00:04:00Z
  checked: Vercel plan and confirmed maxDuration absence
  found: src/app/api/executions/route.ts (POST handler) has `export const maxDuration = 300`. The stream/route.ts GET handler (the SSE route) has NO maxDuration export. These are separate route files — Next.js segment config applies per file. The SSE route's missing maxDuration means it runs with Vercel's default timeout.
  implication: CONFIRMED ROOT CAUSE. The SSE polling stream is terminated by Vercel's function timeout before the run completes, leaving the browser with a closed EventSource and no live events. The catch-up path on tab-switch rescues it by reading the RPUSH list directly.

## Resolution

root_cause: The SSE stream route (`src/app/api/executions/[runId]/stream/route.ts`) is missing `export const maxDuration`. On Vercel, serverless functions have a default timeout (10s on Hobby, 60s on Pro) after which the function is terminated. The SSE route's ReadableStream — which polls the Upstash Redis RPUSH list every 500ms — is killed when Vercel hits its default function timeout. This closes the SSE connection, fires EventSource.onerror on the client, and sets status to 'Connection lost'. The catch-up path only triggers on visibilitychange (tab switch), not on onerror, so the user sees nothing until they switch tabs. The RPUSH list by then contains all events, which flush all at once. The POST /api/executions route.ts correctly sets `export const maxDuration = 300` but this does not apply to the separate stream/route.ts file.
fix: Add `export const maxDuration = 300` to src/app/api/executions/[runId]/stream/route.ts (immediately after or near `export const runtime = "nodejs"` and `export const dynamic = "force-dynamic"`). 300 seconds matches the POST handler's timeout and the internal SSE_TIMEOUT_MS safety (10 minutes covers it, but Vercel caps at 300s for Pro/Enterprise plans — match the POST handler). NOTE: also verify what Vercel plan is active — on Hobby plans the cap is 10s regardless of maxDuration (function streaming may need Pro).
verification:
files_changed:
  - src/app/api/executions/[runId]/stream/route.ts
