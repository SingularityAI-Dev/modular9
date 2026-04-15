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

import { NextResponse, after } from "next/server"
import { z } from "zod"
import { eq, and } from "drizzle-orm"
import { resolveApiKeyUserId } from "@/lib/api-key-auth"
import {
  getSessionUserId,
  UnauthenticatedError,
  assertNonSentinelUserId,
} from "@/lib/auth"
import { db } from "@/lib/db"
import { workflows, executionHistory } from "@/lib/db/schema"
import { getJurisdiction } from "@/actions/credentials"

export const runtime = "nodejs" // Required for Redis TCP connections
export const maxDuration = 300 // 5 minutes max for inline execution on Vercel

// ---------------------------------------------------------------------------
// Environment detection
// ---------------------------------------------------------------------------

/**
 * Returns true only when FORCE_INLINE_EXECUTION is explicitly set.
 *
 * Vercel no longer auto-selects inline execution — the Render-hosted BullMQ
 * worker is the canonical execution path in all environments, and Vercel
 * enqueues to it over Upstash Redis. Local dev without a worker can still
 * set FORCE_INLINE_EXECUTION=true to run synchronously in-process.
 */
function shouldRunInline(): boolean {
  return !!process.env.FORCE_INLINE_EXECUTION
}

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
  // In production, getSessionUserId() throws UnauthenticatedError when no
  // session exists — we surface that as HTTP 401 rather than ever inserting
  // a row with the GUEST_USER_ID sentinel (OPS-03 / D-07 / D-08).
  let userId: string
  try {
    userId =
      (await resolveApiKeyUserId(request)) ?? (await getSessionUserId())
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

  const rawNodes = canvas?.nodes ?? []
  const edges = canvas?.edges ?? []

  const nodes = rawNodes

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
  if (shouldRunInline()) {
    // Inline execution: run the DAG directly using after() so the response
    // returns immediately while execution continues in the background.
    // The inline executor publishes SSE events to Redis pub/sub, which the
    // existing /api/executions/[runId]/stream SSE route picks up.
    after(async () => {
      const { executeInline } = await import("@/lib/execution/inline-executor")
      await executeInline({
        jobData,
        send: () => {
          // No direct SSE send in after() mode — events go via Redis pub/sub
          // which the SSE stream route forwards to the client.
        },
      })
    })
  } else {
    // BullMQ queue: worker will pick this up and process it
    const { getExecutionQueue } = await import("@/lib/execution/queue")
    await getExecutionQueue().add("workflow-execution", jobData)
  }

  // Step 7: Return runId so the client can open the SSE stream
  return NextResponse.json({ runId }, { status: 201 })
}
