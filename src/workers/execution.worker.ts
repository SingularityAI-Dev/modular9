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
 * - For each edge with a filter instruction or downstream inputSchema, calls
 *   runLookAheadFilter() to reshape data before passing to the next node (Phase 4)
 * - Calls runAgentNode() for each node: loads skill, calls LLM (EXEC-03 partial)
 * - Publishes ExecutionEvent objects to Redis pub/sub channel run:{runId} (EXEC-02)
 * - Enforces wall-clock timeout via AbortController (EXEC-04)
 * - Checks token ceiling after each node (EXEC-04) — look-ahead tokens tracked separately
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
import { runLookAheadFilter } from "@/lib/execution/look-ahead-filter"
import type { LookAheadEdgeData } from "@/lib/execution/look-ahead-filter"
import { loadSkillContent } from "@/lib/plugins/registry"
import { checkTokenLimit } from "@/lib/execution/limits"
import { normalizeError } from "@/lib/execution/error-normalizer"
import type { ExecutionJobData, ExecutionEvent, NodeLog, EdgeFilterLog } from "@/types/execution"
import { CONNECTOR_PLUGIN_IDS, executeConnector, type ConnectorConfig } from "@/lib/execution/connector-executor"
import { retrieveKnowledgeContext, type KBRetrievalConfig } from "@/lib/knowledge-base/retriever"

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
// DAG topology helpers
// ---------------------------------------------------------------------------

/**
 * Returns all edges whose source matches the given node ID.
 * Used to find outgoing edges for look-ahead filter calls (fan-out support).
 */
function getOutgoingEdges(nodeId: string, edges: Edge[]): Edge[] {
  return edges.filter((e) => e.source === nodeId)
}

/**
 * Returns all edges whose target matches the given node ID.
 * Used to resolve which predecessor nodes feed input to this node.
 */
function getIncomingEdges(nodeId: string, edges: Edge[]): Edge[] {
  return edges.filter((e) => e.target === nodeId)
}

// ---------------------------------------------------------------------------
// BullMQ Worker
// ---------------------------------------------------------------------------

const worker = new Worker<ExecutionJobData>(
  "workflow-executions",
  async (job: Job<ExecutionJobData>) => {
    const { runId, userId, nodes, edges, tokenCeiling, timeoutMinutes, payload, jurisdiction } = job.data
    console.log(`[worker] processing job for run ${runId}`)

    // Each run gets its own Redis clients — isolated, no cross-run state (EXEC-05)
    const pubClient = createRedisClient()
    const cancelCheckClient = createRedisClient()

    // Publish helper — serialises event to Redis channel keyed by runId
    const publish = async (event: ExecutionEvent): Promise<void> => {
      console.log(`[worker] publish ${event.event} for run ${runId}`)
      await pubClient.publish(`run:${runId}`, JSON.stringify(event))
    }

    // Per-run AbortController — wall-clock timeout (EXEC-04)
    const controller = new AbortController()
    const timeoutHandle = setTimeout(() => {
      controller.abort(new Error(`Workflow timed out after ${timeoutMinutes} minutes`))
    }, timeoutMinutes * 60 * 1000)

    // Poll Redis cancel key every 2s — aborts the controller mid-LLM-call
    // so the user doesn't have to wait for a node to finish before stop takes effect
    const cancelPollHandle = setInterval(async () => {
      try {
        const cancelled = await cancelCheckClient.get(`cancel:${runId}`)
        if (cancelled && !controller.signal.aborted) {
          console.log(`[worker] cancel key detected for run ${runId}, aborting`)
          controller.abort(new Error("Execution cancelled by user"))
        }
      } catch {
        // Redis read failure during polling is non-fatal
      }
    }, 2000)

    // Running totals (reset per run — no shared state)
    const totalTokens = { prompt: 0, completion: 0 }

    // Look-ahead tokens tracked SEPARATELY — NOT fed to checkTokenLimit (Pitfall 7)
    // Node token ceiling governs node execution; look-ahead is per-edge utility cost
    const totalLookAheadTokens = { prompt: 0, completion: 0 }

    const nodeLogs: NodeLog[] = []
    const edgeFilterLogs: EdgeFilterLog[] = []

    // Phase 4: nodeOutputs Map replaces linear previousOutput (Pitfall 1 / fan-out support)
    // Maps nodeId → full output text from that node's LLM call
    const nodeOutputs = new Map<string, string>()

    // Phase 4: filteredInputs Map stores the look-ahead-filtered input for each node
    // Maps nodeId → input text after filtering (what the node actually receives)
    // Built by iterating outgoing edges after each node completes
    const filteredInputs = new Map<string, string>()

    // Type the edges array for React Flow operations
    const typedEdges = edges as Edge[]

    try {
      // Mark run as running in DB before any node execution
      await updateRunStatus(runId, "running")

      // Topological sort — deterministic execution order (EXEC-01, EXEC-06)
      const sortedNodes = topologicalSort(nodes as Node[], typedEdges)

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

        // -----------------------------------------------------------------
        // Skip trigger nodes — they are entry-point metadata, not executable
        // specialist nodes. Treat as pass-through: store the job payload
        // (or empty string for manual runs) as their output so downstream
        // specialist nodes receive it as input.
        // -----------------------------------------------------------------
        if (node.type === "trigger") {
          const triggerType = (node.data as { type?: string }).type ?? "trigger"
          const triggerName = `Trigger (${triggerType})`
          const triggerOutput = payload != null
          ? (typeof payload === "string" ? payload : JSON.stringify(payload))
          : ""

          nodeOutputs.set(node.id, triggerOutput)

          await publish({ event: "node:start", nodeId: node.id, nodeName: triggerName })
          await publish({
            event: "node:complete",
            nodeId: node.id,
            output: triggerOutput,
            tokens: { prompt: 0, completion: 0 },
            durationMs: 0,
          })

          nodeLogs.push({
            nodeId: node.id,
            nodeName: triggerName,
            status: "complete",
            input: null,
            output: triggerOutput,
            tokens: { prompt: 0, completion: 0 },
            durationMs: 0,
            error: null,
          })

          // Set downstream inputs directly (no look-ahead filter needed for triggers)
          const triggerOutEdges = getOutgoingEdges(node.id, typedEdges)
          for (const outEdge of triggerOutEdges) {
            filteredInputs.set(outEdge.target, triggerOutput)
          }

          continue
        }

        const nodeName = (node.data as { pluginName?: string }).pluginName ?? "Unknown"

        // Resolve this node's input:
        // - Root nodes (no incoming edges): use job payload (if any) or start prompt
        // - Non-root nodes: use look-ahead-filtered outputs from predecessor nodes
        const incomingEdges = getIncomingEdges(node.id, typedEdges)

        let nodeInput: string | null = null

        if (incomingEdges.length === 0) {
          // Root node: use the job payload from webhook/chat trigger (if present)
          // Fallback matches agent-runner's default prompt so nodeLog.input is never null
          nodeInput = payload != null
            ? (typeof payload === "string" ? payload : JSON.stringify(payload))
            : "You are the first node in the workflow. Begin by introducing your task and producing your initial output."
        } else if (incomingEdges.length === 1) {
          // Single predecessor — use its filtered output (or raw output if no filter)
          const inEdge = incomingEdges[0]!
          // filteredInputs is populated after each node's outgoing edges are processed
          // Fall back to raw nodeOutput if filter step hasn't populated it yet (shouldn't happen)
          nodeInput =
            filteredInputs.get(node.id) ??
            nodeOutputs.get(inEdge.source) ??
            null
        } else {
          // Join node: multiple predecessors — concatenate all filtered inputs with newline separator
          const parts: string[] = []
          for (const inEdge of incomingEdges) {
            const filteredForThisTarget = filteredInputs.get(node.id)
            const rawFromSource = nodeOutputs.get(inEdge.source)
            if (filteredForThisTarget != null) {
              parts.push(filteredForThisTarget)
            } else if (rawFromSource != null) {
              parts.push(rawFromSource)
            }
          }
          nodeInput = parts.length > 0 ? parts.join("\n\n") : null
        }

        // Notify monitor that this node is starting
        await publish({ event: "node:start", nodeId: node.id, nodeName })

        // ---- Zapier bridge: skip LLM, POST to webhook ----
        const nodePluginId = (node.data as { pluginId?: string }).pluginId
        if (nodePluginId === "zapier") {
          const zapierStart = Date.now()
          try {
            const zConfig = (node.data as { zapierConfig?: {
              webhookUrl?: string
              httpMethod?: string
              includeFullContext?: boolean
              customHeaders?: Record<string, string>
              timeoutSeconds?: number
            } }).zapierConfig

            const webhookUrl = zConfig?.webhookUrl
            if (!webhookUrl) throw new Error("Zapier webhook URL is not configured")

            const method = zConfig?.httpMethod === "GET" ? "GET" : "POST"
            const timeout = (zConfig?.timeoutSeconds ?? 30) * 1000

            const context: string[] = []
            if (zConfig?.includeFullContext) {
              for (const [, output] of nodeOutputs) {
                context.push(output)
              }
            }

            const bodyPayload = {
              vulpin_run_id: runId,
              vulpin_node_id: node.id,
              content: nodeInput ?? "",
              ...(zConfig?.includeFullContext ? { context } : {}),
            }

            const zapierRes = await fetch(webhookUrl, {
              method,
              headers: {
                "Content-Type": "application/json",
                ...(zConfig?.customHeaders ?? {}),
              },
              body: method === "POST" ? JSON.stringify(bodyPayload) : undefined,
              signal: AbortSignal.timeout(timeout),
            })

            if (!zapierRes.ok) {
              throw new Error(`Zapier webhook returned ${zapierRes.status} ${zapierRes.statusText}`)
            }

            const responseText = await zapierRes.text()
            const durationMs = Date.now() - zapierStart

            nodeOutputs.set(node.id, responseText)

            nodeLogs.push({
              nodeId: node.id,
              nodeName,
              status: "complete",
              input: nodeInput,
              output: responseText,
              tokens: { prompt: 0, completion: 0 },
              durationMs,
              error: null,
            })

            await publish({
              event: "node:complete",
              nodeId: node.id,
              output: responseText,
              tokens: { prompt: 0, completion: 0 },
              durationMs,
            })

            const zapierOutEdges = getOutgoingEdges(node.id, typedEdges)
            for (const outEdge of zapierOutEdges) {
              filteredInputs.set(outEdge.target, responseText)
            }

            continue
          } catch (zapierErr: any) {
            const durationMs = Date.now() - zapierStart
            const errMsg = zapierErr?.message ?? "Zapier webhook failed"
            console.error(`[worker] Zapier node ${node.id} failed:`, errMsg)

            nodeLogs.push({
              nodeId: node.id,
              nodeName,
              status: "error",
              input: nodeInput,
              output: null,
              tokens: { prompt: 0, completion: 0 },
              durationMs,
              error: errMsg,
            })

            await publish({ event: "node:error", nodeId: node.id, error: errMsg })

            if (controller.signal.aborted) break
            continue
          }
        }

        // ---- Connector bridge: skip LLM, call service API directly ----
        if ((CONNECTOR_PLUGIN_IDS as readonly string[]).includes(nodePluginId ?? "")) {
          const connectorStart = Date.now()
          try {
            const cConfig = (node.data as { connectorConfig?: ConnectorConfig }).connectorConfig
            if (!cConfig || !cConfig.action) throw new Error(`Connector config missing for ${nodePluginId}`)

            const connectorResult = await executeConnector(nodePluginId!, cConfig, nodeInput ?? "", controller.signal)
            const durationMs = Date.now() - connectorStart

            if (!connectorResult.success) throw new Error(connectorResult.raw)

            const responseText = typeof connectorResult.data === "string"
              ? connectorResult.data
              : JSON.stringify(connectorResult.data, null, 2)

            nodeOutputs.set(node.id, responseText)

            nodeLogs.push({
              nodeId: node.id,
              nodeName,
              status: "complete",
              input: nodeInput,
              output: responseText,
              tokens: { prompt: 0, completion: 0 },
              durationMs,
              error: null,
            })

            await publish({
              event: "node:complete",
              nodeId: node.id,
              output: responseText,
              tokens: { prompt: 0, completion: 0 },
              durationMs,
            })

            const connOutEdges = getOutgoingEdges(node.id, typedEdges)
            for (const outEdge of connOutEdges) {
              filteredInputs.set(outEdge.target, responseText)
            }

            continue
          } catch (connErr: any) {
            const durationMs = Date.now() - connectorStart
            const errMsg = connErr?.message ?? "Connector execution failed"
            console.error(`[worker] Connector node ${node.id} failed:`, errMsg)

            nodeLogs.push({
              nodeId: node.id,
              nodeName,
              status: "error",
              input: nodeInput,
              output: null,
              tokens: { prompt: 0, completion: 0 },
              durationMs,
              error: errMsg,
            })

            await publish({ event: "node:error", nodeId: node.id, error: errMsg })

            if (controller.signal.aborted) break
            continue
          }
        }

        // ---- Knowledge Base: skip LLM, run pgvector retrieval ----
        if (nodePluginId === "knowledge-base") {
          const kbStart = Date.now()
          try {
            const kbConfig = (node.data as { kbConfig?: KBRetrievalConfig }).kbConfig
            if (!kbConfig?.knowledgeBaseId) throw new Error("Knowledge base not configured")

            const result = await retrieveKnowledgeContext(userId, nodeInput ?? "", kbConfig)
            const durationMs = Date.now() - kbStart

            const responseText = result.contextBlock || "(No relevant knowledge found)"

            nodeOutputs.set(node.id, responseText)

            nodeLogs.push({
              nodeId: node.id,
              nodeName,
              status: "complete",
              input: nodeInput,
              output: responseText,
              tokens: { prompt: 0, completion: 0 },
              durationMs,
              error: null,
            })

            await publish({
              event: "node:complete",
              nodeId: node.id,
              output: responseText,
              tokens: { prompt: 0, completion: 0 },
              durationMs,
            })

            const kbOutEdges = getOutgoingEdges(node.id, typedEdges)
            for (const outEdge of kbOutEdges) {
              filteredInputs.set(outEdge.target, responseText)
            }

            continue
          } catch (kbErr: any) {
            const durationMs = Date.now() - kbStart
            const errMsg = kbErr?.message ?? "Knowledge base retrieval failed"
            console.error(`[worker] KB node ${node.id} failed:`, errMsg)

            nodeLogs.push({
              nodeId: node.id,
              nodeName,
              status: "error",
              input: nodeInput,
              output: null,
              tokens: { prompt: 0, completion: 0 },
              durationMs,
              error: errMsg,
            })

            await publish({ event: "node:error", nodeId: node.id, error: errMsg })

            if (controller.signal.aborted) break
            continue
          }
        }

        try {
          const result = await runAgentNode({
            node,
            previousOutput: nodeInput,
            userId,
            jurisdiction,
            signal: controller.signal,
            onEvent: publish,
          })

          // Store this node's output for use by downstream nodes (fan-out support)
          nodeOutputs.set(node.id, result.text)

          // Accumulate token usage (node tokens only — separate from look-ahead)
          totalTokens.prompt += result.usage.promptTokens
          totalTokens.completion += result.usage.completionTokens

          // Persist node log entry
          nodeLogs.push({
            nodeId: node.id,
            nodeName,
            status: "complete",
            input: nodeInput,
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

          // Token ceiling check after each node (EXEC-04)
          // Only node tokens count toward the ceiling — look-ahead tokens excluded (Pitfall 7)
          checkTokenLimit(
            totalTokens.prompt + totalTokens.completion,
            tokenCeiling
          )

          // Phase 4: Run look-ahead filter for each OUTGOING edge from this node
          // Each edge gets its own filter call (fan-out: independent filter per downstream node)
          // This must happen AFTER node completes so result.text is available
          const outgoingEdges = getOutgoingEdges(node.id, typedEdges)

          for (const outEdge of outgoingEdges) {
            // Check abort state before each filter call
            if (controller.signal.aborted) break

            const edgeData = (outEdge.data as LookAheadEdgeData | undefined)

            // Extract filter instruction — null if not configured or filter is disabled
            const filterInstruction =
              edgeData?.filterEnabled && edgeData?.filterInstruction
                ? edgeData.filterInstruction
                : null

            // Load downstream node's skill inputSchema for schema normalization (LOOK-05)
            let downstreamSchema: string | null = null
            const targetNode = sortedNodes.find((n) => n.id === outEdge.target)
            if (targetNode) {
              const targetData = targetNode.data as { pluginId?: string; selectedSkill?: string }
              if (targetData.pluginId && targetData.selectedSkill) {
                try {
                  const skill = await loadSkillContent(
                    targetData.pluginId,
                    targetData.selectedSkill
                  )
                  downstreamSchema = skill.inputSchema ?? null
                } catch {
                  // Skill load failure is non-fatal for filter — pass through raw if schema unavailable
                  downstreamSchema = null
                }
              }
            }

            // Run the look-ahead filter (or fast-path skip if no filter/schema)
            const filterResult = await runLookAheadFilter({
              edgeId: outEdge.id,
              sourceNodeId: node.id,
              targetNodeId: outEdge.target,
              upstreamOutput: result.text,
              filterInstruction,
              downstreamSchema,
              userId,
              redisClient: pubClient,
              onEvent: publish,
            })

            // Store filtered output as the target node's input
            // If multiple edges target the same node (join), last writer wins — join handling
            // happens in the nodeInput resolution block above via filteredInputs
            filteredInputs.set(outEdge.target, filterResult.filteredOutput)

            // Accumulate look-ahead tokens SEPARATELY (Pitfall 7)
            totalLookAheadTokens.prompt += filterResult.tokens.prompt
            totalLookAheadTokens.completion += filterResult.tokens.completion

            // Log edge filter activity alongside node logs
            if (filterInstruction || downstreamSchema) {
              edgeFilterLogs.push({
                edgeId: outEdge.id,
                sourceNodeId: node.id,
                targetNodeId: outEdge.target,
                rawInput: result.text,
                filteredOutput: filterResult.filteredOutput,
                tokens: filterResult.tokens,
                fromCache: filterResult.fromCache,
              })
            }
          }
        } catch (nodeErr) {
          // Normalize the error before surfacing it (MNTR-05)
          const errorMsg = normalizeError(nodeErr)

          nodeLogs.push({
            nodeId: node.id,
            nodeName,
            status: "error",
            input: nodeInput,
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
        lookAheadTokens: {
          prompt: totalLookAheadTokens.prompt,
          completion: totalLookAheadTokens.completion,
        },
      })
      await updateRunComplete(runId, totalTokens, nodeLogs)
    } catch (err) {
      // Top-level error handler: timeout, cancellation, node failure, or unexpected error
      const errorMsg = normalizeError(err)

      // Distinguish user cancellation from real errors
      const isCancelled =
        err instanceof Error && err.message.includes("cancelled by user")

      if (isCancelled) {
        console.log(`[worker] run ${runId} cancelled — publishing run:cancelled`)
        await publish({ event: "run:cancelled", runId })
        await db
          .update(executionHistory)
          .set({
            status: "cancelled",
            completedAt: new Date(),
            errorMessage: errorMsg,
            nodeLogs: nodeLogs as unknown as typeof executionHistory.$inferInsert["nodeLogs"],
          })
          .where(eq(executionHistory.id, runId))
      } else {
        await publish({ event: "run:error", runId, error: errorMsg })
        await updateRunError(runId, errorMsg, nodeLogs)
      }
    } finally {
      clearTimeout(timeoutHandle)
      clearInterval(cancelPollHandle)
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
// Worker heartbeat — written to Redis every 30 seconds
// The /api/health endpoint reads this key to determine if the worker is alive.
// ---------------------------------------------------------------------------

const HEARTBEAT_KEY = "vulpin:worker:heartbeat"
const HEARTBEAT_INTERVAL = 30_000

// Create a dedicated Redis client for heartbeat (not the BullMQ internal one)
const heartbeatClient = createRedisClient()

// Set heartbeat immediately on startup so /api/health passes from the first request
heartbeatClient.hset(HEARTBEAT_KEY, "last_seen", String(Date.now())).catch(() => {})

// Update heartbeat every 30 seconds to signal the worker is still alive
const heartbeatTimer = setInterval(() => {
  heartbeatClient.hset(HEARTBEAT_KEY, "last_seen", String(Date.now())).catch(() => {})
}, HEARTBEAT_INTERVAL)

// ---------------------------------------------------------------------------
// Graceful shutdown
// ---------------------------------------------------------------------------

process.on("SIGTERM", async () => {
  console.log("[worker] Received SIGTERM — shutting down gracefully")
  clearInterval(heartbeatTimer)
  await heartbeatClient.disconnect()
  await worker.close()
  process.exit(0)
})

process.on("SIGINT", async () => {
  console.log("[worker] Received SIGINT — shutting down gracefully")
  clearInterval(heartbeatTimer)
  await heartbeatClient.disconnect()
  await worker.close()
  process.exit(0)
})
