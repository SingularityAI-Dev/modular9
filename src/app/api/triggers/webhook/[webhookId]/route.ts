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

import { NextResponse } from "next/server"
import { eq, and, sql } from "drizzle-orm"
import { db } from "@/lib/db"
import { withUserScope } from "@/lib/db/scoped"
import { workflows, executionHistory } from "@/lib/db/schema"
import { verifyWebhookRequest, LEGACY_SIGNATURE_CUTOFF_ISO } from "@/lib/triggers/webhook"
import { checkExecutionStartLimit } from "@/lib/execution/rate-limit"
import { checkPlanQuota } from "@/lib/billing/usage"
import { UnauthenticatedError, assertNonSentinelUserId } from "@/lib/auth"
import { enqueueExecutionRun } from "@/lib/execution/enqueue-run"

export const runtime = "nodejs" // crypto module needed for HMAC verification
export const maxDuration = 300 // 5 minutes max for inline execution on Vercel

// ---------------------------------------------------------------------------
// POST handler
// ---------------------------------------------------------------------------

/** Signature verification + the legacy-scheme deprecation warnings. */
function verifySignatureWithWarnings(
  webhookId: string,
  body: string,
  signature: string,
  timestamp: string | null,
  secret: string,
): boolean {
  const verification = verifyWebhookRequest(body, signature, timestamp, secret)
  if (!verification.ok) {
    if (verification.reason === "legacy-retired") {
      console.warn(
        `[webhook] trigger ${webhookId} rejected: body-only signatures were retired on ${LEGACY_SIGNATURE_CUTOFF_ISO}; sender must send x-modular9-timestamp`
      )
    }
    return false
  }
  if (verification.legacy) {
    console.warn(
      `[webhook] trigger ${webhookId} verified via legacy body-only signature; this is retired on ${LEGACY_SIGNATURE_CUTOFF_ISO} — sender must adopt x-modular9-timestamp (replay protection) before then`
    )
  }
  return true
}

/** Best-effort JSON parse — non-JSON bodies pass through as { rawBody }. */
function parseWebhookPayload(body: string): unknown {
  if (!body) return undefined
  try {
    return JSON.parse(body)
  } catch {
    return { rawBody: body }
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ webhookId: string }> }
) {
  const { webhookId } = await params

  // Extract signature + timestamp before reading body (must read body as text for HMAC)
  const signature = request.headers.get("x-modular9-signature") ?? ""
  const timestamp = request.headers.get("x-modular9-timestamp")

  // Step 1: Look up the webhook trigger by ID. This IS how userId gets
  // discovered, so there's no session/RLS scope to run it inside yet — goes
  // through a SECURITY DEFINER function (resolve_webhook_trigger, migration
  // 0014) instead of a direct table read. The caller isn't trusted yet at
  // this point either way; trust comes from the HMAC check in Step 3.
  const triggerResult = await db.execute(sql`SELECT * FROM resolve_webhook_trigger(${webhookId})`)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const triggerRows = ((triggerResult as any).rows ?? triggerResult ?? []) as Array<{
    id: string
    workflow_id: string
    user_id: string
    config: unknown
    enabled: boolean
  }>
  const trigger = triggerRows[0]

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
  if (!verifySignatureWithWarnings(webhookId, body, signature, timestamp, config.webhookSecret)) {
    return new Response("Forbidden", { status: 403 })
  }

  // Step 4: Load workflow to get tokenCeiling, timeoutMinutes, and canvas.
  // trigger.user_id is known now (from Step 1), so this can run inside the
  // normal RLS scope — also closes a gap nothing previously checked: that
  // the workflow actually belongs to the trigger's own owner.
  const workflow = await withUserScope(trigger.user_id, (tx) =>
    tx.query.workflows.findFirst({
      where: and(eq(workflows.id, trigger.workflow_id), eq(workflows.userId, trigger.user_id)),
    })
  )

  if (!workflow || !workflow.canvas) {
    return new Response("Workflow not found", { status: 404 })
  }

  const canvas = workflow.canvas as { nodes: unknown[]; edges: unknown[] }

  // Step 5: Parse request body (best-effort — some webhooks send non-JSON)
  const parsedPayload = parseWebhookPayload(body)

  // OPS-03: reject runs owned by the guest sentinel in production —
  // the trigger was created under an unauthenticated session and must
  // not be allowed to emit new executionHistory rows (D-08 / D-10).
  // In dev/test this assertion is a no-op, preserving local demo flows.
  try {
    assertNonSentinelUserId(trigger.user_id)
  } catch (err) {
    if (err instanceof UnauthenticatedError) {
      return new Response("Forbidden", { status: 403 })
    }
    throw err
  }

  // Rate limit by the trigger owner: a valid signature still may not enqueue
  // unbounded runs (fail-open on Redis errors)
  const rate = await checkExecutionStartLimit(trigger.user_id)
  if (!rate.ok) {
    return NextResponse.json(rate.body, { status: rate.status, headers: rate.headers })
  }

  // Plan quota is a separate gate from the rolling-hour rate limit: one bounds
  // burst, the other bounds monthly spend. Both fail OPEN.
  const quota = await checkPlanQuota(trigger.user_id)
  if (!quota.ok) {
    return NextResponse.json(quota.body, { status: quota.status, headers: quota.headers })
  }

  // Step 6: Create executionHistory record with status='pending'
  const [run] = await withUserScope(trigger.user_id, (tx) =>
    tx
      .insert(executionHistory)
      .values({
        workflowId: trigger.workflow_id,
        userId: trigger.user_id,
        status: "pending",
        source: "webhook",
        tokenCeiling: workflow.tokenCeiling ?? 100000,
        tokenUsed: 0,
      })
      .returning({ id: executionHistory.id })
  )

  const jobData = {
    runId: run.id,
    workflowId: trigger.workflow_id,
    userId: trigger.user_id,
    source: "webhook" as const,
    tokenCeiling: workflow.tokenCeiling ?? 100000,
    timeoutMinutes: workflow.timeoutMinutes ?? 15,
    nodes: canvas.nodes,
    edges: canvas.edges,
    payload: parsedPayload,
  }

  // Step 7: Execute — inline on Vercel, BullMQ queue on Docker
  await enqueueExecutionRun(jobData)

  return NextResponse.json({ runId: run.id }, { status: 200 })
}
