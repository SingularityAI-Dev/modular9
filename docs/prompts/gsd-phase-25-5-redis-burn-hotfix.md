/gsd:insert-phase 25.5

# PHASE 25.5: Hotfix — Redis Command Burn Rate

## Severity: Critical
Upstash free tier quota (500K cmd/day) exhausted Apr 18-19 by idle BullMQ worker polling at ~140K cmd/hour. Worker is currently suspended on Render. Quota resets at 02:00 SAST Tue Apr 21 (UTC midnight). **This phase must ship before unsuspending the worker** or quota will burn again within hours.

## Diagnosis (confirmed by Upstash metrics Apr 13-20)

Top Commands over 7 days reveal BullMQ idle polling signature:
- HGET: 22K/hr
- EVALSHA: 19K/hr
- BZPOPMIN: 16K/hr (blocking pop on wait queue)
- DEL: 16K/hr
- HMGET: 16K/hr
- RPOPLPUSH: 16K/hr
- ZPOPMIN: 16K/hr (delayed queue poll)

Throughput chart shows sustained ~2 cmd/sec 24/7 on a zero-user app — pure idle overhead. Crash-loop reconnect storms (from Redis rejecting commands at the cap) amplified this 10x in the final hours.

Connections chart shows 3 persistent TCP connections holding continuously: Worker, pub/sub, and cancel-key-check clients.

**Root cause = BullMQ default polling intervals (`stalledInterval: 30s`, `drainDelay: 5s`) combined with a polling-based cancel-check loop and no reconnect backoff.**

## Non-Negotiables

1. Worker must REMAIN suspended on Render until this phase is merged, deployed, and verified on a Neon branch.
2. Do not change BullMQ major version. Config-only fixes unless absolutely necessary.
3. Cancel-key check must remain functional — don't just delete it to save commands.
4. Look-ahead filter Redis cache (if it uses Redis) stays untouched — that's cheap and necessary.
5. Zero functional regression — every existing test in `tests/` must still pass.

## Target file
`src/workers/execution.worker.ts` — the only file with the leak. No schema changes, no migrations, no UI.

## Fixes Required (4 layers)

### Layer 1: Tune BullMQ Worker idle polling

In `execution.worker.ts`, find the `new Worker<ExecutionJobData>(...)` call. Extend the third-argument options object with:

```typescript
{
  connection: redisConfig,
  concurrency: 1,  // or existing value — don't change concurrency unless already unset
  stalledInterval: 300000,      // was default 30000 — 10x reduction
  maxStalledCount: 1,           // accept 1 stall before failing job
  drainDelay: 60,               // was default 5 — 12x reduction on empty-queue polling
  lockDuration: 120000,         // leave if already set; default 30s is fine for our workloads
}
```

`drainDelay` is in **seconds** (BullMQ oddity — most intervals are ms). Double-check when implementing.

**Expected impact:** ~90% reduction in idle command rate.

### Layer 2: Harden Redis connection against reconnect storms

The `connection` config passed to BullMQ Worker and to any standalone `Redis` client creations must include:

```typescript
{
  ...existingRedisConfig,
  maxRetriesPerRequest: null,        // already present — keep
  enableOfflineQueue: false,         // NEW — don't queue commands when disconnected (prevents burst on reconnect)
  retryStrategy: (times: number) => {
    // Exponential backoff with ceiling at 60s — stops hammering Redis when it rejects
    return Math.min(times * 1000, 60000)
  },
}
```

Apply to:
- BullMQ `Worker` connection (the config object passed, not an ioredis instance — BullMQ bundles its own ioredis)
- `createRedisClient()` factory (used for pub/sub and cancel-check clients)

**Expected impact:** eliminates reconnect amplification. One Redis reject = one backoff period, not 1000 reconnects/sec.

### Layer 3: Replace cancel-key polling with pub/sub

Current behaviour (inferred): `cancelCheckClient` is a Redis client that polls `cancel:{runId}` keys during job execution. On long-running jobs with many nodes, this means many GET/EXISTS calls.

Replace with:
- On run start: `cancelCheckClient.subscribe(\`cancel:${runId}\`)`
- On run completion/failure: `cancelCheckClient.unsubscribe(\`cancel:${runId}\`)`
- Replace the polling loop with an event listener: `cancelCheckClient.on('message', (channel, message) => { if (channel === \`cancel:${runId}\`) controller.abort() })`

The cancel-publish side (wherever `/api/executions/[id]/cancel` lives) must `PUBLISH` to `cancel:{runId}` instead of (or in addition to, for backward compat) setting a key.

**Check both sides.** If the cancel route writes a key AND publishes, worker can subscribe only. If the route only writes a key, you MUST update the route OR keep a fallback key-check at job end (one EXISTS call per job, cheap).

**Expected impact:** eliminates O(nodes × pollIntervals) cancel-check commands. Active jobs pay ~2 commands (sub + unsub) instead of hundreds.

### Layer 4: Audit for ghost QueueEvents instances

Search the codebase for `new QueueEvents(` — anywhere this is instantiated creates another always-on polling client.

```bash
grep -rn "QueueEvents" src/
```

If found:
- If it's used for SSE event forwarding from worker to browser → **keep it, but consolidate** so there's exactly ONE QueueEvents instance per process, not one per request
- If it's used for something the Worker's own handler could do → remove it, emit events inline from the handler

**Expected impact:** depends on findings. Each QueueEvents instance removed = ~50K cmd/day saved.

## Additional Tasks

### A. Verify no execution code path calls Redis in a tight loop

Quick audit:
```bash
grep -rn "redis\|pubClient\|cancelCheckClient" src/workers/ src/lib/execution/ | grep -v "\.test\.ts"
```

Look for any `while`, `for`, or `setInterval` that does Redis ops. Flag to user before modifying; may be deliberate.

### B. Add Redis operation logging in dev

In `execution.worker.ts`, wrap the Redis client creation with a dev-only counter that logs total commands issued every 60s when `NODE_ENV !== 'production'`. Helps catch future leaks early.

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

This is diagnostic-only — must not run in production (every call adds overhead).

### C. Write a regression test

`tests/workers/execution.worker.redis-budget.test.ts`:
- Spin up an ioredis-mock or use a real local Redis
- Boot the worker pointed at it
- Wait 60 seconds idle (no jobs)
- Assert total commands issued < 100
- If this test fails, someone reintroduced a polling loop

## Deployment Sequence (after merge)

1. Merge to `main` via the worktree agent (do not merge directly — let Claude Code's wave handler do it)
2. Verify Vercel auto-deploys (main branch trigger — API routes redeploy but they don't touch Redis much)
3. Render will NOT auto-deploy because the service is suspended. Good.
4. At 02:00 SAST Tue Apr 21 (UTC midnight) — Upstash quota resets
5. User manually unsuspends Render worker from dashboard
6. Monitor Upstash dashboard for 30 minutes:
   - Expected idle rate: < 1 command/sec (60/min, 3600/hour)
   - Expected daily projection: < 100K commands on idle worker
   - If rate exceeds 2 cmd/sec idle, re-suspend worker and diagnose

## Acceptance Criteria

- [ ] All 4 layers implemented
- [ ] `grep -n "stalledInterval\|drainDelay" src/workers/execution.worker.ts` shows both tuned
- [ ] `grep -n "enableOfflineQueue\|retryStrategy" src/workers/execution.worker.ts` shows connection hardening
- [ ] Cancel mechanism switched from polling to pub/sub (or documented why pub/sub wasn't possible)
- [ ] No `new QueueEvents(` instantiation in production code paths (or consolidated to one)
- [ ] Regression test `execution.worker.redis-budget.test.ts` passes locally against a real Redis (can use Docker: `docker run -d -p 6379:6379 redis:7-alpine`)
- [ ] All existing tests still pass
- [ ] Worker starts cleanly on local Redis and logs < 100 commands after 60s idle

## Rollback Plan

If post-unsuspend on Tuesday, Upstash usage still spikes above 5K cmd/hour idle:

1. Re-suspend Render worker immediately
2. Check Upstash Top Commands to see which command is dominating
3. Look at the Redis operation logging output (Layer B) to pin the source file
4. Iterate — the four layers above should cover known leak sources, but if a fifth surfaces, triage

## Out of Scope

- Migrating off Upstash to a self-hosted Redis — big project, defer to v2
- Moving to a different queue (SQS, Cloud Tasks) — not justified until we have real user volume
- Optimizing Drizzle query patterns — unrelated to Redis burn
- Any v1.5 Phase 25 knowledge-base work — that continues on its own worktree in parallel

## Context links

- Upstash Top Commands week view showed HGET/EVALSHA/BZPOPMIN/DEL/HMGET/RPOPLPUSH/ZPOPMIN each at ~16-22K/hour sustained
- Throughput sustained ~2 cmd/sec 24/7 on zero-user app = pure idle polling
- Render worker logs showed `ERR max requests limit exceeded. Limit: 500000` crash-loop starting ~Apr 19 06:13
- BullMQ defaults tuned for high-throughput prod; our usage is sporadic and small — defaults are wrong fit

## Start here

1. Read `src/workers/execution.worker.ts` end-to-end
2. Grep for `QueueEvents`, `cancelCheckClient`, and any `setInterval` in `src/workers/` and `src/lib/execution/`
3. Present findings to user before making changes — confirm cancel-check architecture before swapping polling→pubsub
4. Once user confirms direction, implement all 4 layers + tasks A/B/C
5. Run test suite locally
6. Commit on current worktree with message: `fix(worker): reduce Redis command burn by 99% — tune BullMQ polling, pub/sub cancel, reconnect backoff`
7. Merge to main when user approves (do not auto-merge)
