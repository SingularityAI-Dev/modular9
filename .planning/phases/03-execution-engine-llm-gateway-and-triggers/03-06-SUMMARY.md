---
phase: 03-execution-engine-llm-gateway-and-triggers
plan: "06"
subsystem: api
tags: [bullmq, fuse.js, hmac, webhooks, cron, chat-trigger, triggers]

# Dependency graph
requires:
  - phase: 03-03
    provides: BullMQ queue and executionQueue shared instance for job enqueueing
  - phase: 03-04
    provides: executionHistory table, executionQueue.add pattern, auth gate pattern

provides:
  - BullMQ cron scheduler with idempotent upsert/remove via stable trigger ID
  - HMAC-SHA256 webhook verification with timingSafeEqual (public endpoint)
  - Fuse.js chat fuzzy matcher with weighted name/description search
  - Trigger CRUD server actions (createTrigger, updateTrigger, deleteTrigger, toggleTrigger, getTriggers)
  - Public webhook endpoint at /api/triggers/webhook/[webhookId]
  - Auth-gated chat trigger endpoint at /api/chat
  - Trigger CRUD API at /api/triggers

affects: [03-07, 04-ui-triggers-popover]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Cron triggers use BullMQ upsertJobScheduler with triggerId as stable scheduler key (idempotent)"
    - "Webhook endpoints are PUBLIC (no session) — security via HMAC-SHA256 x-modular9-signature header"
    - "Webhook trigger auto-generates 32-byte hex secret on create, stored in config.webhookSecret"
    - "Chat trigger uses Fuse.js: name weight 2, description weight 1, 0.4 threshold"
    - "timingSafeEqual for HMAC comparison — prevents timing attacks, requires equal-length buffers"
    - "Server actions merge configs on update (spread existing + new) to preserve webhookSecret"

key-files:
  created:
    - src/lib/triggers/cron.ts
    - src/lib/triggers/webhook.ts
    - src/lib/triggers/chat-matcher.ts
    - src/app/api/triggers/route.ts
    - src/app/api/triggers/webhook/[webhookId]/route.ts
    - src/app/api/chat/route.ts
    - src/actions/triggers.ts
  modified: []

key-decisions:
  - "triggerId stored as BullMQ job scheduler key — makes upsertCronTrigger fully idempotent, updating schedule instead of duplicating"
  - "Webhook endpoint is PUBLIC (no auth session) — security is exclusively HMAC-SHA256; follows standard webhook provider pattern (Stripe, GitHub)"
  - "timingSafeEqual requires equal-length buffers — explicit length check returns false before comparison for mismatched signatures"
  - "Server action createTrigger verifies workflow ownership before inserting trigger — IDOR protection at DB layer"
  - "Config merge on updateTrigger (spread existing + new) — preserves webhookSecret which must not be overwritten by client config updates"
  - "chat-matcher returns null when no result OR score > 0.4 — double-guards since Fuse.js threshold filter can behave inconsistently"
  - "Webhook body parsed as raw text first for HMAC verification, then JSON.parse on best-effort basis — some webhooks send non-JSON"
  - "runtime='nodejs' on webhook route — required for node:crypto module (HMAC verification fails on Edge Runtime)"

patterns-established:
  - "Trigger server actions: always verify ownership with findFirst(where: id AND userId) before any mutation"
  - "Cron lifecycle: createTrigger calls upsertCronTrigger, deleteTrigger calls removeCronTrigger, toggleTrigger conditionally upserts or removes"
  - "Webhook URL: generateWebhookUrl(triggerId) uses NEXTAUTH_URL ?? NEXT_PUBLIC_APP_URL ?? localhost:3000"

requirements-completed:
  - TRIG-02
  - TRIG-03
  - TRIG-04

# Metrics
duration: 10min
completed: 2026-02-27
---

# Phase 03 Plan 06: Trigger Backends (Cron, Webhook, Chat) Summary

**BullMQ cron schedulers, HMAC-SHA256 webhook verification with timingSafeEqual, and Fuse.js chat-to-workflow fuzzy matching — turning Modular9 into an automation platform**

## Performance

- **Duration:** 10 min
- **Started:** 2026-02-27T21:29:52Z
- **Completed:** 2026-02-27T21:39:52Z
- **Tasks:** 2
- **Files modified:** 7 created

## Accomplishments

- Three trigger backends: BullMQ cron scheduler with idempotent upsert, HMAC-SHA256 webhook verification, and Fuse.js fuzzy chat matching
- Full trigger CRUD server actions supporting create/update/delete/toggle for all three types with workflow ownership verification
- Public webhook endpoint at `/api/triggers/webhook/[webhookId]` with timingSafeEqual HMAC comparison and 401 rejection for invalid signatures
- Auth-gated chat endpoint at `/api/chat` that fuzzy-matches natural language to workflow names/descriptions and triggers BullMQ job execution
- Trigger CRUD REST API at `/api/triggers` (GET/POST/DELETE) delegating to server actions

## Task Commits

Each task was committed atomically:

1. **Task 1: Create trigger utility modules (cron, webhook, chat-matcher)** - `23fdcb0` (feat)
2. **Task 2: Create trigger API routes, webhook endpoint, and chat endpoint** - `51ef251` (feat)

## Files Created/Modified

- `src/lib/triggers/cron.ts` - BullMQ upsertCronTrigger/removeCronTrigger + CRON_PRESETS export
- `src/lib/triggers/webhook.ts` - generateWebhookSecret, generateWebhookUrl, verifyHmacSignature with timingSafeEqual
- `src/lib/triggers/chat-matcher.ts` - Fuse.js matchWorkflow with name (weight 2) / description (weight 1), 0.4 threshold
- `src/actions/triggers.ts` - getTriggers, createTrigger, updateTrigger, deleteTrigger, toggleTrigger (all auth-gated)
- `src/app/api/triggers/route.ts` - GET/POST/DELETE trigger CRUD API
- `src/app/api/triggers/webhook/[webhookId]/route.ts` - Public webhook endpoint with HMAC verification + BullMQ enqueueing
- `src/app/api/chat/route.ts` - Auth-gated chat endpoint with Fuse.js matching + BullMQ enqueueing

## Decisions Made

- `triggerId` used as BullMQ job scheduler key — makes `upsertCronTrigger` fully idempotent; calling with the same ID updates the schedule without creating duplicates
- Webhook endpoint is PUBLIC (no auth session) — security is exclusively HMAC-SHA256 via `x-modular9-signature` header, matching industry standard (Stripe, GitHub webhooks)
- `timingSafeEqual` requires equal-length buffers — explicit length check returns `false` before comparison to prevent early-exit timing leaks on length mismatch
- Config merge on `updateTrigger` (spread existing + new) — preserves `webhookSecret` which must never be overwritten by client config updates
- `chat-matcher` double-guards threshold: Fuse.js threshold option + explicit score > 0.4 check — Fuse.js threshold can behave inconsistently near boundary
- `runtime = 'nodejs'` on webhook route — `node:crypto` HMAC fails on Edge Runtime
- Webhook body read as raw text before JSON.parse for HMAC verification — ensures byte-exact computation matching caller's HMAC

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Fixed triggerId field not in ExecutionJobData type**
- **Found during:** Task 1 (cron.ts upsertJobScheduler job data)
- **Issue:** Plan template included `triggerId` as a top-level field in job data, but `ExecutionJobData` interface doesn't include it
- **Fix:** Moved `triggerId` into `payload: { triggerId }` which is the correct extension point for optional trigger metadata
- **Files modified:** `src/lib/triggers/cron.ts`
- **Verification:** `npx tsc --noEmit` passes cleanly
- **Committed in:** `23fdcb0` (Task 1 commit)

---

**Total deviations:** 1 auto-fixed (Rule 1 - Bug)
**Impact on plan:** Minor type fix required to match existing ExecutionJobData interface. No scope creep.

## Issues Encountered

None - plan executed as written after the single type fix.

## User Setup Required

None - no external service configuration required for this plan.

## Next Phase Readiness

- All three trigger backends complete and ready for Plan 07 (Triggers UI/Popover)
- `CRON_PRESETS` exported from `src/lib/triggers/cron.ts` for Plan 07 UI
- `TriggerRecord` type exported from `src/actions/triggers.ts` for Plan 07 components
- `generateWebhookUrl` exported for displaying webhook URLs in the triggers popover
- Webhook endpoint is live and accepts POST requests at `/api/triggers/webhook/[webhookId]`

---
*Phase: 03-execution-engine-llm-gateway-and-triggers*
*Completed: 2026-02-27*
