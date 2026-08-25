/**
 * GET /api/executions/[runId]/state — Current execution state snapshot.
 *
 * Returns the full current execution state reconstructed from the Redis
 * events list (`run:{runId}:events`). Used by the client-side SSE hook
 * after a visibility-based reconnect to catch up without replaying events
 * one by one.
 *
 * Auth-gated + IDOR-protected (scoped to session.user.id).
 *
 * Shape:
 *   { runId, status, nodeLogs, traceData, lastEventId, totalTokens, errorMessage }
 *
 * Source of truth:
 * - Primary: LRANGE run:{runId}:events 0 -1 → reconstruct in memory
 * - Fallback (list missing OR DB terminal): executionHistory row from Postgres,
 *   with lastEventId = -1 (signals client to replay nothing, full snapshot only)
 */

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

import { NextResponse } from "next/server"
import { eq, and } from "drizzle-orm"
import { resolveSessionUserId } from "@/lib/api-key-auth"
import { db } from "@/lib/db"
import { withUserScope } from "@/lib/db/scoped"
import { executionHistory } from "@/lib/db/schema"
import type { ExecutionEvent, NodeLog, RunStatus } from "@/types/execution"

function isVercelEnvironment(): boolean {
  return !!(process.env.VERCEL || process.env.FORCE_INLINE_EXECUTION)
}

/**
 * Fetches the full events list for a run. Returns null if list is missing
 * or the Redis client cannot be initialized.
 */
async function fetchEventsList(runId: string): Promise<string[] | null> {
  const listKey = `run:${runId}:events`
  if (isVercelEnvironment()) {
    const { Redis } = await import("@upstash/redis")
    const url = process.env.REDIS_KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL
    const token = process.env.REDIS_KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN
    if (!url || !token) return null
    const client = new Redis({ url, token })
    try {
      const items = await client.lrange(listKey, 0, -1)
      // @upstash/redis may auto-deserialize — normalize to string[]
      return items.map((r) => (typeof r === "string" ? r : JSON.stringify(r)))
    } catch {
      return null
    }
  }
  // Docker path — ioredis
  const { Redis } = await import("ioredis")
  const client = new Redis(process.env.REDIS_URL ?? "redis://localhost:6379")
  try {
    const items = await client.lrange(listKey, 0, -1)
    return items
  } catch {
    return null
  } finally {
    client.disconnect()
  }
}

// ---------------------------------------------------------------------------
// Reconstruction logic — replays an event list to build current state
// ---------------------------------------------------------------------------

interface SnapshotState {
  status: RunStatus
  nodeLogs: Record<string, NodeLog & { streamingOutput: string }>
  traceData: Record<string, unknown>
  totalTokens: { prompt: number; completion: number }
  lookAheadTokens: { prompt: number; completion: number }
  errorMessage: string | null
  lastEventId: number
}

function applyNodeEvent(state: SnapshotState, ev: ExecutionEvent): void {
  switch (ev.event) {
    case "node:start": {
      state.nodeLogs[ev.nodeId] = {
        nodeId: ev.nodeId,
        nodeName: ev.nodeName,
        status: "running",
        input: ev.input ?? null,
        output: null,
        tokens: { prompt: 0, completion: 0 },
        durationMs: 0,
        error: null,
        streamingOutput: "",
      }
      break
    }
    case "node:chunk": {
      const existing = state.nodeLogs[ev.nodeId]
      if (existing) existing.streamingOutput += ev.textDelta
      break
    }
    case "node:complete": {
      const existing = state.nodeLogs[ev.nodeId]
      if (existing) {
        existing.status = "complete"
        existing.input = ev.input ?? existing.input
        existing.output = ev.output
        existing.tokens = ev.tokens
        existing.durationMs = ev.durationMs
      } else {
        state.nodeLogs[ev.nodeId] = {
          nodeId: ev.nodeId,
          nodeName: "",
          status: "complete",
          input: ev.input ?? null,
          output: ev.output,
          tokens: ev.tokens,
          durationMs: ev.durationMs,
          error: null,
          streamingOutput: "",
        }
      }
      break
    }
    case "node:error": {
      const existing = state.nodeLogs[ev.nodeId]
      if (existing) {
        existing.status = "error"
        existing.error = ev.error
      }
      break
    }
    case "node:trace": {
      state.traceData[ev.nodeId] = {
        nodeId: ev.nodeId,
        pluginId: ev.pluginId,
        steps: ev.steps,
        durationMs: ev.durationMs,
        timestamp: ev.timestamp,
      }
      break
    }
    default:
      break
  }
}

function applyRunEvent(state: SnapshotState, ev: ExecutionEvent): void {
  switch (ev.event) {
    case "run:complete": {
      state.status = "complete"
      state.totalTokens = ev.totalTokens
      if (ev.lookAheadTokens) state.lookAheadTokens = ev.lookAheadTokens
      break
    }
    case "run:error": {
      state.status = "error"
      state.errorMessage = ev.error
      break
    }
    case "run:cancelled": {
      state.status = "cancelled"
      break
    }
    default:
      break
  }
}

function reconstructFromEvents(rawEvents: string[]): SnapshotState {
  const state: SnapshotState = {
    status: "running",
    nodeLogs: {},
    traceData: {},
    totalTokens: { prompt: 0, completion: 0 },
    lookAheadTokens: { prompt: 0, completion: 0 },
    errorMessage: null,
    lastEventId: -1,
  }

  for (const raw of rawEvents) {
    let ev: (ExecutionEvent & { _eventId?: number }) | null = null
    try {
      ev = JSON.parse(raw)
    } catch {
      continue
    }
    if (!ev) continue
    if (typeof ev._eventId === "number") {
      state.lastEventId = ev._eventId
    }
    applyNodeEvent(state, ev)
    applyRunEvent(state, ev)
  }

  return state
}

type RunRow = NonNullable<Awaited<ReturnType<typeof db.query.executionHistory.findFirst>>>

/** Shared tail fields present in both live and fallback responses. */
function summaryFields(run: RunRow) {
  return {
    summary: run.summary ?? null,
    summaryGeneratedAt: run.summaryGeneratedAt ? run.summaryGeneratedAt.toISOString() : null,
  }
}

function buildLiveResponse(runId: string, run: RunRow, snapshot: SnapshotState) {
  // If DB says terminal but list says running, trust DB
  const dbTerminal = run.status === "complete" || run.status === "error" || run.status === "cancelled"
  if (dbTerminal && snapshot.status === "running") {
    snapshot.status = run.status as RunStatus
    if (run.status === "error") snapshot.errorMessage = run.errorMessage ?? null
  }
  return NextResponse.json({
    runId,
    status: snapshot.status,
    nodeLogs: Object.values(snapshot.nodeLogs),
    traceData: Object.values(snapshot.traceData),
    lastEventId: snapshot.lastEventId,
    totalTokens: snapshot.totalTokens,
    lookAheadTokens: snapshot.lookAheadTokens,
    errorMessage: snapshot.errorMessage ?? run.errorMessage ?? null,
    ...summaryFields(run),
  })
}

/** Fallback: events list missing (TTL expired or never populated) — DB row only. */
function buildFallbackResponse(runId: string, run: RunRow) {
  return NextResponse.json({
    runId,
    status: run.status as RunStatus,
    nodeLogs: (run.nodeLogs as unknown as NodeLog[]) ?? [],
    traceData: [],
    lastEventId: -1,
    totalTokens: { prompt: 0, completion: run.tokenUsed ?? 0 },
    lookAheadTokens: { prompt: 0, completion: 0 },
    errorMessage: run.errorMessage ?? null,
    ...summaryFields(run),
  })
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ runId: string }> }
) {
  const auth = await resolveSessionUserId()
  if ('response' in auth) return auth.response
  const { userId } = auth
  const { runId } = await params

  // IDOR: verify the run belongs to the caller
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

  // Try to reconstruct from the live events list first (<50ms — single LRANGE)
  const rawEvents = await fetchEventsList(runId)
  if (rawEvents && rawEvents.length > 0) {
    return buildLiveResponse(runId, run, reconstructFromEvents(rawEvents))
  }
  return buildFallbackResponse(runId, run)
}
