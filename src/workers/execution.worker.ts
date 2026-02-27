/**
 * BullMQ execution worker — standalone Node.js process.
 *
 * This file runs OUTSIDE of Next.js as a separate long-lived process:
 *   npm run worker:dev   (dev with file watching)
 *   npm run worker       (production)
 *
 * Responsibilities:
 * - Picks up jobs from the 'workflow-executions' BullMQ queue
 * - Traverses the workflow DAG in topological sort order (EXEC-01, EXEC-06)
 * - Calls runAgentNode() for each node: loads skill, calls LLM (EXEC-03 partial)
 * - Publishes ExecutionEvent objects to Redis pub/sub channel run:{runId} (EXEC-02)
 * - Enforces wall-clock timeout via AbortController (EXEC-04)
 * - Checks token ceiling after each node (EXEC-04)
 * - Polls cancel:{runId} Redis key for user-initiated cancellation
 * - Each run gets its own AbortController and ioredis clients (EXEC-05 isolation)
 * - Updates executionHistory status in PostgreSQL on start, complete, and error
 *
 * Path aliases (@/) are resolved by tsx using the tsconfig.json paths config.
 */

import { Worker, type Job } from "bullmq"
import { Redis } from "ioredis"
import { eq } from "drizzle-orm"
import type { Node, Edge } from "@xyflow/react"

import { db } from "@/lib/db"
import { executionHistory } from "@/lib/db/schema"
import { topologicalSort } from "@/lib/execution/dag"
import { runAgentNode } from "@/lib/execution/agent-runner"
import { checkTokenLimit } from "@/lib/execution/limits"
import { normalizeError } from "@/lib/execution/error-normalizer"
import type { ExecutionJobData, ExecutionEvent, NodeLog } from "@/types/execution"

// ---------------------------------------------------------------------------
// Redis connection factory
// ---------------------------------------------------------------------------

/**
 * Returns a parsed Redis connection config from REDIS_URL or env vars.
 * Used for BullMQ Worker connection (accepts host/port object, not ioredis instance
 * — passing an ioredis instance causes type conflicts because BullMQ bundles its own
 * internal ioredis version that is incompatible with the standalone ioredis package).
 */
function getRedisConnectionConfig(): { host: string; port: number } {
  const url = process.env.REDIS_URL
  if (url) {
    try {
      const parsed = new URL(url)
      return {
        host: parsed.hostname || "localhost",
        port: Number(parsed.port) || 6379,
      }
    } catch {
      // Fall through to defaults if URL is malformed
    }
  }
  return {
    host: process.env.REDIS_HOST ?? "localhost",
    port: Number(process.env.REDIS_PORT ?? 6379),
  }
}

/**
 * Creates a new ioredis client from REDIS_URL (or localhost fallback).
 * Used for pub/sub and cancel key polling — separate from BullMQ's internal connection.
 */
function createRedisClient(): Redis {
  const url = process.env.REDIS_URL
  if (url) {
    return new Redis(url, { maxRetriesPerRequest: null })
  }
  return new Redis({
    host: process.env.REDIS_HOST ?? "localhost",
    port: Number(process.env.REDIS_PORT ?? 6379),
    maxRetriesPerRequest: null,
  })
}

// ---------------------------------------------------------------------------
// Database helpers
// ---------------------------------------------------------------------------

/**
 * Sets the run status to 'running' and records the start timestamp.
 * Called at the beginning of each job before any node execution.
 */
async function updateRunStatus(runId: string, status: "running"): Promise<void> {
  await db
    .update(executionHistory)
    .set({
      status,
      startedAt: new Date(),
    })
    .where(eq(executionHistory.id, runId))
}

/**
 * Marks a run as complete — sets status, completedAt, total tokens, and node logs.
 */
async function updateRunComplete(
  runId: string,
  totalTokens: { prompt: number; completion: number },
  nodeLogs: NodeLog[]
): Promise<void> {
  await db
    .update(executionHistory)
    .set({
      status: "complete",
      completedAt: new Date(),
      tokenUsed: totalTokens.prompt + totalTokens.completion,
      nodeLogs: nodeLogs as unknown as typeof executionHistory.$inferInsert["nodeLogs"],
    })
    .where(eq(executionHistory.id, runId))
}

/**
 * Marks a run as errored — sets status, completedAt, error message, and partial node logs.
 */
async function updateRunError(
  runId: string,
  errorMessage: string,
  nodeLogs: NodeLog[]
): Promise<void> {
  await db
    .update(executionHistory)
    .set({
      status: "error",
      completedAt: new Date(),
      errorMessage,
      nodeLogs: nodeLogs as unknown as typeof executionHistory.$inferInsert["nodeLogs"],
    })
    .where(eq(executionHistory.id, runId))
}

// ---------------------------------------------------------------------------
// BullMQ Worker
// ---------------------------------------------------------------------------

const worker = new Worker<ExecutionJobData>(
  "workflow-executions",
  async (job: Job<ExecutionJobData>) => {
    const { runId, userId, nodes, edges, tokenCeiling, timeoutMinutes } = job.data

    // Each run gets its own Redis clients — isolated, no cross-run state (EXEC-05)
    const pubClient = createRedisClient()
    const cancelCheckClient = createRedisClient()

    // Publish helper — serialises event to Redis channel keyed by runId
    const publish = async (event: ExecutionEvent): Promise<void> => {
      await pubClient.publish(`run:${runId}`, JSON.stringify(event))
    }

    // Per-run AbortController — wall-clock timeout (EXEC-04)
    const controller = new AbortController()
    const timeoutHandle = setTimeout(() => {
      controller.abort(new Error(`Workflow timed out after ${timeoutMinutes} minutes`))
    }, timeoutMinutes * 60 * 1000)

    // Running totals (reset per run — no shared state)
    const totalTokens = { prompt: 0, completion: 0 }
    const nodeLogs: NodeLog[] = []

    try {
      // Mark run as running in DB before any node execution
      await updateRunStatus(runId, "running")

      // Topological sort — deterministic execution order (EXEC-01, EXEC-06)
      const sortedNodes = topologicalSort(nodes as Node[], edges as Edge[])

      let previousOutput: string | null = null

      for (const node of sortedNodes) {
        // Bail out immediately if the run was already aborted (timeout hit)
        if (controller.signal.aborted) break

        // Poll Redis for user-initiated cancellation (EXEC-05)
        // POST /api/executions/[runId]/cancel sets this key
        const cancelled = await cancelCheckClient.get(`cancel:${runId}`)
        if (cancelled) {
          controller.abort(new Error("Execution cancelled by user"))
          break
        }

        const nodeName = (node.data as { pluginName?: string }).pluginName ?? "Unknown"

        // Notify monitor that this node is starting
        await publish({ event: "node:start", nodeId: node.id, nodeName })

        try {
          const result = await runAgentNode({
            node,
            previousOutput,
            userId,
            signal: controller.signal,
            onEvent: publish,
          })

          // Accumulate token usage
          totalTokens.prompt += result.usage.promptTokens
          totalTokens.completion += result.usage.completionTokens

          // Persist node log entry
          nodeLogs.push({
            nodeId: node.id,
            nodeName,
            status: "complete",
            input: previousOutput,
            output: result.text,
            tokens: {
              prompt: result.usage.promptTokens,
              completion: result.usage.completionTokens,
            },
            durationMs: result.durationMs,
            error: null,
          })

          // Notify monitor that this node completed
          await publish({
            event: "node:complete",
            nodeId: node.id,
            output: result.text,
            tokens: {
              prompt: result.usage.promptTokens,
              completion: result.usage.completionTokens,
            },
            durationMs: result.durationMs,
          })

          // Pass this node's output to the next node in the DAG
          previousOutput = result.text

          // Token ceiling check after each node (EXEC-04)
          // Throws TokenLimitExceededError if ceiling reached — caught below
          checkTokenLimit(
            totalTokens.prompt + totalTokens.completion,
            tokenCeiling
          )
        } catch (nodeErr) {
          // Normalize the error before surfacing it (MNTR-05)
          const errorMsg = normalizeError(nodeErr)

          nodeLogs.push({
            nodeId: node.id,
            nodeName,
            status: "error",
            input: previousOutput,
            output: null,
            tokens: { prompt: 0, completion: 0 },
            durationMs: 0,
            error: errorMsg,
          })

          // Notify monitor of the node error
          await publish({ event: "node:error", nodeId: node.id, error: errorMsg })

          // Halt execution at the failed node (per architecture decision)
          throw new Error(errorMsg)
        }
      }

      // All nodes completed — publish run:complete and persist
      await publish({
        event: "run:complete",
        runId,
        totalTokens: {
          prompt: totalTokens.prompt,
          completion: totalTokens.completion,
        },
      })
      await updateRunComplete(runId, totalTokens, nodeLogs)
    } catch (err) {
      // Top-level error handler: timeout, cancellation, node failure, or unexpected error
      const errorMsg = normalizeError(err)
      await publish({ event: "run:error", runId, error: errorMsg })
      await updateRunError(runId, errorMsg, nodeLogs)
    } finally {
      clearTimeout(timeoutHandle)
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
    removeOnComplete: { count: 100 },
    removeOnFail: { count: 50 },
  }
)

// ---------------------------------------------------------------------------
// Startup log
// ---------------------------------------------------------------------------

console.log("[worker] Execution worker started, waiting for jobs...")

// ---------------------------------------------------------------------------
// Graceful shutdown
// ---------------------------------------------------------------------------

process.on("SIGTERM", async () => {
  console.log("[worker] Received SIGTERM — shutting down gracefully")
  await worker.close()
  process.exit(0)
})

process.on("SIGINT", async () => {
  console.log("[worker] Received SIGINT — shutting down gracefully")
  await worker.close()
  process.exit(0)
})
