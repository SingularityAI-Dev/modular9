/**
 * POST /api/triggers/webhook/[webhookId] — Public webhook trigger endpoint
 *
 * This is a PUBLIC endpoint — no auth session required.
 * Security is enforced exclusively via HMAC-SHA256 signature verification.
 *
 * Callers must include the `x-modular9-signature` header with:
 *   HMAC-SHA256(requestBody, webhookSecret).hexdigest()
 *
 * Invalid or missing signatures are rejected with 403.
 *
 * On success:
 *   1. Creates an executionHistory record with source='webhook'
 *   2. Vercel: runs inline via after(). Docker: enqueues BullMQ job.
 *   3. Returns { runId } for the caller to optionally track execution
 *
 * runtime='nodejs' required — uses the node:crypto module for HMAC verification.
 *
 * TRIG-04: Webhook trigger with HMAC-SHA256 verification
 */

import { NextResponse, after } from "next/server"
import { eq, and } from "drizzle-orm"
import { db } from "@/lib/db"
import { workflowTriggers, workflows, executionHistory } from "@/lib/db/schema"
import { verifyWebhookRequest, LEGACY_SIGNATURE_CUTOFF_ISO } from "@/lib/triggers/webhook"
import { checkExecutionStartLimit } from "@/lib/execution/rate-limit"
import { checkPlanQuota } from "@/lib/billing/usage"
import { UnauthenticatedError, assertNonSentinelUserId } from "@/lib/auth"

export const runtime = "nodejs" // crypto module needed for HMAC verification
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

export async function POST(
  request: Request,
  { params }: { params: Promise<{ webhookId: string }> }
) {
  const { webhookId } = await params

  // Extract signature + timestamp before reading body (must read body as text for HMAC)
  const signature = request.headers.get("x-modular9-signature") ?? ""
  const timestamp = request.headers.get("x-modular9-timestamp")

  // Step 1: Look up the webhook trigger by ID
  const trigger = await db.query.workflowTriggers.findFirst({
    where: and(
      eq(workflowTriggers.id, webhookId),
      eq(workflowTriggers.type, "webhook"),
      eq(workflowTriggers.enabled, true)
    ),
  })

  if (!trigger) {
    return new Response("Not found", { status: 404 })
  }

  // Step 2: Read raw body as text — must happen before JSON.parse to preserve bytes for HMAC
  const body = await request.text()
  const config = trigger.config as { webhookSecret: string }

  if (!config.webhookSecret) {
    // Misconfigured trigger — no secret stored
    return new Response("Forbidden", { status: 403 })
  }

  // Step 3: Verify signature — 403 on invalid, missing, or stale-timestamp.
  // Timestamped scheme (x-modular9-timestamp) is replay-protected; legacy
  // body-only signatures still verify but are deprecated.
  const verification = verifyWebhookRequest(body, signature, timestamp, config.webhookSecret)
  if (!verification.ok) {
    if (verification.reason === "legacy-retired") {
      console.warn(
        `[webhook] trigger ${webhookId} rejected: body-only signatures were retired on ${LEGACY_SIGNATURE_CUTOFF_ISO}; sender must send x-modular9-timestamp`
      )
    }
    return new Response("Forbidden", { status: 403 })
  }
  if (verification.legacy) {
    console.warn(
      `[webhook] trigger ${webhookId} verified via legacy body-only signature; this is retired on ${LEGACY_SIGNATURE_CUTOFF_ISO} — sender must adopt x-modular9-timestamp (replay protection) before then`
    )
  }

  // Step 4: Load workflow to get tokenCeiling, timeoutMinutes, and canvas
  const workflow = await db.query.workflows.findFirst({
    where: eq(workflows.id, trigger.workflowId),
  })

  if (!workflow || !workflow.canvas) {
    return new Response("Workflow not found", { status: 404 })
  }

  const canvas = workflow.canvas as { nodes: unknown[]; edges: unknown[] }

  // Step 5: Parse request body (best-effort — some webhooks send non-JSON)
  let parsedPayload: unknown
  if (body) {
    try {
      parsedPayload = JSON.parse(body)
    } catch {
      // Non-JSON body — pass raw string as payload
      parsedPayload = { rawBody: body }
    }
  }

  // OPS-03: reject runs owned by the guest sentinel in production —
  // the trigger was created under an unauthenticated session and must
  // not be allowed to emit new executionHistory rows (D-08 / D-10).
  // In dev/test this assertion is a no-op, preserving local demo flows.
  try {
    assertNonSentinelUserId(trigger.userId)
  } catch (err) {
    if (err instanceof UnauthenticatedError) {
      return new Response("Forbidden", { status: 403 })
    }
    throw err
  }

  // Rate limit by the trigger owner: a valid signature still may not enqueue
  // unbounded runs (fail-open on Redis errors)
  const rate = await checkExecutionStartLimit(trigger.userId)
  if (!rate.ok) {
    return NextResponse.json(rate.body, { status: rate.status, headers: rate.headers })
  }

  // Plan quota is a separate gate from the rolling-hour rate limit: one bounds
  // burst, the other bounds monthly spend. Both fail OPEN.
  const quota = await checkPlanQuota(trigger.userId)
  if (!quota.ok) {
    return NextResponse.json(quota.body, { status: quota.status, headers: quota.headers })
  }

  // Step 6: Create executionHistory record with status='pending'
  const [run] = await db
    .insert(executionHistory)
    .values({
      workflowId: trigger.workflowId,
      userId: trigger.userId,
      status: "pending",
      source: "webhook",
      tokenCeiling: workflow.tokenCeiling ?? 100000,
      tokenUsed: 0,
    })
    .returning({ id: executionHistory.id })

  const jobData = {
    runId: run.id,
    workflowId: trigger.workflowId,
    userId: trigger.userId,
    source: "webhook" as const,
    tokenCeiling: workflow.tokenCeiling ?? 100000,
    timeoutMinutes: workflow.timeoutMinutes ?? 15,
    nodes: canvas.nodes,
    edges: canvas.edges,
    payload: parsedPayload,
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

  return NextResponse.json({ runId: run.id }, { status: 200 })
}
