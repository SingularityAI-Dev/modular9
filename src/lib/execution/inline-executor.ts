/**
 * Inline workflow executor for serverless environments (Vercel).
 *
 * Runs the shared DAG engine (src/lib/execution/dag-runner.ts) directly
 * inside an API route handler (via Next.js `after()`). Events are delivered
 * to the SSE stream route via Upstash Redis Lists (RPUSH/LRANGE), the only
 * cross-instance communication channel that works on Vercel, where the
 * executor and SSE stream run in separate serverless function instances
 * with separate memory spaces.
 *
 * Event delivery pattern:
 * - Executor: RPUSH run:{runId}:events <JSON event> (this file)
 * - SSE stream: LRANGE run:{runId}:events {lastIndex} -1 every 500ms
 * - List auto-expires via EXPIRE with a 3600s TTL set on first push
 *   (matches the BullMQ worker's event-list semantics)
 *
 * This module is used when no BullMQ worker process is available
 * (e.g. Vercel serverless deployment). The Docker/self-host deployment
 * continues to use the BullMQ worker (src/workers/execution.worker.ts).
 *
 * This file owns ONLY the transport concerns: SSE/local event bus glue,
 * Upstash REST client setup, wall-clock timeout, and cancel polling. All DAG
 * orchestration (traversal, node dispatch, filtering, token accounting, run
 * status persistence) lives in the shared engine.
 *
 * SERVER-SIDE ONLY. Runs inside a Next.js API route.
 */

import { Redis as IoRedis } from "ioredis"
import { Redis as UpstashRedis } from "@upstash/redis"

import { runWorkflowDag, type DagRunnerContext } from "@/lib/execution/dag-runner"
import type { ExecutionJobData } from "@/types/execution"
import { publishLocal, isLocalInlineMode } from "@/lib/execution/local-event-bus"

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface InlineExecutorParams {
  jobData: ExecutionJobData
  /** SSE send callback, writes an event to the response stream */
  send: (event: string, data: unknown) => void
}

// ---------------------------------------------------------------------------
// Redis connection factories
// ---------------------------------------------------------------------------

/** ioredis client for look-ahead filter cache (GET/SET via TLS, works on Upstash) */
function createIoRedisClient(): IoRedis {
  const url = process.env.REDIS_URL
  if (url) {
    return new IoRedis(url, { maxRetriesPerRequest: null })
  }
  return new IoRedis({
    host: process.env.REDIS_HOST ?? "localhost",
    port: Number(process.env.REDIS_PORT ?? 6379),
    maxRetriesPerRequest: null,
  })
}

/**
 * Upstash REST client for event publishing (RPUSH) and cancel polling (GET).
 * Uses the HTTP REST API which supports all standard Redis commands
 * (unlike ioredis over TLS which can't do PUBLISH/SUBSCRIBE on Upstash).
 */
function createUpstashClient(): UpstashRedis | null {
  const url = process.env.REDIS_KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL
  const token = process.env.REDIS_KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN
  if (url && token) {
    return new UpstashRedis({ url, token })
  }
  return null
}

/** Redis List key for cross-instance event delivery */
const EVENT_LIST_KEY = (runId: string) => `run:${runId}:events`
/** TTL for the event list, set once on first push (unified with the worker at 3600s) */
const EVENT_LIST_TTL_SECONDS = 3600

// ---------------------------------------------------------------------------
// Inline executor
// ---------------------------------------------------------------------------

/**
 * Executes a workflow DAG inline (no BullMQ) and streams SSE events
 * directly through the provided send() callback.
 *
 * This function runs the full execution loop synchronously within the
 * request lifecycle via the shared DAG engine, so behavior matches the
 * BullMQ worker exactly.
 *
 * @param params.jobData - The execution job data (same shape as BullMQ job)
 * @param params.send - SSE write callback: send(eventName, dataObject)
 */
export async function executeInline({ jobData, send }: InlineExecutorParams): Promise<void> {
  const { runId, timeoutMinutes } = jobData
  console.log(`[inline-executor] processing run ${runId}`)

  // Upstash REST client, used for event publishing (RPUSH) and cancel polling (GET).
  // This is the primary cross-instance communication channel on Vercel.
  const upstash = createUpstashClient()
  const localBus = isLocalInlineMode()
  if (!upstash && !localBus) {
    console.error("[inline-executor] Upstash REST client unavailable, cannot publish events")
  }

  // ioredis client, used for look-ahead filter cache (GET/SET via TLS).
  // Kept separate because the look-ahead filter expects an ioredis instance.
  // When unavailable the engine still runs every filter (permanent cache miss).
  let ioRedisClient: IoRedis | null = null
  try {
    ioRedisClient = createIoRedisClient()
  } catch {
    console.warn("[inline-executor] ioredis unavailable, running without look-ahead cache")
  }

  // Per-run AbortController, wall-clock timeout (EXEC-04)
  const controller = new AbortController()
  const timeoutHandle = setTimeout(() => {
    controller.abort(new Error(`Workflow timed out after ${timeoutMinutes} minutes`))
  }, timeoutMinutes * 60 * 1000)

  // Poll Redis cancel key every 2s via Upstash REST (if available) so a cancel
  // can interrupt a long-running node mid-flight. The engine additionally
  // probes checkCancelled() once per node iteration.
  let cancelPollHandle: ReturnType<typeof setInterval> | null = null
  if (upstash) {
    cancelPollHandle = setInterval(async () => {
      try {
        const cancelled = await upstash.get(`cancel:${runId}`)
        if (cancelled && !controller.signal.aborted) {
          console.log(`[inline-executor] cancel key detected for run ${runId}, aborting`)
          controller.abort(new Error("Execution cancelled by user"))
        }
      } catch {
        // Redis read failure during polling is non-fatal
      }
    }, 2000)
  }

  const eventListKey = EVENT_LIST_KEY(runId)
  let eventListTtlSet = false

  // Transport adapter for the shared DAG engine.
  const ctx: DagRunnerContext = {
    logPrefix: "[inline-executor]",
    // Pushes events to the Upstash Redis List so the SSE stream route (running
    // in a separate Vercel function instance) can poll them via LRANGE. Also
    // calls the direct send() callback for legacy compatibility and the local
    // in-process bus in local inline mode. The engine stamps the monotonic
    // `_eventId` on `tagged` before calling this.
    // Never throws/rejects on delivery failure: fire-and-forget emit sites
    // (node:chunk) must not be able to surface an unhandled rejection.
    emit: async (event, tagged) => {
      console.log(`[inline-executor] event ${event.event} for run ${runId}`)
      try {
        send(event.event, tagged)
        if (localBus) {
          publishLocal(runId, event.event, tagged)
        }
      } catch (sendErr) {
        console.error(`[inline-executor] send failed for run ${runId}:`, sendErr)
      }
      if (upstash) {
        try {
          await upstash.rpush(eventListKey, JSON.stringify(tagged))
          if (!eventListTtlSet) {
            await upstash.expire(eventListKey, EVENT_LIST_TTL_SECONDS)
            eventListTtlSet = true
          }
        } catch (rpushErr) {
          console.error(`[inline-executor] RPUSH failed for run ${runId}:`, rpushErr)
        }
      }
    },
    // Per-node cancel probe via Upstash REST GET (works on Vercel serverless).
    checkCancelled: async () => {
      if (!upstash) return false
      try {
        const cancelled = await upstash.get(`cancel:${runId}`)
        return Boolean(cancelled)
      } catch {
        // Redis read failure during the probe is non-fatal
        return false
      }
    },
    controller,
    lookAheadRedis: ioRedisClient,
  }

  try {
    await runWorkflowDag(jobData, ctx)
  } finally {
    clearTimeout(timeoutHandle)
    if (cancelPollHandle) clearInterval(cancelPollHandle)
    if (ioRedisClient) {
      try { ioRedisClient.disconnect() } catch { /* non-fatal */ }
    }
    // Upstash REST client has no persistent connection to close
  }
}
