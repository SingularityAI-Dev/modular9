/**
 * GET /api/executions/[runId]/stream — SSE stream for real-time execution events
 *
 * Subscribes to execution events and forwards them to the browser as
 * Server-Sent Events. This is the real-time channel that drives the
 * execution monitor panel — every node state change, LLM chunk, and
 * run completion arrives via this stream.
 *
 * **Dual-path event source:**
 * - **Vercel (inline executor):** Polls Upstash Redis Lists via LRANGE every
 *   500ms. The inline executor (running in a separate Vercel function instance
 *   via `after()`) pushes events with RPUSH. Redis Lists are the only
 *   cross-instance communication channel that works on Vercel — in-memory
 *   EventEmitter and Redis PUBLISH/SUBSCRIBE both fail across instances.
 * - **Docker/self-host (BullMQ worker):** Uses Redis pub/sub via ioredis —
 *   the worker runs as a separate process, so inter-process pub/sub is needed.
 *
 * Auth-gated. IDOR-protected: run ownership verified before subscribing.
 *
 * CRITICAL runtime exports — MUST be at the top:
 * - runtime='nodejs': required for ioredis (Edge runtime lacks TCP support)
 * - dynamic='force-dynamic': prevents Next.js from caching the SSE response
 *
 * MNTR-01, MNTR-02: Real-time node status and data flow via SSE.
 */

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

import { eq, and } from "drizzle-orm"
import { getSessionUserId } from "@/lib/auth"
import { db } from "@/lib/db"
import { executionHistory } from "@/lib/db/schema"
import type { ExecutionEvent } from "@/types/execution"

const SSE_TIMEOUT_MS = 10 * 60 * 1000 // 10 minutes safety timeout
const POLL_INTERVAL_MS = 500 // Upstash polling interval

/** Redis List key — must match inline-executor.ts */
const EVENT_LIST_KEY = (runId: string) => `run:${runId}:events`

/**
 * Returns true when running on Vercel serverless (inline executor path).
 * Mirrors the detection logic in POST /api/executions/route.ts.
 */
function isVercelEnvironment(): boolean {
  return !!(process.env.VERCEL || process.env.FORCE_INLINE_EXECUTION)
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ runId: string }> }
) {
  const userId = await getSessionUserId()
  const { runId } = await params

  // Step 2: Verify run ownership — IDOR protection
  const run = await db.query.executionHistory.findFirst({
    where: and(
      eq(executionHistory.id, runId),
      eq(executionHistory.userId, userId)
    ),
  })

  if (!run) {
    return new Response(JSON.stringify({ error: "Execution not found" }), {
      status: 404,
      headers: { "Content-Type": "application/json" },
    })
  }

  // Step 3: Choose event source based on environment
  const useUpstashPolling = isVercelEnvironment()

  const stream = useUpstashPolling
    ? buildUpstashPollingStream(request, runId)
    : await buildRedisStream(request, runId)

  // Step 4: Return Response immediately with stream — do NOT await
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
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
 * The inline executor (running in a separate Vercel function instance via
 * `after()`) pushes events with RPUSH to `run:{runId}:events`. This stream
 * polls with LRANGE every 500ms, tracking lastIndex to avoid re-sending.
 *
 * This replaces the in-process EventEmitter which failed because Vercel
 * runs the executor and SSE stream in separate function instances with
 * separate memory spaces.
 */
function buildUpstashPollingStream(request: Request, runId: string): ReadableStream {
  return new ReadableStream({
    start(controller) {
      const encoder = new TextEncoder()
      let closed = false
      let lastIndex = 0 // Track position in the Redis List
      let pollHandle: ReturnType<typeof setInterval> | null = null

      // Lazy-import @upstash/redis to avoid bundling it for Docker path
      let upstashClient: { lrange: (key: string, start: number, end: number) => Promise<string[]> } | null = null

      const send = (event: string, data: unknown) => {
        if (closed) return
        const msg = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
        try {
          controller.enqueue(encoder.encode(msg))
        } catch {
          // Controller may be closed if client disconnected mid-enqueue
        }
      }

      const cleanup = () => {
        if (closed) return
        closed = true
        if (pollHandle) clearInterval(pollHandle)
        clearTimeout(timeout)
        try {
          controller.close()
        } catch {
          // Controller may already be closed
        }
      }

      // Send initial heartbeat so client knows the connection is alive
      send("connected", { runId })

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
        } catch (err) {
          send("error", { error: "Failed to initialize Upstash client" })
          cleanup()
          return
        }

        // Poll the Redis List every 500ms
        pollHandle = setInterval(async () => {
          if (closed || !upstashClient) return
          try {
            // LRANGE from lastIndex to end of list — only get new events
            const newEvents = await upstashClient.lrange(EVENT_LIST_KEY(runId), lastIndex, -1)

            if (newEvents.length === 0) return

            // Advance index past the events we just read
            lastIndex += newEvents.length

            for (const raw of newEvents) {
              if (closed) break

              let event: ExecutionEvent
              try {
                // @upstash/redis auto-deserializes JSON, but the value was
                // stored as a JSON string via RPUSH, so it may come back as
                // a string or as a parsed object depending on the value shape
                event = typeof raw === "string" ? JSON.parse(raw) : raw as unknown as ExecutionEvent
              } catch {
                continue // Skip malformed events
              }

              const eventName = event.event
              send(eventName, event)

              // On terminal events, close the SSE stream after a short delay
              // to ensure the final event is flushed to the client
              if (eventName === "run:complete" || eventName === "run:error" || eventName === "run:cancelled") {
                setTimeout(cleanup, 100)
                return // Stop processing — we're done
              }
            }
          } catch {
            // LRANGE failure is non-fatal — will retry on next poll
          }
        }, POLL_INTERVAL_MS)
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
// Docker/self-host path: Redis pub/sub
// ---------------------------------------------------------------------------

/**
 * Builds an SSE ReadableStream backed by Redis pub/sub.
 *
 * The BullMQ worker (running as a separate process) publishes events to
 * the Redis channel `run:{runId}`, and this stream forwards them to the
 * browser as SSE messages.
 *
 * Uses dynamic import for ioredis to avoid loading it on Vercel where
 * Redis pub/sub is not used.
 */
async function buildRedisStream(request: Request, runId: string): Promise<ReadableStream> {
  const { Redis } = await import("ioredis")
  const subscriber = new Redis(
    process.env.REDIS_URL ?? "redis://localhost:6379"
  )

  return new ReadableStream({
    start(controller) {
      const encoder = new TextEncoder()
      let closed = false

      const send = (event: string, data: unknown) => {
        if (closed) return
        const msg = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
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
        try {
          controller.close()
        } catch {
          // Controller may already be closed
        }
      }

      // Send initial heartbeat so client knows the connection is alive
      send("connected", { runId })

      // Subscribe to the run's Redis pub/sub channel
      subscriber.subscribe(`run:${runId}`, (err) => {
        if (err) {
          send("error", { error: "Failed to subscribe to run channel" })
          cleanup()
          return
        }

        // Race condition guard: the worker may finish BEFORE this subscription
        // is ready (e.g. fast error like missing skill/model). Re-check DB status
        // after subscribing — if already terminal, send the final event and close.
        db.query.executionHistory
          .findFirst({
            where: eq(executionHistory.id, runId),
            columns: { status: true, errorMessage: true, tokenUsed: true },
          })
          .then((current) => {
            if (!current || closed) return
            if (current.status === "complete") {
              send("run:complete", {
                runId,
                totalTokens: { prompt: 0, completion: current.tokenUsed ?? 0 },
              })
              cleanup()
            } else if (current.status === "error") {
              send("run:error", {
                runId,
                error: current.errorMessage ?? "Execution failed",
              })
              cleanup()
            } else if (current.status === "cancelled") {
              send("run:cancelled", { runId })
              cleanup()
            }
          })
          .catch(() => {
            // DB check failure is non-fatal — stream will still work via pub/sub
          })
      })

      subscriber.on("message", (channel, message) => {
        if (channel !== `run:${runId}`) return

        let parsed: { event: string; [key: string]: unknown }
        try {
          parsed = JSON.parse(message)
        } catch {
          return // Skip malformed messages
        }

        const { event, ...data } = parsed
        send(event, data)

        // On terminal events, close the SSE stream
        if (event === "run:complete" || event === "run:error" || event === "run:cancelled") {
          cleanup()
        }
      })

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
