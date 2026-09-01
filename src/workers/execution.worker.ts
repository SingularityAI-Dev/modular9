/**
 * BullMQ execution worker: standalone Node.js process.
 *
 * This file runs OUTSIDE of Next.js as a separate long-lived process:
 *   npm run worker:dev   (dev with file watching)
 *   npm run worker       (production)
 *
 * Responsibilities (transport layer only; the DAG orchestration itself lives
 * in the shared engine at src/lib/execution/dag-runner.ts):
 * - Picks up jobs from the 'workflow-executions' BullMQ queue
 * - Publishes ExecutionEvent objects to Redis pub/sub channel run:{runId} (EXEC-02)
 *   and appends them to the run:{runId}:events list for replay
 * - Enforces wall-clock timeout via AbortController (EXEC-04)
 * - Subscribes to cancel:{runId} pub/sub for push cancellation and probes the
 *   cancel:{runId} key per node via the engine's checkCancelled() hook
 * - Each run gets its own AbortController and ioredis clients (EXEC-05 isolation)
 * - Runs the kb-ingest worker, HTTP health server, keepalive, and shutdown handlers
 *
 * Path aliases (@/) are resolved by tsx using the tsconfig.json paths config.
 */

import { createServer } from "node:http"
import { Worker, UnrecoverableError, type Job } from "bullmq"
import { Redis } from "ioredis"
import { eq } from "drizzle-orm"

import { withUserScope } from "@/lib/db/scoped"
import { kbDocuments, knowledgeChunks } from "@/lib/db/schema"
import { runWorkflowDag, type DagRunnerContext } from "@/lib/execution/dag-runner"
import { MissingCredentialError, CredentialDecryptionError } from "@/lib/execution/errors"
import type { ExecutionJobData } from "@/types/execution"
import { ingestDocument } from "@/lib/knowledge-base/ingest"
import { DocumentExtractionError } from "@/lib/knowledge-base/extract/errors"
import { kbProgressChannel, KB_INGEST_QUEUE_NAME, type KBIngestJobData, type KBProgressEvent } from "@/types/kb-ingest"

// ---------------------------------------------------------------------------
// Redis connection factory
// ---------------------------------------------------------------------------

/**
 * Returns a parsed Redis connection config from REDIS_URL or env vars.
 * Used for BullMQ Worker connection (accepts host/port object, not ioredis instance
 * — passing an ioredis instance causes type conflicts because BullMQ bundles its own
 * internal ioredis version that is incompatible with the standalone ioredis package).
 */
type RedisConnectionConfig = {
  host: string
  port: number
  username?: string
  password?: string
  tls?: Record<string, never>
  family?: 0
  // Phase 25.1 Layer 2 — reconnect hardening
  enableOfflineQueue?: boolean
  retryStrategy?: (times: number) => number
  maxRetriesPerRequest?: number | null
}

function getRedisConnectionConfig(): RedisConnectionConfig {
  const url = process.env.REDIS_URL
  if (url) {
    try {
      const parsed = new URL(url)
      const isTls = parsed.protocol === "rediss:"
      return {
        host: parsed.hostname || "localhost",
        port: Number(parsed.port) || (isTls ? 6380 : 6379),
        username: parsed.username || undefined,
        password: parsed.password ? decodeURIComponent(parsed.password) : undefined,
        ...(isTls ? { tls: {} as Record<string, never> } : {}),
        family: 0 as const,
        // Phase 25.1 Layer 2 — reconnect hardening
        maxRetriesPerRequest: null,
        enableOfflineQueue: false,
        retryStrategy: (times: number) => Math.min(times * 1000, 60000),
      }
    } catch {
      // Fall through to defaults if URL is malformed
    }
  }
  return {
    host: process.env.REDIS_HOST ?? "localhost",
    port: Number(process.env.REDIS_PORT ?? 6379),
    // Phase 25.1 Layer 2 — reconnect hardening
    maxRetriesPerRequest: null,
    enableOfflineQueue: false,
    retryStrategy: (times: number) => Math.min(times * 1000, 60000),
  }
}

/**
 * Creates a new ioredis client from REDIS_URL (or localhost fallback).
 * Used for pub/sub and cancel key polling — separate from BullMQ's internal connection.
 * For rediss:// URLs, ioredis handles TLS + auth natively from the URL string.
 */
function createRedisClient(): Redis {
  const url = process.env.REDIS_URL
  if (url) {
    return new Redis(url, {
      maxRetriesPerRequest: null,
      family: 0,
      // Phase 25.1 Layer 2 — reconnect hardening (pub/sub client keeps offline
      // queue enabled — ioredis default — so publishes buffer during transient
      // disconnects instead of throwing "Stream isn't writeable")
      retryStrategy: (times: number) => Math.min(times * 1000, 60000),
    })
  }
  return new Redis({
    host: process.env.REDIS_HOST ?? "localhost",
    port: Number(process.env.REDIS_PORT ?? 6379),
    maxRetriesPerRequest: null,
    // Phase 25.1 Layer 2 — reconnect hardening (pub/sub client keeps offline
    // queue enabled — ioredis default — so publishes buffer during transient
    // disconnects instead of throwing "Stream isn't writeable")
    retryStrategy: (times: number) => Math.min(times * 1000, 60000),
  })
}

/**
 * Print a redacted version of the Redis connection target for deployment sanity checks.
 */
function logRedisTarget(): void {
  const url = process.env.REDIS_URL
  if (url) {
    try {
      const parsed = new URL(url)
      const tlsTag = parsed.protocol === "rediss:" ? " (tls)" : ""
      const port = parsed.port || (parsed.protocol === "rediss:" ? "6380" : "6379")
      console.log(`[worker] Redis target: ${parsed.hostname}:${port}${tlsTag}`)
    } catch {
      console.log("[worker] Redis target: <malformed REDIS_URL>")
    }
  } else {
    const host = process.env.REDIS_HOST ?? "localhost"
    const port = process.env.REDIS_PORT ?? "6379"
    console.log(`[worker] Redis target: ${host}:${port} (local)`)
  }
}

// ---------------------------------------------------------------------------
// BullMQ Worker
// ---------------------------------------------------------------------------

const worker = new Worker<ExecutionJobData>(
  "workflow-executions",
  async (job: Job<ExecutionJobData>) => {
    const { runId, timeoutMinutes, retryFromNodeId } = job.data
    console.log(`[worker] processing job for run ${runId}${retryFromNodeId ? ` (retry from ${retryFromNodeId})` : ''}`)

    // Each run gets its own Redis clients: isolated, no cross-run state (EXEC-05)
    const pubClient = createRedisClient()
    const cancelCheckClient = createRedisClient()

    const eventListKey = `run:${runId}:events`
    let eventListTtlSet = false

    // Per-run AbortController: wall-clock timeout (EXEC-04)
    const controller = new AbortController()
    const timeoutHandle = setTimeout(() => {
      controller.abort(new Error(`Workflow timed out after ${timeoutMinutes} minutes`))
    }, timeoutMinutes * 60 * 1000)

    // Phase 25.1 Layer 3: push cancellation via Redis pub/sub.
    // cancelCheckClient is a dedicated ioredis client (see createRedisClient() above),
    // safe to put into subscriber mode. The cancel route PUBLISHes `cancel:${runId}`
    // when the user hits stop. The SET key is still written by the route and is
    // probed per node via the engine's checkCancelled() hook below, which also
    // catches cancels issued while the job sat queued (lost-cancel-before-pickup).
    await cancelCheckClient.subscribe(`cancel:${runId}`)
    cancelCheckClient.on("message", (channel, _message) => {
      if (channel === `cancel:${runId}` && !controller.signal.aborted) {
        console.log(`[worker] cancel pubsub received for run ${runId}, aborting`)
        controller.abort(new Error("Execution cancelled by user"))
      }
    })

    // Transport adapter for the shared DAG engine.
    const ctx: DagRunnerContext = {
      logPrefix: "[worker]",
      // Serialise event to the Redis channel keyed by runId AND append to the
      // per-run events list (single source of truth for replay, regardless of
      // execution path). Pub/sub remains for low-latency fanout. The engine
      // stamps the monotonic `_eventId` on `tagged` before calling this.
      // NEVER rejects: every failure is caught and logged here, so fire-and-forget
      // emit sites in the engine/agent-runner (node:chunk) cannot produce an
      // unhandled rejection that terminates the worker process mid-stream.
      emit: async (event, tagged) => {
        try {
          console.log(`[worker] publish ${event.event} for run ${runId}`)
          const serialized = JSON.stringify(tagged)
          await pubClient.publish(`run:${runId}`, serialized)
          try {
            await pubClient.rpush(eventListKey, serialized)
            if (!eventListTtlSet) {
              await pubClient.expire(eventListKey, 3600)
              eventListTtlSet = true
            }
          } catch (listErr) {
            console.error(`[worker] RPUSH events list failed for run ${runId}:`, listErr)
          }
        } catch (emitErr) {
          console.error(`[worker] emit ${event.event} failed for run ${runId}:`, emitErr)
        }
      },
      // Per-node cancel probe: GET the cancel:{runId} key. The cancel route SETs
      // it before publishing, so a cancel issued before job pickup is seen at the
      // first node iteration instead of being lost.
      checkCancelled: async () => {
        try {
          const cancelled = await pubClient.get(`cancel:${runId}`)
          return Boolean(cancelled)
        } catch {
          // Redis read failure during the probe is non-fatal
          return false
        }
      },
      controller,
      // pubClient doubles as the look-ahead filter cache client (GET/SET)
      lookAheadRedis: pubClient,
    }

    try {
      await runWorkflowDag(job.data, ctx)
    } finally {
      clearTimeout(timeoutHandle)
      // Phase 25.1 Layer 3: clean up the pub/sub subscription before disconnecting.
      // Wrapped so a failing unsubscribe (e.g. already-disconnected) does not prevent disconnect().
      try {
        await cancelCheckClient.unsubscribe(`cancel:${runId}`)
      } catch (unsubErr) {
        console.warn(`[worker] cancel unsubscribe failed for run ${runId}:`, unsubErr)
      }
      await pubClient.disconnect()
      await cancelCheckClient.disconnect()
    }
  },
  {
    // BullMQ Worker accepts a host/port connection config (not an ioredis instance)
    // — passing an ioredis instance causes type conflicts with BullMQ's bundled ioredis
    connection: getRedisConnectionConfig(),
    // LLM calls are I/O-bound — high concurrency is safe
    concurrency: 5,
    // Phase 25.1 Layer 1 — idle polling tune (Upstash command-burn hotfix)
    stalledInterval: 300000,        // ms — was default 30000 (10x reduction)
    maxStalledCount: 1,             // accept 1 stall before failing job
    drainDelay: 60,                 // SECONDS, not ms — was default 5 (12x reduction)
    lockDuration: 120000,           // ms — 2min, covers our longest-running nodes
    removeOnComplete: { count: 100 },
    removeOnFail: { count: 50 },
  }
)

// ---------------------------------------------------------------------------
// Startup log
// ---------------------------------------------------------------------------

logRedisTarget()
console.log("[worker] Execution worker started, waiting for jobs...")

// Surface Redis/BullMQ connection failures (bad Upstash URL, TLS mismatch,
// expired password) — without this listener, BullMQ silently swallows errors
// and the worker appears idle while jobs pile up in Vercel.
worker.on("error", (err) => {
  console.error("[worker] BullMQ worker error:", err instanceof Error ? err.message : err)
})
worker.on("failed", (job, err) => {
  console.error(`[worker] Job ${job?.id ?? "<unknown>"} failed:`, err instanceof Error ? err.message : err)
})

// ---------------------------------------------------------------------------
// Phase 26: kb-ingest Worker
// Second Worker instance for document ingestion jobs (KB-QUEUE-01).
// Shares this process + HTTP health server + Redis connection config.
// Concurrency 3 (lower than workflow-executions' 5) — ingestDocument() loads
// pdf-parse + mammoth and makes NIM calls; memory-intensive on Render free tier.
// ---------------------------------------------------------------------------

/**
 * Helper: publish a KBProgressEvent to the kb:<kbId>:progress channel.
 * Uses a short-lived ioredis client per call (matches existing per-run pubClient
 * pattern at L247-249).
 */
export async function publishKBProgress(kbId: string, event: KBProgressEvent): Promise<void> {
  const pub = createRedisClient()
  try {
    const channel = kbProgressChannel(kbId)
    const listKey = `kb:${kbId}:events`
    const serialized = JSON.stringify(event)

    // Existing pub/sub path — feeds self-host SSE consumer (ioredis SUBSCRIBE)
    await pub.publish(channel, serialized)

    // NEW (D-20): RPUSH+EXPIRE feeds the Vercel SSE consumer (Upstash LRANGE polling)
    // Non-fatal: if RPUSH fails, pub/sub still works for self-host path.
    try {
      await pub.rpush(listKey, serialized)
      await pub.expire(listKey, 600)
    } catch (listErr) {
      console.error(
        `[kb-worker] RPUSH events list failed for kb=${kbId} event=${event.type}:`,
        listErr instanceof Error ? listErr.message : listErr,
      )
    }
  } catch (err) {
    console.error(
      `[kb-worker] publishKBProgress failed for kb=${kbId} event=${event.type}:`,
      err instanceof Error ? err.message : err,
    )
    // Do NOT rethrow — publish failures must not kill the ingest.
    // DB is the source of truth; pub/sub is a convenience for the Phase 27 SSE layer.
  } finally {
    try {
      await pub.quit()
    } catch {
      pub.disconnect()
    }
  }
}

/**
 * Human-readable error message mapping — wraps Phase 25 engine errors.
 * Avoids leaking raw stack traces to the user-facing error_message column.
 */
function humanizeIngestError(err: unknown): string {
  if (err instanceof MissingCredentialError) {
    return "NVIDIA API key missing — add one under Settings → Credentials to enable document ingestion."
  }
  if (err instanceof CredentialDecryptionError) {
    return "Credential decryption failed — the server encryption key may have rotated. Re-save your NVIDIA API key."
  }
  if (err instanceof DocumentExtractionError) {
    return `Could not extract text from document: ${err.message}`
  }
  if (err instanceof Error) {
    if (err.message.includes("not found or not owned by user")) {
      return "Knowledge base no longer exists or is not owned by you."
    }
    if (err.message.includes("NIM API error 429")) {
      return "NVIDIA rate limit exceeded — retrying automatically."
    }
    return err.message
  }
  return "Unknown ingest error"
}

/**
 * Classify errors: terminal (no retry) vs transient (retry).
 * Terminal errors are re-thrown as UnrecoverableError so BullMQ skips remaining attempts.
 */
function isTerminalIngestError(err: unknown): boolean {
  if (err instanceof MissingCredentialError) return true
  if (err instanceof CredentialDecryptionError) return true
  if (err instanceof DocumentExtractionError) return true
  if (err instanceof Error && err.message.includes("not found or not owned by user")) return true
  return false
}

const kbIngestWorker = new Worker<KBIngestJobData>(
  KB_INGEST_QUEUE_NAME,
  async (job: Job<KBIngestJobData>) => {
    const { documentId, kbId, userId, sourceRef, buffer: bufferB64, mimeType } = job.data

    // ---- Idempotency guard (RESEARCH Priority 5) ----
    // ingestDocument() is NOT idempotent: it does a blind INSERT + additive
    // counter increments with no ON CONFLICT. If attempt N-1 committed its tx
    // but crashed before updating kb_documents.status='indexed', attempt N
    // would double-insert chunks. Pre-delete chunks for this (kbId, sourceRef)
    // tuple on any retry attempt. On attempt 0 this is a no-op (nothing exists yet).
    if (job.attemptsMade > 0) {
      console.log(
        `[kb-worker] Retry attempt ${job.attemptsMade} for documentId=${documentId} — clearing partial chunks`,
      )
      // Per Phase 27 D-05: chunks now carry document_id FK. Delete scoped by docId
      // is correct, idempotent, and avoids fragile JSON metadata string matching.
      await withUserScope(userId, (tx) =>
        tx.delete(knowledgeChunks).where(eq(knowledgeChunks.documentId, documentId))
      )
      // Note: we do NOT decrement knowledge_bases.chunkCount/documentCount here.
      // If the previous attempt's tx committed, counters were incremented; now we
      // increment again on success. The result is counters inflated by the number
      // of crash-recovery cycles. An audit endpoint (deferred to v1.6) can reconcile.
      // This is an explicit tradeoff — avoiding it requires modifying ingestDocument()
      // which is the Phase 25 boundary (KB-Q-D19).
    }

    // ---- Publish 'queued' event on first attempt ----
    // Per RESEARCH Open Question #3, queued is published worker-side (not from
    // enqueueIngest) so the Next.js API layer does not need an ioredis client.
    if (job.attemptsMade === 0) {
      await publishKBProgress(kbId, { type: "queued", documentId, sourceRef })
    }

    // ---- UAT test hook (Phase 26) ----
    // Forces a single transient failure on attempt 0 so the Phase 26 UAT
    // driver can exercise the retry budget. Attempt 1 falls through to the
    // real ingestDocument call. Activates ONLY when BOTH
    // KB_UAT_TRANSIENT_MODE=true AND sourceRef contains the sentinel marker.
    // Production traffic never sees this branch.
    //
    // Single retry (vs 2) keeps real-NIM load on the success attempt low so
    // the test isn't contaminated by NIM rate limiting on the success leg.
    if (
      process.env.KB_UAT_TRANSIENT_MODE === "true" &&
      sourceRef.includes("__UAT_FORCE_TRANSIENT_FAIL__") &&
      job.attemptsMade < 1
    ) {
      throw new Error(
        `NIM API error 429: simulated transient failure (UAT attempt ${job.attemptsMade + 1}/3)`,
      )
    }

    // ---- Transition to 'processing' ----
    await withUserScope(userId, (tx) =>
      tx.update(kbDocuments).set({ status: "processing" }).where(eq(kbDocuments.id, documentId))
    )
    await publishKBProgress(kbId, { type: "processing", documentId })

    // ---- Decode buffer + call Phase 25 engine ----
    const buffer = Buffer.from(bufferB64, "base64")

    let result: { chunksAdded: number }
    try {
      result = await ingestDocument({ kbId, userId, sourceRef, buffer, mimeType, documentId })
    } catch (err) {
      if (isTerminalIngestError(err)) {
        // Skip remaining retries — throw UnrecoverableError so BullMQ moves job
        // straight to 'failed' state. The kbIngestWorker.on('failed', ...) listener
        // below will handle the DB update + Redis publish.
        throw new UnrecoverableError(humanizeIngestError(err))
      }
      // Transient — rethrow as-is. BullMQ retries up to attempts=3 with
      // exponential backoff (configured in Plan 26-02's getIngestQueue()).
      throw err
    }

    // ---- Success: transition to 'indexed' ----
    await withUserScope(userId, (tx) =>
      tx
        .update(kbDocuments)
        .set({
          status: "indexed",
          chunkCount: result.chunksAdded,
          indexedAt: new Date(),
        })
        .where(eq(kbDocuments.id, documentId))
    )
    await publishKBProgress(kbId, {
      type: "indexed",
      documentId,
      chunkCount: result.chunksAdded,
    })
  },
  {
    connection: getRedisConnectionConfig(),
    concurrency: 3, // lower than workflow-executions' 5 — see RESEARCH Open Question #4
    stalledInterval: 300000,
    maxStalledCount: 1,
    drainDelay: 60,
    lockDuration: 120000,
    removeOnComplete: { count: 100 },
    removeOnFail: { count: 50 },
  },
)

kbIngestWorker.on("error", (err) => {
  console.error(
    "[kb-worker] BullMQ worker error:",
    err instanceof Error ? err.message : err,
  )
})

/** Isolated so the "failed" listener below stays under the complexity gate. */
async function markDocumentFailed(
  userId: string,
  documentId: string,
  humanMessage: string,
): Promise<void> {
  try {
    await withUserScope(userId, (tx) =>
      tx
        .update(kbDocuments)
        .set({ status: "failed", errorMessage: humanMessage })
        .where(eq(kbDocuments.id, documentId))
    )
  } catch (dbErr) {
    console.error(
      `[kb-worker] Failed to write failure state for documentId=${documentId}:`,
      dbErr instanceof Error ? dbErr.message : dbErr,
    )
  }
}

/**
 * Terminal-failure handler: fires when BullMQ gives up on a job (either because
 * attempts=3 was exhausted OR because the handler threw UnrecoverableError).
 * Updates kb_documents.status='failed' and publishes the 'failed' event.
 */
kbIngestWorker.on("failed", async (job, err) => {
  const documentId = job?.data?.documentId
  const kbId = job?.data?.kbId
  const userId = job?.data?.userId
  const humanMessage = humanizeIngestError(err)

  console.error(
    `[kb-worker] Job ${job?.id ?? "<unknown>"} failed ` +
      `(attempts=${job?.attemptsMade ?? "?"}): ${humanMessage}`,
  )

  if (!documentId || !kbId || !userId) {
    // Defensive: malformed job data; nothing to update.
    return
  }

  await markDocumentFailed(userId, documentId, humanMessage)
  await publishKBProgress(kbId, { type: "failed", documentId, error: humanMessage })
})

// ---------------------------------------------------------------------------
// HTTP keepalive server — required by Render free-tier web services.
// Exposes GET /health returning 200 from HTTP responsiveness alone.
// If the Node process were dead, the request would fail at TCP — so a
// successful response is sufficient evidence the worker is alive.
// Render "background workers" are paid-only, so we run as a web service and
// bind to PORT. Locally, PORT defaults to 3001 (doesn't collide with Next 3000).
// ---------------------------------------------------------------------------

const PORT = Number(process.env.PORT ?? 3001)

const httpServer = createServer((req, res) => {
  if (req.url === "/health" || req.url === "/") {
    res.writeHead(200, { "content-type": "application/json" })
    res.end(JSON.stringify({ status: "ok", service: "modular9-worker" }))
    return
  }
  res.writeHead(404).end()
})

// ---------------------------------------------------------------------------
// Runtime-only side effects: HTTP server, keepalive, and signal handlers.
// Guarded so that importing this module in Vitest (for `publishKBProgress`
// testability) does not bind a port or install process-level handlers.
// ---------------------------------------------------------------------------

if (!process.env.VITEST) {
  httpServer.listen(PORT, () => {
    console.log(`[worker] HTTP keepalive server listening on :${PORT}`)
  })

  // Self-ping keepalive — prevents Render free-tier 15-min spin-down.
  // RENDER_EXTERNAL_URL is injected automatically by Render for web services.
  // Locally this is a no-op (env var unset).
  const KEEPALIVE_INTERVAL_MS = 10 * 60 * 1000
  const externalUrl = process.env.RENDER_EXTERNAL_URL
  const keepaliveTimer: NodeJS.Timeout | null = externalUrl
    ? setInterval(() => {
        fetch(`${externalUrl}/health`)
          .then((r) => console.log(`[worker] keepalive ping ${r.status}`))
          .catch((e: unknown) => {
            const msg = e instanceof Error ? e.message : String(e)
            console.warn(`[worker] keepalive ping failed:`, msg)
          })
      }, KEEPALIVE_INTERVAL_MS)
    : null

  // Graceful shutdown
  async function shutdown(signal: string): Promise<void> {
    console.log(`[worker] Received ${signal} — shutting down gracefully`)
    if (keepaliveTimer) clearInterval(keepaliveTimer)
    await new Promise<void>((resolve) => httpServer.close(() => resolve()))
    await worker.close()
    await kbIngestWorker.close()  // Phase 26: close kb-ingest worker alongside main worker
    process.exit(0)
  }

  process.on("SIGTERM", () => {
    void shutdown("SIGTERM")
  })

  process.on("SIGINT", () => {
    void shutdown("SIGINT")
  })
}
