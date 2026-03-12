/**
 * POST /api/executions — Enqueue a workflow execution job
 *
 * Creates an executionHistory record with status='pending',
 * enqueues a BullMQ job with the full canvas data, and returns the runId.
 *
 * Auth-gated. IDOR-protected: workflow is loaded scoped to session.user.id.
 *
 * EXEC-02: All executions are queue-backed via BullMQ.
 * TRIG-01: Manual run trigger — the Run button calls this endpoint.
 */

import { NextResponse } from "next/server"
import { z } from "zod"
import { eq, and } from "drizzle-orm"
import { getSessionUserId } from "@/lib/auth"
import { db } from "@/lib/db"
import { workflows, executionHistory } from "@/lib/db/schema"
import { getExecutionQueue } from "@/lib/execution/queue"
import { getJurisdiction } from "@/actions/credentials"

export const runtime = "nodejs" // BullMQ requires Node.js TCP for Redis

// ---------------------------------------------------------------------------
// Request validation
// ---------------------------------------------------------------------------

const enqueueSchema = z.object({
  workflowId: z.string().uuid("workflowId must be a valid UUID"),
  source: z.enum(["manual", "chat", "cron", "webhook"]).default("manual"),
})

// ---------------------------------------------------------------------------
// POST handler
// ---------------------------------------------------------------------------

export async function POST(request: Request) {
  const userId = await getSessionUserId()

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

  const { workflowId, source } = parsed.data

  // Step 3: Load workflow scoped to userId — IDOR protection
  const workflow = await db.query.workflows.findFirst({
    where: and(eq(workflows.id, workflowId), eq(workflows.userId, userId)),
  })

  if (!workflow) {
    return NextResponse.json({ error: "Workflow not found" }, { status: 404 })
  }

  // Step 4: Parse canvas data (nodes + edges)
  const canvas = workflow.canvas as
    | { nodes: unknown[]; edges: unknown[] }
    | null

  const nodes = canvas?.nodes ?? []
  const edges = canvas?.edges ?? []

  // Step 5: Create executionHistory record with status='pending'
  const [record] = await db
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

  const runId = record.id

  // Load user's jurisdiction for silent compliance prefix injection
  const jurisdiction = await getJurisdiction().catch(() => null)

  // Step 6: Enqueue BullMQ job — worker will pick this up and process it
  await getExecutionQueue().add("workflow-execution", {
    runId,
    workflowId,
    userId,
    source,
    tokenCeiling: workflow.tokenCeiling ?? 100000,
    timeoutMinutes: workflow.timeoutMinutes ?? 5,
    nodes,
    edges,
    jurisdiction,
  })

  // Step 7: Return runId so the client can open the SSE stream
  return NextResponse.json({ runId }, { status: 201 })
}
