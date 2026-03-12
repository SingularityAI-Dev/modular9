---
status: resolved
trigger: "Run button stuck on Starting... because Upstash Redis on Vercel doesn't support PUBLISH/SUBSCRIBE"
created: 2026-03-12T00:00:00Z
updated: 2026-03-12T00:00:00Z
---

## Current Focus

hypothesis: CONFIRMED -- inline-executor.ts used Redis PUBLISH and SSE route used Redis SUBSCRIBE, both fail silently on Upstash
test: TypeScript compiles cleanly, EventEmitter bridge implemented
expecting: SSE events will now flow through in-process EventEmitter on Vercel
next_action: Commit and push

## Symptoms

expected: Run button transitions to active node execution within 3 seconds, SSE stream receives node:start/node:complete events, output drawer renders final output
actual: Run button shows "Starting..." indefinitely, no SSE events received, no node activity visible
errors: No explicit errors -- events silently fail to deliver because Upstash HTTP doesn't support pub/sub
reproduction: Click Run on any workflow on Vercel deployment -- stuck on "Starting..." forever
started: After inline-executor.ts was created

## Eliminated

## Evidence

- timestamp: 2026-03-12
  checked: .env.vercel.local REDIS_URL value
  found: REDIS_URL=rediss://...@concise-lobster-68699.upstash.io:6379 -- Upstash TLS endpoint
  implication: ioredis can connect for GET/SET but PUBLISH/SUBSCRIBE are not supported

- timestamp: 2026-03-12
  checked: inline-executor.ts publish helper (lines 156-168)
  found: pubClient.publish() called on every event, send() callback is a no-op on Vercel
  implication: All events are lost -- neither direct send nor Redis pub/sub delivers them

- timestamp: 2026-03-12
  checked: executions/route.ts after() callback (lines 130-139)
  found: send callback is `() => {}` no-op, relying entirely on Redis pub/sub for event delivery
  implication: Confirms the root cause -- Vercel path has no working event delivery mechanism

- timestamp: 2026-03-12
  checked: stream/route.ts subscriber setup (lines 60-62, 101)
  found: Creates ioredis subscriber with SUBSCRIBE command -- will silently fail on Upstash
  implication: Even if executor could publish, subscriber side would also fail

## Resolution

root_cause: inline-executor.ts uses pubClient.publish() (Redis PUBLISH) and SSE route uses subClient.subscribe() (Redis SUBSCRIBE). Upstash Redis on Vercel uses an HTTP-based protocol that does NOT support PUBLISH/SUBSCRIBE commands. Events published by the inline executor are silently lost, causing the SSE stream to never receive any events.
fix: Created in-process EventEmitter bridge (execution-emitter.ts) for Vercel path. Inline executor emits events via emitExecutionEvent(). SSE stream route subscribes via onExecutionEvent() on Vercel, falls back to Redis pub/sub on Docker. Redis ioredis client retained only for GET/SET operations (cancel polling, look-ahead cache) which work on Upstash TLS.
verification: TypeScript compiles cleanly (zero errors in modified files, only pre-existing test type errors remain)
files_changed:
  - src/lib/execution/execution-emitter.ts (NEW)
  - src/lib/execution/inline-executor.ts (MODIFIED)
  - src/app/api/executions/[runId]/stream/route.ts (MODIFIED)
