/**
 * POST /api/triggers/webhook/[webhookId] — Public webhook trigger endpoint
 *
 * This is a PUBLIC endpoint — no auth session required.
 * Security is enforced exclusively via HMAC-SHA256 signature verification.
 *
 * Callers must include the `x-vulpin-signature` header with:
 *   HMAC-SHA256(requestBody, webhookSecret).hexdigest()
 *
 * Invalid or missing signatures are rejected with 401.
 *
 * On success:
 *   1. Creates an executionHistory record with source='webhook'
 *   2. Enqueues a BullMQ job for the worker to process
 *   3. Returns { runId } for the caller to optionally track execution
 *
 * runtime='nodejs' required — uses the node:crypto module for HMAC verification.
 *
 * TRIG-04: Webhook trigger with HMAC-SHA256 verification
 */

import { NextResponse } from "next/server"
import { eq, and } from "drizzle-orm"
import { db } from "@/lib/db"
import { workflowTriggers, workflows, executionHistory } from "@/lib/db/schema"
import { getExecutionQueue } from "@/lib/execution/queue"
import { verifyHmacSignature } from "@/lib/triggers/webhook"

export const runtime = "nodejs" // crypto module needed for HMAC verification

// ---------------------------------------------------------------------------
// POST handler
// ---------------------------------------------------------------------------

export async function POST(
  request: Request,
  { params }: { params: Promise<{ webhookId: string }> }
) {
  const { webhookId } = await params

  // Extract signature before reading body (must read body as text for HMAC)
  const signature = request.headers.get("x-vulpin-signature") ?? ""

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
    return new Response("Unauthorized", { status: 401 })
  }

  // Step 3: Verify HMAC signature — rejects with 401 if invalid or missing
  if (!verifyHmacSignature(body, signature, config.webhookSecret)) {
    return new Response("Unauthorized", { status: 401 })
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

  // Step 7: Enqueue BullMQ job for the worker to process
  await getExecutionQueue().add("workflow-execution", {
    runId: run.id,
    workflowId: trigger.workflowId,
    userId: trigger.userId,
    source: "webhook",
    tokenCeiling: workflow.tokenCeiling ?? 100000,
    timeoutMinutes: workflow.timeoutMinutes ?? 5,
    nodes: canvas.nodes,
    edges: canvas.edges,
    payload: parsedPayload,
  })

  return NextResponse.json({ runId: run.id }, { status: 200 })
}
