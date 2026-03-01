/**
 * GET /api/executions/[runId]/stream — SSE stream for real-time execution events
 *
 * Subscribes to the Redis pub/sub channel `run:{runId}` and forwards events
 * to the browser as Server-Sent Events. This is the real-time channel that
 * drives the execution monitor panel — every node state change, LLM chunk,
 * and run completion arrives via this stream.
 *
 * Auth-gated. IDOR-protected: run ownership verified before subscribing.
 *
 * CRITICAL runtime exports — MUST be at the top:
 * - runtime='nodejs': required for ioredis (Edge runtime lacks TCP support)
 * - dynamic='force-dynamic': prevents Next.js from caching the SSE response
 *
 * MNTR-01, MNTR-02: Real-time node status and data flow via SSE.
 *
 * Implementation notes:
 * - Uses ReadableStream `start()` pattern — Response returned immediately,
 *   stream enqueues asynchronously (avoids SSE buffering, Pitfall 2)
 * - 10-minute safety timeout prevents zombie connections (RESEARCH.md)
 * - Cleanup on client disconnect via request.signal abort event
 */

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

import { Redis } from "ioredis"
import { eq, and } from "drizzle-orm"
import { getSessionUserId } from "@/lib/auth"
import { db } from "@/lib/db"
import { executionHistory } from "@/lib/db/schema"

const SSE_TIMEOUT_MS = 10 * 60 * 1000 // 10 minutes safety timeout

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

  // Step 3: Create a dedicated ioredis subscriber for this connection.
  // Each SSE connection gets its own subscriber — never share connections
  // between subscriptions (ioredis requirement for pub/sub mode).
  const subscriber = new Redis(
    process.env.REDIS_URL ?? "redis://localhost:6379"
  )

  // Step 4: Build the ReadableStream using start() pattern.
  // CRITICAL: Do NOT await anything between creating this stream and returning
  // the Response — async gaps cause buffering (Pitfall 2 from RESEARCH.md).
  const stream = new ReadableStream({
    start(controller) {
      const encoder = new TextEncoder()
      let closed = false

      // SSE message helper — formats event + data per SSE spec
      const send = (event: string, data: unknown) => {
        if (closed) return
        const msg = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
        try {
          controller.enqueue(encoder.encode(msg))
        } catch {
          // Controller may be closed if client disconnected mid-enqueue
        }
      }

      // Cleanup helper — unsubscribes and disconnects the ioredis client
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
      // The worker publishes to `run:{runId}` for every node event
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
      // if the worker crashes without publishing a terminal event
      const timeout = setTimeout(cleanup, SSE_TIMEOUT_MS)

      // Cleanup on client disconnect (browser navigates away, closes tab, etc.)
      request.signal.addEventListener("abort", () => {
        clearTimeout(timeout)
        cleanup()
      })
    },
  })

  // Step 5: Return Response immediately with stream — do NOT await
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
