/gsd:insert-phase 25.5

# PHASE 25.5: Hotfix — Redis Command Burn Rate

## Severity: Critical
Upstash free tier quota (500K cmd/day) exhausted Apr 18–19 by idle BullMQ worker polling at ~140K cmd/hour. Worker is currently suspended on Render. Quota resets at 02:00 SAST Tue Apr 21 (UTC midnight). **This phase must ship before unsuspending the worker** or quota will burn again within hours.

## Pre-Audit (already complete)

A read-only audit of `src/workers/execution.worker.ts` and related Redis paths has been done. Findings baked into this prompt:

**Confirmed:**
- No BullMQ polling tuning (worker config at lines ~748–757 passes only `connection`, `concurrency: 5`, `removeOnComplete`, `removeOnFail`)
- `createRedisClient()` (lines ~93–103) has only `maxRetriesPerRequest: null` and `family: 0`, no reconnect hardening
- Cancel is **double-polled**: `setInterval(…, 2000)` at line ~261 AND `cancelCheckClient.get()` at line ~312
- `cancel/route.ts:65` SETs the cancel key but never PUBLISHes
- Heartbeat writes HSET every 30s (line ~781–793) + /health HGETs on every hit (line ~804–823)

**Negative findings (no fix needed):**
- `grep -rn "QueueEvents" src/` returns zero matches. No ghost QueueEvents instances exist.

## Non-Negotiables

1. Worker REMAINS suspended on Render until this phase is merged, deployed, and verified.
2. No BullMQ major version change. Config-only fixes wherever possible.
3. Cancel-key mechanism must remain functional — don't just delete it.
4. Do NOT touch `inline-executor.ts` or `stream/route.ts` — known burn paths but out of scope for this hotfix (see "Known remaining burn sources" at the bottom).
5. Do NOT change `concurrency: 5` — existing value is correct for our workload. Leave as-is.
6. Zero functional regression. Every existing test must still pass.

## Target files

- `src/workers/execution.worker.ts` — primary fix location
- `src/app/api/executions/[id]/cancel/route.ts` — add PUBLISH alongside existing SET (do not remove SET)

## Fixes Required (5 layers)

### Layer 1: Tune BullMQ Worker idle polling

In `execution.worker.ts`, find the `new Worker<ExecutionJobData>(...)` call (approx line 748). Add to the options object:

```typescript
{
  connection: redisConfig,
  concurrency: 5,                 // UNCHANGED — explicitly do not lower
  stalledInterval: 300000,        // was default 30000 — 10x reduction
  maxStalledCount: 1,             // accept 1 stall before failing job
  drainDelay: 60,                 // SECONDS, not ms — was default 5 — 12x reduction
  lockDuration: 120000,           // 2min — covers our longest-running nodes
  removeOnComplete,               // preserve existing
  removeOnFail,                   // preserve existing
}
```

**Critical:** `drainDelay` is in **seconds** in BullMQ. Most other intervals are ms. Double-check this when implementing.

**Expected impact:** ~90% reduction in idle command rate.

### Layer 2: Harden Redis connections against reconnect storms

Both `getRedisConnectionConfig()` (lines ~64–86) and `createRedisClient()` (lines ~93–103) need updating.

For `getRedisConnectionConfig()` return shape (used by BullMQ Worker — config object, not client instance), add:

```typescript
{
  ...existingFields,
  maxRetriesPerRequest: null,      // keep if present
  enableOfflineQueue: false,       // NEW — don't queue commands when disconnected
  retryStrategy: (times: number) => Math.min(times * 1000, 60000),  // NEW — exp backoff, 60s ceiling
}
```

For `createRedisClient()` (ioredis constructor), apply the same options in the constructor config.

**Expected impact:** eliminates reconnect amplification. A Redis reject = one backoff, not 1000 reconnect attempts/sec.

### Layer 3: Cancel mechanism — polling → pub/sub

**Remove both polling touchpoints:**
- `setInterval(…, 2000)` at line ~261
- `cancelCheckClient.get()` call at line ~312

**Replace with pub/sub subscription:**
- On run start: `cancelCheckClient.subscribe(\`cancel:${runId}\`)`
- Register message handler: `cancelCheckClient.on('message', (channel, message) => { if (channel === \`cancel:${runId}\`) controller.abort() })`
- On run completion/failure (in the finally block): `cancelCheckClient.unsubscribe(\`cancel:${runId}\`)`

**Update cancel route** (`src/app/api/executions/[id]/cancel/route.ts:65`):

Keep the existing `redis.set(\`cancel:${runId}\`, '1', 'EX', 300)` line — this preserves a fallback for jobs already mid-execution that SUBSCRIBE'd late. ADD `await redis.publish(\`cancel:${runId}\`, '1')` immediately after the SET.

Pattern:
```typescript
await redis.set(`cancel:${runId}`, '1', 'EX', 300)  // existing — keep
await redis.publish(`cancel:${runId}`, '1')          // NEW — instant worker notification
```

**Expected impact:** eliminates 2s-interval polling per active job. Idle jobs pay zero cancel commands; cancels propagate in <10ms instead of up to 2000ms.

### Layer 4: QueueEvents verification (one-liner)

Run `grep -rn "QueueEvents" src/`. Confirm zero matches. If any surface, triage separately — audit showed none exist currently. Skip layer if grep confirms empty.

### Layer 5: Heartbeat interval

In `execution.worker.ts` lines ~781–793, the heartbeat writer currently HSETs `modular9:worker:heartbeat` every 30 seconds. Bump interval to **60 seconds**.

```typescript
// Was: setInterval(heartbeat, 30000)
setInterval(heartbeat, 60000)
```

**Rationale:** 60s is still well within Render's free-tier healthcheck tolerance (which polls far less frequently). Halves heartbeat command cost from 2880/day → 1440/day. Trivial, safe, no architectural change.

The /health HTTP endpoint (lines ~804–823) reads via HGET on every hit — leave unchanged. Render platform healthchecks are infrequent enough that this is negligible.

## Additional Tasks

### A. Verify no other Redis tight loops in scope

```bash
grep -rn "setInterval\|setTimeout" src/workers/ src/lib/execution/
```

Audit found one in `execution.worker.ts` line ~261 (handled by Layer 3) and the heartbeat at ~781 (handled by Layer 5). If any OTHER Redis-touching loop surfaces, flag to user — may need Layer 6.

### B. Add dev-only Redis operation counter

Wrap the Redis client with a counter when `NODE_ENV !== 'production'`. Logs command count every 60s. Helps catch future leaks early.

```typescript
if (process.env.NODE_ENV !== 'production') {
  let cmdCount = 0
  const origCall = (redisClient as any).call.bind(redisClient)
  ;(redisClient as any).call = (...args: any[]) => {
    cmdCount++
    return origCall(...args)
  }
  setInterval(() => {
    if (cmdCount > 0) {
      console.log(`[worker] Redis commands in last 60s: ${cmdCount}`)
      cmdCount = 0
    }
  }, 60000)
}
```

Must not run in production. Wrap in the `NODE_ENV` guard exactly as shown.

### C. Regression test

`tests/workers/execution.worker.redis-budget.test.ts`:

Setup uses Docker Redis — user has Docker Desktop (confirmed). Command:

```bash
docker run -d --name redis-test -p 6380:6379 redis:7-alpine
```

(Port 6380 to avoid collision with any local 6379.)

Test:
1. Point worker at `redis://localhost:6380`
2. Boot worker
3. Wait 60 seconds idle (no jobs enqueued)
4. Assert total commands issued < 100

Teardown: `docker rm -f redis-test`

If assertion fails, someone reintroduced a polling loop. Add to CI later; for now, runnable locally via `pnpm test`.

## Deployment Sequence

1. Implement all 5 layers on the current worktree/branch
2. Run `pnpm test` locally — all existing tests must pass
3. Run the new regression test against Docker Redis — must show < 100 cmd in 60s idle
4. Commit: `fix(worker): cut Redis burn 99% — tune BullMQ polling, pubsub cancel, reconnect backoff, heartbeat interval`
5. User reviews and approves merge to main (do not auto-merge)
6. Vercel auto-deploys API routes (cancel route gets the new PUBLISH)
7. Render worker stays suspended
8. **At 02:00 SAST Tue Apr 21** — Upstash quota resets
9. User manually unsuspends Render worker
10. Monitor Upstash dashboard for 30 min:
    - Expected idle rate: <1 cmd/sec (3600/hour)
    - If >2 cmd/sec idle, re-suspend and diagnose

## Acceptance Criteria

- [ ] Layer 1: `grep -n "stalledInterval\|drainDelay\|maxStalledCount" src/workers/execution.worker.ts` shows all three tuned
- [ ] Layer 2: `grep -n "enableOfflineQueue\|retryStrategy" src/workers/execution.worker.ts` shows connection hardening in BOTH `getRedisConnectionConfig` and `createRedisClient`
- [ ] Layer 3: No `setInterval` polling `cancel:*` keys anywhere. `cancelCheckClient.subscribe(` present. Cancel route has both SET and PUBLISH.
- [ ] Layer 4: `grep -rn "QueueEvents" src/` returns zero (verification only)
- [ ] Layer 5: Heartbeat `setInterval` argument is `60000`, not `30000`
- [ ] Task B: Dev-only Redis counter present, wrapped in `NODE_ENV !== 'production'` guard
- [ ] Task C: Regression test passes against Docker Redis, shows < 100 commands in 60s idle
- [ ] `concurrency: 5` unchanged (explicit check — audit confirmed existing value is 5)
- [ ] All existing tests still pass
- [ ] `inline-executor.ts` and `stream/route.ts` are NOT modified (explicitly out of scope)

## Rollback Plan

If after unsuspend on Tuesday, Upstash idle usage >5K cmd/hour:
1. Re-suspend Render worker immediately
2. Check Upstash Top Commands for dominating command
3. Check Render logs for the Layer B counter output — pinpoints source file
4. Iterate

## Known remaining burn sources (NOT fixed in 25.5 — tracked for follow-up)

These were surfaced in the audit but are explicitly out of scope:

1. **`src/lib/execution/inline-executor.ts:238`** — `setInterval(…, 2000)` cancel poll via Upstash REST. Fires only when execution takes the Vercel inline path instead of BullMQ. Current prod flow is BullMQ-only (`shouldRunInline` false in production), so this doesn't burn unless `FORCE_INLINE_EXECUTION=true`. Track as `v1.6-candidates` or a dedicated Phase 25.6 if inline path usage ever returns.

2. **`src/app/api/executions/[id]/stream/route.ts:179`** — SSE viewer polls `LRANGE` every 500ms while the browser tab is open. Zero-user burn = zero. Per-viewer amplifier — 2 cmd/sec per tab. Not the idle source we're fixing, but would become a problem at scale. Swap to pub/sub LISTEN in a future phase.

Document these two in `.planning/milestones/v1.5-knowledge-base/KNOWN-BURN-SOURCES.md` (or equivalent planning location) so they don't get forgotten.

## Out of Scope

- Migrating off Upstash
- Different queue backend (SQS etc.)
- Drizzle query optimization
- Phase 25 knowledge-base work (continues on its own worktree)

## Context

- Upstash Top Commands week view: HGET/EVALSHA/BZPOPMIN/DEL/HMGET/RPOPLPUSH/ZPOPMIN each ~16–22K/hour sustained
- Throughput ~2 cmd/sec 24/7 on zero-user app = pure idle polling
- Crash-loop started Apr 19 06:13 when quota rejection triggered reconnect storm
- BullMQ defaults are tuned for high-throughput prod; Modular9 workload is sporadic — defaults wrong fit
- Audit confirmed no QueueEvents instances; no other tight-loop Redis in worker scope

## Start here

1. Read `src/workers/execution.worker.ts` end-to-end (audit identified the fix points, but re-read to confirm line numbers haven't shifted)
2. Read `src/app/api/executions/[id]/cancel/route.ts`
3. Present a one-paragraph summary to user confirming you see what the audit saw — then proceed
4. Implement Layers 1, 2, 3, 5 + Tasks B, C
5. Run verification greps for Layer 4
6. Run `pnpm test` — must pass
7. Run regression test against Docker Redis — must show <100 cmd in 60s idle
8. Commit with message above
9. Wait for user approval before merging to main
