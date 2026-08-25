/**
 * POST /api/executions — Start a workflow execution
 *
 * Creates an executionHistory record with status='pending' and either:
 * - Vercel/serverless: runs the workflow inline via executeInline() using after()
 * - Docker/self-host: enqueues a BullMQ job for the standalone worker process
 *
 * In both cases, returns the runId immediately so the client can open the SSE stream.
 *
 * Auth-gated. IDOR-protected: workflow is loaded scoped to session.user.id.
 *
 * EXEC-02: Executions are queue-backed (Docker) or inline (Vercel).
 * TRIG-01: Manual run trigger — the Run button calls this endpoint.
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
import { enqueueExecutionRun } from "@/lib/execution/enqueue-run"

export const runtime = "nodejs" // Required for Redis TCP connections
export const maxDuration = 300 // 5 minutes max for inline execution on Vercel

// ---------------------------------------------------------------------------
// Request validation
// ---------------------------------------------------------------------------

const enqueueSchema = z.object({
  workflowId: z.string().uuid("workflowId must be a valid UUID"),
  source: z.enum(["manual", "chat", "cron", "webhook"]).default("manual"),
  /** Optional trigger payload — document text, chat message, or combined content */
  payload: z.string().optional(),
})

// ---------------------------------------------------------------------------
// POST handler
// ---------------------------------------------------------------------------

export async function POST(request: Request) {
  // Step 1: Resolve userId from API key header OR session cookie.
  // resolveAuthenticatedUserId handles UnauthenticatedError + sentinel guard.
  const auth = await resolveAuthenticatedUserId(request)
  if ('response' in auth) return auth.response
  const { userId } = auth

  // Rate limit: executions are the token-spend surface (fail-open on Redis errors)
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

  // Step 2: Parse and validate request body
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 })
  }

  const parsed = enqueueSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation error", issues: parsed.error.issues },
      { status: 400 }
    )
  }

  const { workflowId, source, payload } = parsed.data

  // Step 3: Load workflow scoped to userId — IDOR protection
  // Step 5: Create executionHistory record with status='pending'
  const { workflow, runId } = await withUserScope(userId, async (tx) => {
    const workflow = await tx.query.workflows.findFirst({
      where: and(eq(workflows.id, workflowId), eq(workflows.userId, userId)),
    })
    if (!workflow) return { workflow: null, runId: null }

    const [record] = await tx
      .insert(executionHistory)
      .values({
        workflowId,
        userId,
        status: "pending",
        source,
        tokenCeiling: workflow.tokenCeiling ?? 100000,
        tokenUsed: 0,
      })
      .returning({ id: executionHistory.id })

    return { workflow, runId: record.id }
  })

  if (!workflow || !runId) {
    return NextResponse.json({ error: "Workflow not found" }, { status: 404 })
  }

  // Step 4: Parse canvas data (nodes + edges)
  const canvas = workflow.canvas as
    | { nodes: unknown[]; edges: unknown[] }
    | null

  const rawNodes = canvas?.nodes ?? []
  const edges = canvas?.edges ?? []

  const nodes = rawNodes

  // Load user's jurisdiction for silent compliance prefix injection
  const jurisdiction = await getJurisdiction().catch(() => null)

  const jobData = {
    runId,
    workflowId,
    userId,
    source,
    tokenCeiling: workflow.tokenCeiling ?? 100000,
    timeoutMinutes: workflow.timeoutMinutes ?? 15,
    nodes,
    edges,
    jurisdiction,
    ...(payload ? { payload } : {}),
  }

  // Step 6: Execute — inline on Vercel, BullMQ queue on Docker
  await enqueueExecutionRun(jobData)

  // Step 7: Return runId so the client can open the SSE stream
  return NextResponse.json({ runId }, { status: 201 })
}
