/**
 * POST /api/executions/[runId]/cancel — Cancel a running workflow execution
 *
 * Sets a Redis key `cancel:{runId}` = '1' with a 5-minute TTL.
 * The BullMQ worker polls this key before each node — when found,
 * it aborts the AbortController and breaks out of the execution loop.
 *
 * Auth-gated. IDOR-protected: run ownership verified before setting cancel key.
 *
 * Cross-process cancellation pattern:
 * - Cancel endpoint → Redis SET cancel:{runId} with TTL
 * - Worker → polls cancelCheckClient.get('cancel:{runId}') before each node
 * - Worker aborts AbortController if key found → graceful shutdown
 * - Worker updates DB status to 'cancelled' on completion
 *
 * EXEC-04: Manual stop triggers graceful execution halt.
 */

import { NextResponse } from "next/server"
import { Redis } from "ioredis"

export const runtime = "nodejs" // ioredis requires Node.js TCP
import { eq, and } from "drizzle-orm"
import { resolveSessionUserId } from "@/lib/api-key-auth"
import { db } from "@/lib/db"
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
  const run = await db.query.executionHistory.findFirst({
    where: and(
      eq(executionHistory.id, runId),
      eq(executionHistory.userId, userId)
    ),
  })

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

  // Step 4: Signal cancellation via BOTH pub/sub (primary, <10ms worker propagation)
  // AND a keyed SET with TTL (fallback — preserved per Phase 25.1 CONTEXT.md;
  // kept for future consumers that do a one-shot GET on run start).
  // Worker subscribes to `cancel:${runId}` and aborts on message.
  const redis = new Redis(process.env.REDIS_URL ?? "redis://localhost:6379")
  try {
    await redis.set(`cancel:${runId}`, "1", "EX", CANCEL_KEY_TTL_SECONDS)
    await redis.publish(`cancel:${runId}`, "1")
  } finally {
    await redis.disconnect()
  }

  // Step 5: Optimistically update DB status to 'cancelled'
  // The worker will also update the DB when it detects the cancel key,
  // but updating here ensures the UI reflects cancellation immediately
  await db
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

  return NextResponse.json({ cancelled: true })
}
