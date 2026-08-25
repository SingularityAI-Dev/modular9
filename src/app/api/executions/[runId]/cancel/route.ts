/**
 * POST /api/executions/[runId]/cancel — Cancel a running workflow execution
 *
 * Auth-gated. IDOR-protected: run ownership verified before any side effect.
 *
 * Cross-process cancellation pattern (Phase 25.1 pub/sub + this route's UI signal):
 * - PUBLISH cancel:{runId}      → worker abort (primary, <10ms)
 * - SET cancel:{runId} TTL=5m   → fallback for any one-shot consumer
 * - DB update status=cancelled  → authoritative state for late-connecting clients
 * - PUBLISH run:{runId} run:cancelled + RPUSH events list
 *                               → SSE clients flip to "cancelled" instantly,
 *                                 independent of whether the worker is responsive
 *
 * Worker still publishes its own run:cancelled when the abort propagates,
 * kept for defensive redundancy and as a worker-side liveness signal.
 *
 * EXEC-04: Manual stop triggers graceful execution halt.
 */

import { NextResponse } from "next/server"
import { Redis } from "ioredis"

export const runtime = "nodejs" // ioredis requires Node.js TCP
import { eq, and } from "drizzle-orm"
import { resolveSessionUserId } from "@/lib/api-key-auth"
import { withUserScope } from "@/lib/db/scoped"
import { executionHistory } from "@/lib/db/schema"

// TTL for cancel key — long enough for worker to detect, short enough to
// auto-clean in case the worker already finished or never started
const CANCEL_KEY_TTL_SECONDS = 5 * 60 // 5 minutes

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ runId: string }> }
) {
  const auth = await resolveSessionUserId()
  if ('response' in auth) return auth.response
  const { userId } = auth
  const { runId } = await params

  // Step 2: Verify run ownership — IDOR protection
  const run = await withUserScope(userId, (tx) =>
    tx.query.executionHistory.findFirst({
      where: and(
        eq(executionHistory.id, runId),
        eq(executionHistory.userId, userId)
      ),
    })
  )

  if (!run) {
    return NextResponse.json({ error: "Execution not found" }, { status: 404 })
  }

  // Step 3: Only cancel runs that are in a cancellable state
  if (run.status === "complete" || run.status === "error" || run.status === "cancelled") {
    return NextResponse.json(
      { error: `Cannot cancel execution with status '${run.status}'` },
      { status: 409 }
    )
  }

  const redis = new Redis(process.env.REDIS_URL ?? "redis://localhost:6379")
  try {
    // Step 4: Signal worker to abort (pub/sub primary, TTL key fallback).
    await redis.set(`cancel:${runId}`, "1", "EX", CANCEL_KEY_TTL_SECONDS)
    await redis.publish(`cancel:${runId}`, "1")

    // Step 5: Authoritatively mark run as cancelled in DB.
    await withUserScope(userId, (tx) =>
      tx
        .update(executionHistory)
        .set({
          status: "cancelled",
          completedAt: new Date(),
        })
        .where(
          and(
            eq(executionHistory.id, runId),
            eq(executionHistory.userId, userId)
          )
        )
    )

    // Step 6: Signal SSE clients directly so the UI flips immediately,
    // even if the worker is hung mid-LLM-call. RPUSH so late-connecting
    // clients see the event on replay via /events.
    const cancelEvent = JSON.stringify({ event: "run:cancelled", runId })
    await redis.publish(`run:${runId}`, cancelEvent)
    await redis.rpush(`run:${runId}:events`, cancelEvent)
  } finally {
    await redis.disconnect()
  }

  return NextResponse.json({ cancelled: true })
}
