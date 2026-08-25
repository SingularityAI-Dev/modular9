/**
 * POST /api/chat — Chat trigger endpoint
 *
 * Auth-gated (user must be logged in). Accepts a natural-language message,
 * fuzzy-matches it against the user's workflow names/descriptions via Fuse.js,
 * and triggers execution of the best match if found.
 *
 * Request body: { message: string }
 *
 * Response (no match): { matched: false, message: string }
 * Response (match):    { matched: true, workflowName: string, runId: string, score: number }
 *
 * Execution path: Vercel = inline via after(), Docker = BullMQ queue.
 *
 * TRIG-02: Chat trigger with fuzzy workflow matching
 */

import { NextResponse, after } from "next/server"
import { eq } from "drizzle-orm"
import {
  getSessionUserId,
  UnauthenticatedError,
  assertNonSentinelUserId,
} from "@/lib/auth"
import { withUserScope } from "@/lib/db/scoped"
import { workflows, executionHistory } from "@/lib/db/schema"
import { matchWorkflow } from "@/lib/triggers/chat-matcher"
import { checkExecutionStartLimit } from "@/lib/execution/rate-limit"
import { checkPlanQuota } from "@/lib/billing/usage"

export const runtime = "nodejs" // Required for Redis TCP connections
export const maxDuration = 300 // 5 minutes max for inline execution on Vercel

// ---------------------------------------------------------------------------
// Environment detection
// ---------------------------------------------------------------------------

function shouldRunInline(): boolean {
  return !!process.env.FORCE_INLINE_EXECUTION
}

// ---------------------------------------------------------------------------
// POST handler
// ---------------------------------------------------------------------------

export async function POST(request: Request) {
  // Step 1: Auth gate — chat requires an authenticated user in production.
  // In dev/test, getSessionUserId() falls back to GUEST_USER_ID; in prod it
  // throws UnauthenticatedError which we surface as HTTP 401 rather than ever
  // inserting a row with the sentinel userId (OPS-03 / D-07 / D-08).
  let userId: string
  try {
    userId = await getSessionUserId()
  } catch (err) {
    if (err instanceof UnauthenticatedError) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
    throw err
  }
  // Defense-in-depth: runtime assertion before any DB write touches the
  // sentinel userId in production (D-10). No-op in dev/test.
  try {
    assertNonSentinelUserId(userId)
  } catch (err) {
    if (err instanceof UnauthenticatedError) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
    throw err
  }

  // Rate limit: chat can trigger workflow executions (fail-open on Redis errors)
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

  const { message } = body as { message?: unknown }
  if (!message || typeof message !== "string" || message.trim().length === 0) {
    return NextResponse.json(
      { error: "message is required and must be a non-empty string" },
      { status: 400 }
    )
  }

  // Step 3: Load all user's workflows for fuzzy matching
  const userWorkflows = await withUserScope(userId, (tx) =>
    tx.query.workflows.findMany({
      where: eq(workflows.userId, userId),
      columns: { id: true, name: true, description: true, canvas: true },
    })
  )

  if (userWorkflows.length === 0) {
    return NextResponse.json({
      matched: false,
      message:
        "You have no workflows yet. Create a workflow first, then try again.",
    })
  }

  // Step 4: Fuzzy-match message against workflow names and descriptions
  const match = matchWorkflow(message, userWorkflows)

  if (!match) {
    return NextResponse.json({
      matched: false,
      message:
        "No matching workflow found. Try being more specific or check your workflow names.",
    })
  }

  // Step 5: Get the matched workflow and verify it has canvas data
  const workflow = userWorkflows.find((w) => w.id === match.workflowId)!
  if (!workflow.canvas) {
    return NextResponse.json(
      { error: "Matched workflow has no canvas data — please save the canvas first" },
      { status: 400 }
    )
  }

  const canvas = workflow.canvas as { nodes: unknown[]; edges: unknown[] }

  // Step 6: Create executionHistory record with source='chat'
  const [run] = await withUserScope(userId, (tx) =>
    tx
      .insert(executionHistory)
      .values({
        workflowId: match.workflowId,
        userId,
        status: "pending",
        source: "chat",
        tokenCeiling: 100000,
        tokenUsed: 0,
      })
      .returning({ id: executionHistory.id })
  )

  const jobData = {
    runId: run.id,
    workflowId: match.workflowId,
    userId,
    source: "chat" as const,
    tokenCeiling: 100000,
    timeoutMinutes: 15,
    nodes: canvas.nodes,
    edges: canvas.edges,
    payload: message,
  }

  // Step 7: Execute — inline on Vercel, BullMQ queue on Docker
  if (shouldRunInline()) {
    after(async () => {
      const { executeInline } = await import("@/lib/execution/inline-executor")
      await executeInline({
        jobData,
        send: () => {
          // Events go via Redis pub/sub — SSE stream route picks them up
        },
      })
    })
  } else {
    const { getExecutionQueue } = await import("@/lib/execution/queue")
    await getExecutionQueue().add("workflow-execution", jobData)
  }

  return NextResponse.json({
    matched: true,
    workflowName: workflow.name,
    runId: run.id,
    score: match.score,
  })
}
