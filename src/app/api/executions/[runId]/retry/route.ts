/**
 * POST /api/executions/[runId]/retry — Retry execution from a failed node
 *
 * Creates a new execution run that re-uses cached outputs from successful
 * upstream nodes in the original run, re-executing only from the failed
 * node onward. This saves tokens by not re-running nodes that already
 * succeeded.
 *
 * Auth-gated. IDOR-protected: original run is loaded scoped to session.user.id.
 *
 * Phase 32: Retry failed steps feature.
 */

import { NextResponse } from "next/server"
import { z } from "zod"
import { eq, and } from "drizzle-orm"
import { resolveAuthenticatedUserId } from "@/lib/api-key-auth"
import { checkExecutionStartLimit } from "@/lib/execution/rate-limit"
import { checkPlanQuota } from "@/lib/billing/usage"
import { withUserScope } from "@/lib/db/scoped"
import { workflows, executionHistory } from "@/lib/db/schema"
import { getJurisdiction } from "@/actions/credentials"
import { collectAncestors } from "@/lib/execution/dag"
import type { NodeLog } from "@/types/execution"
import { enqueueExecutionRun } from "@/lib/execution/enqueue-run"

export const runtime = "nodejs"

// ---------------------------------------------------------------------------
// Request validation
// ---------------------------------------------------------------------------

const retrySchema = z.object({
  nodeId: z.string().min(1, "nodeId is required"),
})

// ---------------------------------------------------------------------------
// POST handler
// ---------------------------------------------------------------------------

/**
 * Steps 3-5: load run + workflow scoped to userId (IDOR protection) and
 * verify the retry node exists in the original run's logs. Returns the
 * error response directly when any lookup fails.
 */
async function loadRetryContext(runId: string, userId: string, nodeId: string) {
  return withUserScope(userId, async (tx) => {
    const originalRun = await tx.query.executionHistory.findFirst({
      where: and(
        eq(executionHistory.id, runId),
        eq(executionHistory.userId, userId)
      ),
    })
    if (!originalRun) {
      return { response: NextResponse.json({ error: "Execution not found" }, { status: 404 }) }
    }

    const nodeLogs = (originalRun.nodeLogs ?? []) as NodeLog[]
    if (!nodeLogs.some((l) => l.nodeId === nodeId)) {
      return { response: NextResponse.json({ error: "Node not found in original run" }, { status: 400 }) }
    }

    const workflow = await tx.query.workflows.findFirst({
      where: and(
        eq(workflows.id, originalRun.workflowId),
        eq(workflows.userId, userId)
      ),
    })
    if (!workflow) {
      return { response: NextResponse.json({ error: "Workflow not found" }, { status: 404 }) }
    }

    return { originalRun, workflow, nodeLogs }
  })
}

/** Only cache outputs from successfully completed ancestor nodes. */
function buildAncestorOutputCache(nodeLogs: NodeLog[], ancestorIds: Set<string>) {
  const cachedOutputs: Record<string, string> = {}
  for (const log of nodeLogs) {
    if (log.status === "complete" && log.output != null && ancestorIds.has(log.nodeId)) {
      cachedOutputs[log.nodeId] = log.output
    }
  }
  return cachedOutputs
}

/** The trigger node log's output is the original payload, when present. */
function extractOriginalPayload(nodeLogs: NodeLog[]): { payload?: string } {
  const triggerLog = nodeLogs.find((l) => l.nodeName.startsWith("Trigger ("))
  return triggerLog?.output ? { payload: triggerLog.output } : {}
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ runId: string }> }
) {
  // Step 1: Auth
  const auth = await resolveAuthenticatedUserId(request)
  if ('response' in auth) return auth.response
  const { userId } = auth
  const { runId } = await params

  // Rate limit: a retry enqueues a full run (fail-open on Redis errors)
  const rate = await checkExecutionStartLimit(userId)
  if (!rate.ok) {
    return NextResponse.json(rate.body, { status: rate.status, headers: rate.headers })
  }

  // Plan quota is a separate gate from the rolling-hour rate limit: one bounds
  // burst, the other bounds monthly spend. Both fail OPEN.
  const quota = await checkPlanQuota(userId)
  if (!quota.ok) {
    return NextResponse.json(quota.body, { status: quota.status, headers: quota.headers })
  }

  // Step 2: Parse body
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 })
  }

  const parsed = retrySchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation error", issues: parsed.error.issues },
      { status: 400 }
    )
  }

  const { nodeId } = parsed.data

  // Steps 3-5: load run + workflow, verify the node (IDOR-scoped)
  const ctx = await loadRetryContext(runId, userId, nodeId)
  if ('response' in ctx) return ctx.response
  const { originalRun, workflow, nodeLogs } = ctx

  const canvas = workflow.canvas as
    | { nodes: unknown[]; edges: unknown[] }
    | null

  const nodes = canvas?.nodes ?? []
  const edges = canvas?.edges ?? []

  // Step 5b: Build cached outputs from the original run's node logs, restricted
  // to ANCESTORS of the retry node. Caching every completed node would make
  // nodes downstream of the retry point replay their stale outputs and discard
  // the fresh retry result. The retry node itself is excluded by construction
  // (it is never its own ancestor), so it always re-executes.
  const ancestorIds = collectAncestors(
    edges as Array<{ source: string; target: string }>,
    nodeId
  )
  const cachedOutputs = buildAncestorOutputCache(nodeLogs, ancestorIds)

  // Step 6: Create new execution record
  const [record] = await withUserScope(userId, (tx) =>
    tx
      .insert(executionHistory)
      .values({
        workflowId: originalRun.workflowId,
        userId,
        status: "pending",
        source: "manual",
        tokenCeiling: workflow.tokenCeiling ?? 100000,
        tokenUsed: 0,
      })
      .returning({ id: executionHistory.id })
  )

  const newRunId = record.id

  // Step 7: Load jurisdiction
  const jurisdiction = await getJurisdiction().catch(() => null)

  const jobData = {
    runId: newRunId,
    workflowId: originalRun.workflowId,
    userId,
    source: "manual" as const,
    tokenCeiling: workflow.tokenCeiling ?? 100000,
    timeoutMinutes: workflow.timeoutMinutes ?? 15,
    nodes,
    edges,
    jurisdiction,
    retryFromNodeId: nodeId,
    cachedOutputs,
    // Carry forward the original payload if it existed
    ...extractOriginalPayload(originalRun.nodeLogs ? nodeLogs : []),
  }

  // Step 8: Enqueue job
  await enqueueExecutionRun(jobData)

  return NextResponse.json({ runId: newRunId }, { status: 201 })
}
