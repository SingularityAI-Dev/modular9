/**
 * GET/POST/DELETE /api/triggers — Trigger CRUD API
 *
 * GET  ?workflowId=<uuid>  — List all triggers for a workflow
 * POST { workflowId, type, config } — Create a trigger
 * DELETE { triggerId } — Delete a trigger
 *
 * All endpoints are auth-gated. Operations are delegated to server actions
 * which enforce userId scoping at the DB layer (IDOR protection).
 *
 * TRIG-01..04: Trigger management API
 */

import { NextResponse } from "next/server"
import { resolveSessionUserId } from "@/lib/api-key-auth"
import {
  getTriggers,
  createTrigger,
  updateTrigger,
  deleteTrigger,
  type TriggerType,
} from "@/actions/triggers"

// ---------------------------------------------------------------------------
// GET — list triggers for a workflow
// ---------------------------------------------------------------------------

export async function GET(request: Request) {
  const auth = await resolveSessionUserId()
  if ('response' in auth) return auth.response

  const { searchParams } = new URL(request.url)
  const workflowId = searchParams.get("workflowId")

  if (!workflowId) {
    return NextResponse.json(
      { error: "workflowId query parameter is required" },
      { status: 400 }
    )
  }

  try {
    const triggers = await getTriggers(workflowId)
    return NextResponse.json({ triggers })
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error"
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

// ---------------------------------------------------------------------------
// POST — create a trigger
// ---------------------------------------------------------------------------

export async function POST(request: Request) {
  const auth = await resolveSessionUserId()
  if ('response' in auth) return auth.response

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 })
  }

  const { workflowId, type, config } = body as {
    workflowId?: unknown
    type?: unknown
    config?: unknown
  }

  if (!workflowId || typeof workflowId !== "string") {
    return NextResponse.json({ error: "workflowId is required" }, { status: 400 })
  }
  if (!type || !["cron", "webhook", "chat"].includes(type as string)) {
    return NextResponse.json(
      { error: "type must be one of: cron, webhook, chat" },
      { status: 400 }
    )
  }

  try {
    const trigger = await createTrigger(
      workflowId,
      type as TriggerType,
      (config as Record<string, unknown>) ?? {}
    )
    return NextResponse.json({ trigger }, { status: 201 })
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error"
    const status = message === "Workflow not found" ? 404 : 500
    return NextResponse.json({ error: message }, { status })
  }
}

// ---------------------------------------------------------------------------
// PATCH — update a trigger's config
// ---------------------------------------------------------------------------

export async function PATCH(request: Request) {
  const auth = await resolveSessionUserId()
  if ('response' in auth) return auth.response

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 })
  }

  const { triggerId, config } = body as {
    triggerId?: unknown
    config?: unknown
  }

  if (!triggerId || typeof triggerId !== "string") {
    return NextResponse.json({ error: "triggerId is required" }, { status: 400 })
  }

  try {
    const trigger = await updateTrigger(
      triggerId,
      (config as Record<string, unknown>) ?? {}
    )
    return NextResponse.json({ trigger })
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error"
    const status = message === "Trigger not found" ? 404 : 500
    return NextResponse.json({ error: message }, { status })
  }
}

// ---------------------------------------------------------------------------
// DELETE — delete a trigger
// ---------------------------------------------------------------------------

export async function DELETE(request: Request) {
  const auth = await resolveSessionUserId()
  if ('response' in auth) return auth.response

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 })
  }

  const { triggerId } = body as { triggerId?: unknown }

  if (!triggerId || typeof triggerId !== "string") {
    return NextResponse.json({ error: "triggerId is required" }, { status: 400 })
  }

  try {
    await deleteTrigger(triggerId)
    return NextResponse.json({ success: true })
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error"
    const status = message === "Trigger not found" ? 404 : 500
    return NextResponse.json({ error: message }, { status })
  }
}
