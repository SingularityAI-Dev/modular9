/**
 * GET /api/executions/[runId]/events?after=N — Missed events replay.
 *
 * Returns all events with `_eventId > after` from the Redis events list
 * (`run:{runId}:events`). Used by the client SSE hook during reconnection
 * to apply events that arrived while the tab was backgrounded, after
 * fetching the state snapshot.
 *
 * Auth-gated + IDOR-protected.
 *
 * Response:
 *   { events: ExecutionEvent[], lastEventId: number, terminal?: boolean }
 *
 * If the list is missing (e.g. TTL expired on a terminal run), returns
 *   { events: [], lastEventId: after, terminal: true }
 */

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

import { NextResponse } from "next/server"
import { eq, and } from "drizzle-orm"
import { resolveSessionUserId } from "@/lib/api-key-auth"
import { withUserScope } from "@/lib/db/scoped"
import { executionHistory } from "@/lib/db/schema"
import type { ExecutionEvent } from "@/types/execution"

function isVercelEnvironment(): boolean {
  return !!(process.env.VERCEL || process.env.FORCE_INLINE_EXECUTION)
}

async function fetchEventsAfter(runId: string, after: number): Promise<string[] | null> {
  const listKey = `run:${runId}:events`
  const start = after + 1
  if (isVercelEnvironment()) {
    const { Redis } = await import("@upstash/redis")
    const url = process.env.REDIS_KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL
    const token = process.env.REDIS_KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN
    if (!url || !token) return null
    const client = new Redis({ url, token })
    try {
      const items = await client.lrange(listKey, start, -1)
      return items.map((r) => (typeof r === "string" ? r : JSON.stringify(r)))
    } catch {
      return null
    }
  }
  const { Redis } = await import("ioredis")
  const client = new Redis(process.env.REDIS_URL ?? "redis://localhost:6379")
  try {
    return await client.lrange(listKey, start, -1)
  } catch {
    return null
  } finally {
    client.disconnect()
  }
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ runId: string }> }
) {
  const auth = await resolveSessionUserId()
  if ('response' in auth) return auth.response
  const { userId } = auth
  const { runId } = await params

  // IDOR check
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

  const url = new URL(request.url)
  const afterParam = url.searchParams.get("after")
  const afterParsed = afterParam != null ? parseInt(afterParam, 10) : NaN
  const after = Number.isFinite(afterParsed) ? afterParsed : -1

  const raw = await fetchEventsAfter(runId, after)

  if (!raw) {
    // List missing — could be terminal + TTL expired, could be never populated
    return NextResponse.json({
      events: [],
      lastEventId: after,
      terminal: run.status !== "running" && run.status !== "pending",
    })
  }

  const events: Array<ExecutionEvent & { _eventId?: number }> = []
  let lastEventId = after
  for (const line of raw) {
    try {
      const parsed = JSON.parse(line) as ExecutionEvent & { _eventId?: number }
      events.push(parsed)
      if (typeof parsed._eventId === "number" && parsed._eventId > lastEventId) {
        lastEventId = parsed._eventId
      }
    } catch {
      // Skip malformed
    }
  }

  return NextResponse.json({ events, lastEventId })
}
