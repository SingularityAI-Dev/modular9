/**
 * GET /api/knowledge-bases/[id]/events — SSE stream for KB ingest progress
 *
 * Streams real-time progress events for knowledge base document ingestion.
 * Mirrors the executions/[runId]/stream pattern with three substitutions:
 * 1. Channel/list keys: kb:${kbId}:progress (channel) and kb:${kbId}:events (list)
 * 2. Terminal events: event.type === "indexed" || event.type === "failed"
 * 3. DB ownership check: knowledgeBases instead of executionHistory
 *
 * **Dual-path event source:**
 * - **Vercel (inline executor):** Polls Upstash Redis Lists via LRANGE every
 *   500ms. The kb-ingest worker pushes events with RPUSH. Redis Lists are the
 *   only cross-instance communication channel that works on Vercel.
 * - **Docker/self-host (BullMQ worker):** Uses Redis pub/sub via ioredis —
 *   the worker runs as a separate process, so inter-process pub/sub is needed.
 *
 * Auth-gated. IDOR-protected: KB ownership verified before subscribing.
 *
 * KB-API-11, KB-API-12
 */

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
// Per-file Next.js segment config — does NOT inherit from sibling routes.
// Without this, Vercel kills the SSE function at the platform default before
// the worker emits events, and the live stream silently dies. Match the POST
// handler's 300s ceiling.
export const maxDuration = 300

import { eq, and, count, inArray } from "drizzle-orm"
import { resolveAuthenticatedUserId } from "@/lib/api-key-auth"
import { withUserScope } from "@/lib/db/scoped"
import { knowledgeBases, kbDocuments } from "@/lib/db/schema"
import type { KBProgressEvent } from "@/types/kb-ingest"
import { isKnowledgeBaseEnabled } from "@/lib/feature-flags"

const SSE_TIMEOUT_MS = 10 * 60 * 1000 // 10 minutes safety timeout
// Tier backoff (Phase 28.1 T1): replaces the fixed 500ms setInterval driver.
// Idle duration since last emit → next poll delay:
//   < 5s        → 500 ms   (active)
//   5s – 30s    → 2000 ms
//   30s – 120s  → 10000 ms
//   > 120s      → 30000 ms

/** Redis List key — must match publishKBProgress in execution.worker.ts */
const EVENT_LIST_KEY = (kbId: string) => `kb:${kbId}:events`

/**
 * Returns true when running on Vercel serverless (inline executor path).
 * Mirrors the detection logic in POST /api/executions/route.ts.
 */
function isVercelEnvironment(): boolean {
  return !!(process.env.VERCEL || process.env.FORCE_INLINE_EXECUTION)
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!isKnowledgeBaseEnabled()) {
    return new Response(null, { status: 404 })
  }
  const auth = await resolveAuthenticatedUserId(request)
  if ('response' in auth) return auth.response
  const { userId } = auth
  const { id: kbId } = await params

  // Verify KB ownership — IDOR protection. Both pre-stream reads share one
  // scope; no DB calls happen once the stream itself opens.
  const { kb, activeDocCount } = await withUserScope(userId, async (tx) => {
    const kb = await tx.query.knowledgeBases.findFirst({
      where: and(
        eq(knowledgeBases.id, kbId),
        eq(knowledgeBases.userId, userId),
      ),
    })
    if (!kb) return { kb: null, activeDocCount: 0 }

    const [{ value: activeDocCount }] = await tx
      .select({ value: count() })
      .from(kbDocuments)
      .where(
        and(
          eq(kbDocuments.kbId, kbId),
          inArray(kbDocuments.status, ["queued", "processing"]),
        ),
      )

    return { kb, activeDocCount }
  })

  if (!kb) {
    return new Response(JSON.stringify({ error: "Not found" }), {
      status: 404,
      headers: { "Content-Type": "application/json" },
    })
  }

  // Determine replay starting point — client may ask to resume from a
  // specific event ID via Last-Event-ID header (native EventSource property)
  // OR ?lastEventId=N query param (EventSource constructor can't set headers,
  // so client passes it in the URL).
  const lastEventIdHeader = request.headers.get("last-event-id")
  const url = new URL(request.url)
  const lastEventIdQuery = url.searchParams.get("lastEventId")
  const rawLastEventId = lastEventIdHeader ?? lastEventIdQuery
  const parsedLastEventId = rawLastEventId != null ? parseInt(rawLastEventId, 10) : NaN
  const lastEventId = Number.isFinite(parsedLastEventId) ? parsedLastEventId : -1

  // Resolve LRANGE start index up-front (used by both short-circuit and pump).
  const lastIndex = lastEventId >= 0 ? lastEventId + 1 : 0

  // Choose event source based on environment
  const useUpstashPolling = isVercelEnvironment()

  // Phase 28.1 T2 short-circuit: if no active ingest, drain historical events
  // once and close — no pump scheduled. Runs AFTER IDOR check (kbId already
  // proven to belong to userId; mitigates T-28.1-05). Only applies on the
  // Vercel/Upstash path: the Docker pub/sub path is event-driven, not
  // LRANGE-driven, so it has no burn problem to fix. activeDocCount was
  // already resolved above, in the same scope as the ownership check.
  if (useUpstashPolling) {
    if (activeDocCount === 0) {
      const shortCircuitStream = await buildShortCircuitStream(kbId, lastIndex)
      return new Response(shortCircuitStream, {
        headers: {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
          "X-Accel-Buffering": "no",
        },
      })
    }
  }

  const stream = useUpstashPolling
    ? buildUpstashPollingStream(request, kbId, lastEventId)
    : await buildRedisStream(request, kbId, lastEventId)

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      // `no-transform` is critical: Next.js dev's bundled `compression`
      // middleware applies gzip to text/event-stream and buffers async
      // pub/sub chunks inside the gzip window until stream close. The
      // middleware honours `no-transform` and skips compression entirely.
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      // Prevent proxy buffering (nginx, cloudflare)
      "X-Accel-Buffering": "no",
    },
  })
}

// ---------------------------------------------------------------------------
// Vercel path: Upstash Redis List polling via LRANGE
// ---------------------------------------------------------------------------

/**
 * Builds an SSE ReadableStream that polls an Upstash Redis List for events.
 *
 * The kb-ingest worker pushes events with RPUSH to `kb:{kbId}:events`. This
 * stream polls with LRANGE every 500ms, tracking lastIndex to avoid re-sending.
 */
function buildUpstashPollingStream(request: Request, kbId: string, lastEventId: number): ReadableStream {
  return new ReadableStream({
    start(controller) {
      const encoder = new TextEncoder()
      let closed = false
      // Track position in the Redis List. If the client supplied a Last-Event-ID,
      // resume from the next index so we replay missed events first.
      let lastIndex = lastEventId >= 0 ? lastEventId + 1 : 0
      // Phase 28.1 T1: tier backoff state — wall-clock of the last non-empty emit.
      // Reset SYNCHRONOUSLY in the pump body, BEFORE scheduling the next tick.
      let lastEventAt = Date.now()
      let pollHandle: ReturnType<typeof setTimeout> | null = null

      // Lazy-import @upstash/redis to avoid bundling it for Docker path
      let upstashClient: { lrange: (key: string, start: number, end: number) => Promise<string[]> } | null = null

      const send = (event: string, data: unknown, id?: number) => {
        if (closed) return
        // Emit `id:` line before `event:` when we have a monotonic event ID —
        // this populates EventSource.lastEventId on the client for reconnection.
        const idLine = typeof id === "number" ? `id: ${id}\n` : ""
        const msg = `${idLine}event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
        try {
          controller.enqueue(encoder.encode(msg))
        } catch {
          // Controller may be closed if client disconnected mid-enqueue
        }
      }

      const cleanup = () => {
        if (closed) return
        closed = true
        if (pollHandle) clearTimeout(pollHandle)
        clearTimeout(timeout)
        try {
          controller.close()
        } catch {
          // Controller may already be closed
        }
      }

      // Send initial heartbeat so client knows the connection is alive
      send("connected", { kbId })

      // Initialize Upstash client and start polling
      const initAndPoll = async () => {
        try {
          const { Redis } = await import("@upstash/redis")
          const url = process.env.REDIS_KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL
          const token = process.env.REDIS_KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN
          if (!url || !token) {
            send("error", { error: "Upstash Redis not configured" })
            cleanup()
            return
          }
          upstashClient = new Redis({ url, token })
        } catch {
          send("error", { error: "Failed to initialize Upstash client" })
          cleanup()
          return
        }

        // Phase 28.1 T1: tier backoff. Idle since last emit → next delay:
        //   < 5s → 500ms,  < 30s → 2s,  < 120s → 10s,  else → 30s.
        // Active-tier (500ms) burn is preserved while events are flowing; idle
        // sessions back off to 30s, cutting LRANGE/min from ~120 to ~2.
        const nextDelayMs = (): number => {
          const idleMs = Date.now() - lastEventAt
          if (idleMs < 5000) return 500
          if (idleMs < 30000) return 2000
          if (idleMs < 120000) return 10000
          return 30000
        }

        const pump = async (): Promise<void> => {
          if (closed || !upstashClient) return
          try {
            // LRANGE from lastIndex to end of list — only get new events
            const newEvents = await upstashClient.lrange(EVENT_LIST_KEY(kbId), lastIndex, -1)

            if (newEvents.length > 0) {
              // Advance index past the events we just read
              lastIndex += newEvents.length

              // Reset tier to active SYNCHRONOUSLY before send() / schedule.
              // Placed here so any send() failure below still leaves the tier
              // at active until the next idle window elapses.
              lastEventAt = Date.now()

              for (let i = 0; i < newEvents.length; i++) {
                if (closed) break

                const raw = newEvents[i]
                let event: KBProgressEvent
                try {
                  // @upstash/redis auto-deserializes JSON, but the value was
                  // stored as a JSON string via RPUSH, so it may come back as
                  // a string or as a parsed object depending on the value shape
                  event = typeof raw === "string" ? JSON.parse(raw) : (raw as unknown as KBProgressEvent)
                } catch {
                  continue // Skip malformed events
                }

                // Use list index as event id (lastIndex was advanced by newEvents.length above;
                // the current item's id is lastIndex - newEvents.length + i)
                const eventId = lastIndex - newEvents.length + i
                send(event.type, event, eventId)

                // On terminal events, close the SSE stream after a short delay
                // to ensure the final event is flushed to the client
                if (event.type === "indexed" || event.type === "failed") {
                  setTimeout(cleanup, 100)
                  return // Stop processing — we're done
                }
              }
            }
          } catch {
            // LRANGE failure is non-fatal — will retry on next poll
          }
          if (closed) return
          pollHandle = setTimeout(pump, nextDelayMs())
        }

        // Kick off the first tick — lastEventAt was just set to Date.now(),
        // idle = 0, so the first delay is the 500ms (active) tier.
        pollHandle = setTimeout(pump, nextDelayMs())
      }

      // Fire-and-forget the async init — stream is already returned to client
      void initAndPoll()

      // 10-minute safety timeout — prevents zombie connections
      const timeout = setTimeout(cleanup, SSE_TIMEOUT_MS)

      // Cleanup on client disconnect
      request.signal.addEventListener("abort", () => {
        cleanup()
      })
    },
  })
}

// ---------------------------------------------------------------------------
// Vercel path: T2 short-circuit (zero active docs → one LRANGE + close)
// ---------------------------------------------------------------------------

/**
 * Builds a one-shot SSE ReadableStream: drains historical events from the
 * per-KB event list with a single LRANGE call (respecting Last-Event-ID via
 * `lastIndex`), emits them, and closes. No polling pump is scheduled.
 *
 * Used only when the count of active (queued|processing) kb_documents for
 * the requested kbId is zero — the dominant idle-tab case. Eliminates the
 * ~1,200 LRANGE/session burn that previously occurred over the 10-minute
 * safety timeout window.
 */
async function buildShortCircuitStream(kbId: string, lastIndex: number): Promise<ReadableStream> {
  const { Redis } = await import("@upstash/redis")
  const url = process.env.REDIS_KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL
  const token = process.env.REDIS_KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN

  let items: string[] = []
  if (url && token) {
    try {
      const client = new Redis({ url, token })
      const raw = (await client.lrange<string>(EVENT_LIST_KEY(kbId), lastIndex, -1)) ?? []
      items = raw as string[]
    } catch {
      // LRANGE failure is non-fatal: emit "connected" then close.
      items = []
    }
  }

  return new ReadableStream({
    start(controller) {
      const encoder = new TextEncoder()
      const send = (eventName: string, data: unknown, id?: number) => {
        const idLine = typeof id === "number" ? `id: ${id}\n` : ""
        const msg = `${idLine}event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`
        try {
          controller.enqueue(encoder.encode(msg))
        } catch {
          // Controller may already be closed
        }
      }

      // Initial heartbeat — matches the pump path's first emit.
      send("connected", { kbId })

      for (let i = 0; i < items.length; i++) {
        const raw = items[i]
        let event: KBProgressEvent
        try {
          event = typeof raw === "string" ? JSON.parse(raw) : (raw as unknown as KBProgressEvent)
        } catch {
          continue // Skip malformed entries — same as pump body
        }
        // Event id mirrors the pump path: index in the Redis List.
        const eventId = lastIndex + i
        send(event.type, event, eventId)
      }

      // Phase 28.1 T2 follow-up (Wave 4): tell the EventSource client to wait
      // 60s before reconnecting after we close. Without this directive the
      // browser default of ~3s causes the short-circuit close path to
      // partially defeat its own LRANGE savings (~1,200/hr/tab instead of
      // the projected ~240/hr/tab). SSE spec: `retry: <ms>\n\n` sets
      // EventSource.retry until the connection is replaced.
      try {
        controller.enqueue(encoder.encode("retry: 60000\n\n"))
      } catch {
        // Controller may already be closed
      }

      try {
        controller.close()
      } catch {
        // Controller may already be closed
      }
    },
  })
}

// ---------------------------------------------------------------------------
// Docker/self-host path: Redis pub/sub
// ---------------------------------------------------------------------------

/**
 * Builds an SSE ReadableStream backed by Redis pub/sub.
 *
 * The BullMQ kb-ingest worker (running as a separate process) publishes events
 * to the Redis channel `kb:{kbId}:progress`, and this stream forwards them to
 * the browser as SSE messages.
 *
 * Uses dynamic import for ioredis to avoid loading it on Vercel where
 * Redis pub/sub is not used.
 */
async function buildRedisStream(request: Request, kbId: string, lastEventId: number): Promise<ReadableStream> {
  const { Redis } = await import("ioredis")
  const subscriber = new Redis(
    process.env.REDIS_URL ?? "redis://localhost:6379"
  )
  // Separate client for LRANGE replay — can't LRANGE on a subscribed connection
  const replayClient = new Redis(
    process.env.REDIS_URL ?? "redis://localhost:6379"
  )

  return new ReadableStream({
    start(controller) {
      const encoder = new TextEncoder()
      let closed = false

      const send = (event: string, data: unknown, id?: number) => {
        if (closed) return
        const idLine = typeof id === "number" ? `id: ${id}\n` : ""
        const msg = `${idLine}event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
        try {
          controller.enqueue(encoder.encode(msg))
        } catch {
          // Controller may be closed if client disconnected mid-enqueue
        }
      }

      const cleanup = () => {
        if (closed) return
        closed = true
        subscriber.unsubscribe().catch(() => {})
        subscriber.disconnect()
        replayClient.disconnect()
        try {
          controller.close()
        } catch {
          // Controller may already be closed
        }
      }

      // Send initial heartbeat so client knows the connection is alive
      send("connected", { kbId })

      // If the client is resuming with a Last-Event-ID, replay missed events
      // from the events list BEFORE subscribing to live pub/sub. There may be
      // a small overlap window where the next few pub/sub messages were also
      // RPUSH'd to the list — client dedupes by event id.
      const replayStart = lastEventId >= 0 ? lastEventId + 1 : 0
      const replayPromise = replayStart > 0
        ? replayClient.lrange(EVENT_LIST_KEY(kbId), replayStart, -1).then((items) => {
            if (closed) return
            for (const raw of items) {
              if (closed) break
              try {
                const parsed = JSON.parse(raw) as KBProgressEvent
                send(parsed.type, parsed)
              } catch {
                // Skip malformed
              }
            }
          }).catch(() => { /* replay failure is non-fatal */ })
        : Promise.resolve()

      // Subscribe to the KB's Redis pub/sub channel
      void replayPromise.then(() => {
      if (closed) return
      subscriber.subscribe(`kb:${kbId}:progress`, (err) => {
        if (err) {
          send("error", { error: "Failed to subscribe to KB progress channel" })
          cleanup()
          return
        }

        // Note: unlike the executions stream, we do NOT re-check DB status after subscribe.
        // KB events are per-document (multiple may be in flight per KB); checking a single
        // status would be ambiguous. The Phase 27 D-20 RPUSH-with-EXPIRE 600 + replay-from-
        // lastEventId mechanism in this file is sufficient to cover the worker-finishes-
        // before-subscribe race window. Replay is performed before subscribe (above).
      })

      subscriber.on("message", (channel, message) => {
        if (channel !== `kb:${kbId}:progress`) return

        let parsed: KBProgressEvent
        try {
          parsed = JSON.parse(message) as KBProgressEvent
        } catch {
          return // Skip malformed messages
        }

        send(parsed.type, parsed)

        // On terminal events, close the SSE stream
        if (parsed.type === "indexed" || parsed.type === "failed") {
          cleanup()
        }
      })
      }) // end replayPromise.then

      // 10-minute safety timeout — prevents zombie connections
      const timeout = setTimeout(cleanup, SSE_TIMEOUT_MS)

      // Cleanup on client disconnect
      request.signal.addEventListener("abort", () => {
        clearTimeout(timeout)
        cleanup()
      })
    },
  })
}
