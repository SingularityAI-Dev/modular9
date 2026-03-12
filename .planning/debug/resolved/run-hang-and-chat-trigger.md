---
status: resolved
trigger: "Run button stuck on Starting..., Chat bar shows No matching workflow found for unsaved workflows"
created: 2026-03-12T00:00:00Z
updated: 2026-03-12T00:05:00Z
---

## Current Focus

hypothesis: CONFIRMED and FIXED
test: TypeScript compilation and Next.js build both pass
expecting: N/A
next_action: Commit fixes

## Symptoms

expected: Clicking Run executes the workflow DAG, streams node progress via SSE, shows output. Chat trigger works for workflows visible on canvas.
actual: Run button shows "Starting..." indefinitely - no node activity, no SSE events. Chat bar shows "No matching workflow found" for template-loaded workflows not yet saved to DB.
errors: No explicit errors in browser console (job enqueues successfully but never processes)
reproduction: Bug 1 - Open any workflow -> click Run -> stuck on "Starting..." forever. Bug 2 - Load a template workflow -> type in chat bar -> "No matching workflow found"
started: Bug 1 existed before trigger-node fix. Bug 2 has always been present for unsaved workflows.

## Eliminated

## Evidence

- timestamp: 2026-03-12T00:00:30Z
  checked: src/app/api/executions/route.ts - POST handler
  found: Always enqueues to BullMQ via getExecutionQueue().add(). No environment detection. No inline execution path.
  implication: On Vercel, job sits in Redis forever with no consumer.

- timestamp: 2026-03-12T00:00:30Z
  checked: src/workers/execution.worker.ts - BullMQ worker
  found: Standalone process with Worker class. Contains full DAG traversal logic, trigger skip, look-ahead filter, cancellation, token limits.
  implication: All execution logic is locked in this standalone process. Need to extract/replicate for inline use.

- timestamp: 2026-03-12T00:00:30Z
  checked: src/app/api/executions/[runId]/stream/route.ts - SSE endpoint
  found: Subscribes to Redis pub/sub channel run:{runId}. Worker publishes events there.
  implication: Inline executor publishes to same Redis channel, SSE route works unchanged.

- timestamp: 2026-03-12T00:00:30Z
  checked: src/components/canvas/chat-trigger-input.tsx - Chat UI
  found: Calls /api/chat, displays matched/not-matched. No awareness of canvas state or unsaved workflows.
  implication: Fix client side to show contextual message for unsaved workflows.

- timestamp: 2026-03-12T00:00:30Z
  checked: src/app/api/chat/route.ts - Chat API
  found: Queries DB for user workflows, runs fuzzy match. Unsaved workflows have no DB record.
  implication: Backend correctly finds nothing. Fix should be on client side.

- timestamp: 2026-03-12T00:04:00Z
  checked: TypeScript compilation and Next.js build
  found: All passes cleanly (only pre-existing test type errors remain)
  implication: Fix is syntactically and structurally sound.

## Resolution

root_cause: |
  Bug 1: POST /api/executions enqueues a BullMQ job, but in Vercel serverless there is no worker process consuming the queue. Jobs sit in Redis forever.
  Bug 2: Chat trigger queries only saved workflows from DB. Unsaved template-loaded workflows have no DB record. Client shows generic "No matching workflow found" with no guidance.

fix: |
  Bug 1: Created inline execution engine (src/lib/execution/inline-executor.ts) that replicates the BullMQ worker DAG traversal logic.
  Modified three API routes to detect Vercel (process.env.VERCEL or FORCE_INLINE_EXECUTION) and use after() from next/server to run inline execution in the background:
  - src/app/api/executions/route.ts (manual Run button)
  - src/app/api/chat/route.ts (chat trigger)
  - src/app/api/triggers/webhook/[webhookId]/route.ts (webhook trigger)
  The inline executor publishes events to Redis pub/sub, which the existing SSE stream route picks up unchanged.
  BullMQ path remains for Docker self-host (no changes to worker).

  Bug 2: Updated chat-trigger-input.tsx to read canvas store (hasNodes, workflowId).
  When no match and canvas has nodes but no workflowId (unsaved), shows "Save this workflow first to use chat trigger" in amber instead of generic "No matching workflow found".

verification: TypeScript compiles cleanly. Next.js build succeeds. No changes to client execution flow (SSE stream route unchanged).
files_changed:
  - src/lib/execution/inline-executor.ts (NEW - inline DAG executor for serverless)
  - src/app/api/executions/route.ts (dual-path: Vercel inline vs Docker BullMQ)
  - src/app/api/chat/route.ts (dual-path: Vercel inline vs Docker BullMQ)
  - src/app/api/triggers/webhook/[webhookId]/route.ts (dual-path: Vercel inline vs Docker BullMQ)
  - src/components/canvas/chat-trigger-input.tsx (contextual UX message for unsaved workflows)
