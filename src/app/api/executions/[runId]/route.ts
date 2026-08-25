/**
 * GET /api/executions/[runId] — Fetch run status and logs
 *
 * Returns the current execution record including status, per-node logs,
 * token usage, and error message. Used by the monitor panel on initial
 * load and after reconnect.
 *
 * Auth-gated. IDOR-protected: execution is loaded scoped to session.user.id.
 *
 * MNTR-03: Returns per-node logs (nodeLogs JSONB column).
 */

import { NextResponse } from "next/server"
import { eq, and } from "drizzle-orm"
import { resolveAuthenticatedUserId } from "@/lib/api-key-auth"
import { withUserScope } from "@/lib/db/scoped"
import { executionHistory } from "@/lib/db/schema"

export async function GET(
  request: Request,
  { params }: { params: Promise<{ runId: string }> }
) {
  const auth = await resolveAuthenticatedUserId(request)
  if ('response' in auth) return auth.response
  const userId = auth.userId
  const { runId } = await params

  // Step 2: Load execution scoped to userId — IDOR protection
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

  // Step 3: Return execution record with all monitor-relevant fields
  return NextResponse.json({
    id: run.id,
    workflowId: run.workflowId,
    status: run.status,
    source: run.source,
    tokenCeiling: run.tokenCeiling,
    tokenUsed: run.tokenUsed,
    nodeLogs: run.nodeLogs,
    errorMessage: run.errorMessage,
    startedAt: run.startedAt,
    completedAt: run.completedAt,
    summary: run.summary ?? null,
    summaryGeneratedAt: run.summaryGeneratedAt ? run.summaryGeneratedAt.toISOString() : null,
    createdAt: run.createdAt,
  })
}
