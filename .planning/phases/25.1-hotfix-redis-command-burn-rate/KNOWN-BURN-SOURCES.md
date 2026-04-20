# Known Redis Burn Sources — NOT Fixed in Phase 25.1

**Phase:** 25.1 — Hotfix: Redis Command Burn Rate
**Recorded:** 2026-04-20
**Status:** Out of scope for 25.1; tracked for follow-up.

Phase 25.1 intentionally left these two burn sources in place. Each is scoped, justified, and assigned a trigger condition for follow-up.

## 1. Inline executor cancel poll — `src/lib/execution/inline-executor.ts:238`

- **Pattern:** `setInterval(…, 2000)` polling Upstash REST for the cancel key.
- **Why untouched:** Only fires when `FORCE_INLINE_EXECUTION=true`. Production runs on the BullMQ path (`shouldRunInline` is false in prod), so this path contributes zero idle burn today.
- **Follow-up trigger:** If inline execution is re-enabled (e.g. Vercel push to dogfood a serverless-only deployment), this loop must be migrated to the same pub/sub pattern used by the BullMQ worker in Phase 25.1.
- **Suggested next phase:** "Phase 25.6 — Inline path Redis alignment" (only when/if needed).

## 2. SSE stream LRANGE poll — `src/app/api/executions/[runId]/stream/route.ts:179`

- **Pattern:** SSE viewer polls `LRANGE run:${runId}:events` every 500ms while the browser tab is open.
- **Why untouched:** Zero-viewer burn is zero (poll is per-active-viewer). Per-viewer amplifier is ~2 cmd/s. Hotfix target was idle burn, not scaling behavior.
- **Follow-up trigger:** Concurrent active viewers > ~20 OR Upstash daily projection > 60% of quota.
- **Suggested fix:** Replace LRANGE poll with ioredis `SUBSCRIBE run:${runId}` on the server and proxy events as they arrive (matches the worker's publish pattern already in place).

## Verification that these are the ONLY remaining sources

Run the audit grep at the end of Phase 25.1:

```bash
grep -rn "setInterval\|setTimeout" src/workers/ src/lib/execution/
```

Expected surviving matches:
- `src/workers/execution.worker.ts:276` — per-run wall-clock timeout (`setTimeout`, per-job, not idle burn)
- `src/workers/execution.worker.ts:823` — dev-only Redis command counter (`setInterval`, 60_000 ms, NODE_ENV guard, no-ops in prod)
- `src/workers/execution.worker.ts:832` — heartbeat (`setInterval`, 60_000 ms). Justified.
- `src/workers/execution.worker.ts:879` — Render keepalive self-ping (`setInterval`, 10 min). Justified.
- `src/lib/execution/connector-executor.ts:1902` — per-connector timeout (`setTimeout`, not Redis, legitimate)
- `src/lib/execution/connector-executor.ts:2335` — connector poll delay (`setTimeout`, not Redis, legitimate)
- `src/lib/execution/inline-executor.ts:231` — per-run wall-clock timeout (`setTimeout`, per-job, not idle burn)
- `src/lib/execution/inline-executor.ts:236` — cancelPollHandle declaration
- `src/lib/execution/inline-executor.ts:238` — the out-of-scope cancel poll documented above

Any OTHER match MUST be triaged before the worker is unsuspended.
