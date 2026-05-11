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

import { createServer } from "node:http"
import { Worker, UnrecoverableError, type Job } from "bullmq"
import { Redis } from "ioredis"
import { eq, and, isNull, sql } from "drizzle-orm"
import type { Node, Edge } from "@xyflow/react"

import { db } from "@/lib/db"
import { executionHistory, kbDocuments, knowledgeChunks } from "@/lib/db/schema"
import { topologicalSort } from "@/lib/execution/dag"
import { runAgentNode } from "@/lib/execution/agent-runner"
import { LogicMiddleware } from "@/lib/execution/logic-middleware"
import { runLookAheadFilter, resolveFilterModel } from "@/lib/execution/look-ahead-filter"
import type { LookAheadEdgeData } from "@/lib/execution/look-ahead-filter"
import { loadSkillContent } from "@/lib/plugins/registry"
import { checkTokenLimit } from "@/lib/execution/limits"
import { normalizeError } from "@/lib/execution/error-normalizer"
import { MissingCredentialError, CredentialDecryptionError } from "@/lib/execution/errors"
import type { ExecutionJobData, ExecutionEvent, NodeLog, EdgeFilterLog } from "@/types/execution"
import { CONNECTOR_PLUGIN_IDS, executeConnector, type ConnectorConfig } from "@/lib/execution/connector-executor"
import { retrieveKnowledgeContext, type KBRetrievalConfig } from "@/lib/knowledge-base/retriever"
import { ingestDocument } from "@/lib/knowledge-base/ingest"
import { DocumentExtractionError } from "@/lib/knowledge-base/extract/errors"
import { kbProgressChannel, KB_INGEST_QUEUE_NAME, type KBIngestJobData, type KBProgressEvent } from "@/types/kb-ingest"
import { summarizeRun } from "@/lib/execution/summarizer"
import type { LogicSpec } from "@logic-md/core"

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
  nodeLogs: NodeLog[],
  failedNodeId?: string | null
): Promise<void> {
  await db
    .update(executionHistory)
    .set({
      status: "error",
      completedAt: new Date(),
      errorMessage,
      nodeLogs: nodeLogs as unknown as typeof executionHistory.$inferInsert["nodeLogs"],
      ...(failedNodeId ? { failedNodeId } : {}),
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
    const { runId, userId, nodes, edges, tokenCeiling, timeoutMinutes, payload, jurisdiction, retryFromNodeId, cachedOutputs } = job.data
    console.log(`[worker] processing job for run ${runId}${retryFromNodeId ? ` (retry from ${retryFromNodeId})` : ''}`)

    // Instantiate LogicMiddleware once per run. The middleware holds the workflow-level
    // LogicSpec as the base layer for the three-layer merge cascade. Currently workflow-level
    // logic config is not part of ExecutionJobData (no canvas.logicConfig field yet), so we
    // pass undefined — the middleware degrades gracefully to per-plugin and per-node layers only.
    // When canvas-level logicConfig is added to ExecutionJobData in a future phase, update here.
    const canvasLogicConfig = (job.data as unknown as { logicConfig?: LogicSpec }).logicConfig
    const logicMiddleware = new LogicMiddleware(canvasLogicConfig)

    // Each run gets its own Redis clients — isolated, no cross-run state (EXEC-05)
    const pubClient = createRedisClient()
    const cancelCheckClient = createRedisClient()

    // Monotonic event ID counter — injected into every event payload as `_eventId`.
    // Shared transport-layer field used by SSE route (emits `id:` frames) and
    // the /events replay endpoint. Not part of ExecutionEvent type.
    let nextEventId = 0
    const eventListKey = `run:${runId}:events`
    let eventListTtlSet = false

    // Publish helper — serialises event to Redis channel keyed by runId
    // AND appends to the per-run events list (single source of truth for replay,
    // regardless of execution path). Pub/sub remains for low-latency fanout.
    const publish = async (event: ExecutionEvent): Promise<void> => {
      console.log(`[worker] publish ${event.event} for run ${runId}`)
      const eventId = nextEventId++
      const tagged = { ...(event as unknown as Record<string, unknown>), _eventId: eventId }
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
    }

    // Per-run AbortController — wall-clock timeout (EXEC-04)
    const controller = new AbortController()
    const timeoutHandle = setTimeout(() => {
      controller.abort(new Error(`Workflow timed out after ${timeoutMinutes} minutes`))
    }, timeoutMinutes * 60 * 1000)

    // Phase 25.1 Layer 3 — replace 2s cancel polling with Redis pub/sub.
    // cancelCheckClient is a dedicated ioredis client (see createRedisClient() above),
    // safe to put into subscriber mode. The cancel route PUBLISHes `cancel:${runId}`
    // when the user hits stop; the SET key is still written as a late-join fallback
    // but we no longer poll it.
    await cancelCheckClient.subscribe(`cancel:${runId}`)
    cancelCheckClient.on("message", (channel, _message) => {
      if (channel === `cancel:${runId}` && !controller.signal.aborted) {
        console.log(`[worker] cancel pubsub received for run ${runId}, aborting`)
        controller.abort(new Error("Execution cancelled by user"))
      }
    })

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

    // Phase 4: filteredInputs Map stores the look-ahead-filtered input for each edge
    // Maps edgeId → input text after filtering (what the target node receives via that edge)
    // Keyed by edge id so N parents writing to the same join node each get their own slot
    const filteredInputs = new Map<string, string>()

    // Type the edges array for React Flow operations
    const typedEdges = edges as Edge[]

    try {
      // Mark run as running in DB before any node execution
      await updateRunStatus(runId, "running")

      // Topological sort — deterministic execution order (EXEC-01, EXEC-06)
      const sortedNodes = topologicalSort(nodes as Node[], typedEdges)

      // Resolve the look-ahead filter model ONCE per run — the user's available
      // providers don't change mid-execution, so this avoids N redundant DB queries
      const filterModel = await resolveFilterModel(userId)

      for (const node of sortedNodes) {
        // Bail out immediately if the run was already aborted (timeout hit or pub/sub cancel)
        if (controller.signal.aborted) break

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

          const triggerInput = triggerOutput || null
          await publish({ event: "node:start", nodeId: node.id, nodeName: triggerName, input: triggerInput })
          await publish({
            event: "node:complete",
            nodeId: node.id,
            input: triggerInput,
            output: triggerOutput,
            tokens: { prompt: 0, completion: 0 },
            durationMs: 0,
          })

          nodeLogs.push({
            nodeId: node.id,
            nodeName: triggerName,
            status: "complete",
            input: triggerInput,
            output: triggerOutput,
            tokens: { prompt: 0, completion: 0 },
            durationMs: 0,
            error: null,
          })

          // Set downstream inputs directly (no look-ahead filter needed for triggers)
          const triggerOutEdges = getOutgoingEdges(node.id, typedEdges)
          for (const outEdge of triggerOutEdges) {
            filteredInputs.set(outEdge.id, triggerOutput)
          }

          continue
        }

        const nodeName = (node.data as { pluginName?: string }).pluginName ?? "Unknown"

        // -----------------------------------------------------------------
        // Phase 32: Retry — skip nodes that already completed in the
        // original run (their outputs are in cachedOutputs). We replay
        // them as instant node:start + node:complete so the monitor shows
        // them, but no LLM call is made.
        // -----------------------------------------------------------------
        if (retryFromNodeId && cachedOutputs && node.id !== retryFromNodeId) {
          const cached = cachedOutputs[node.id]
          if (cached !== undefined) {
            nodeOutputs.set(node.id, cached)
            await publish({ event: "node:start", nodeId: node.id, nodeName, input: null })
            await publish({
              event: "node:complete",
              nodeId: node.id,
              input: null,
              output: cached,
              tokens: { prompt: 0, completion: 0 },
              durationMs: 0,
            })
            nodeLogs.push({
              nodeId: node.id,
              nodeName,
              status: "complete",
              input: null,
              output: cached,
              tokens: { prompt: 0, completion: 0 },
              durationMs: 0,
              error: null,
            })
            // Set downstream inputs from cached output
            const cachedOutEdges = getOutgoingEdges(node.id, typedEdges)
            for (const outEdge of cachedOutEdges) {
              filteredInputs.set(outEdge.id, cached)
            }
            continue
          }
        }

        // -----------------------------------------------------------------
        // Phase 32: Pinned output — if the node has a pinnedOutput in its
        // canvas data, skip LLM execution entirely and use the pinned value.
        // The pin is stored in canvas node data via the UI.
        // -----------------------------------------------------------------
        const pinnedOutput = (node.data as { pinnedOutput?: string | null }).pinnedOutput
        if (pinnedOutput != null && pinnedOutput.length > 0) {
          console.log(`[worker] node ${node.id} has pinned output — skipping LLM`)
          nodeOutputs.set(node.id, pinnedOutput)

          const incomingEdges = getIncomingEdges(node.id, typedEdges)
          let pinnedNodeInput: string | null = null
          if (incomingEdges.length === 0) {
            pinnedNodeInput = payload != null
              ? (typeof payload === "string" ? payload : JSON.stringify(payload))
              : null
          } else if (incomingEdges.length === 1) {
            pinnedNodeInput = filteredInputs.get(incomingEdges[0]!.id) ?? nodeOutputs.get(incomingEdges[0]!.source) ?? null
          } else {
            const parts: string[] = []
            for (const inEdge of incomingEdges) {
              const fi = filteredInputs.get(inEdge.id)
              const ro = nodeOutputs.get(inEdge.source)
              if (fi != null) parts.push(fi)
              else if (ro != null) parts.push(ro)
            }
            pinnedNodeInput = parts.length > 0 ? parts.join("\n\n") : null
          }

          await publish({ event: "node:start", nodeId: node.id, nodeName, input: pinnedNodeInput })
          await publish({
            event: "node:complete",
            nodeId: node.id,
            input: pinnedNodeInput,
            output: pinnedOutput,
            tokens: { prompt: 0, completion: 0 },
            durationMs: 0,
          })
          nodeLogs.push({
            nodeId: node.id,
            nodeName,
            status: "complete",
            input: pinnedNodeInput,
            output: pinnedOutput,
            tokens: { prompt: 0, completion: 0 },
            durationMs: 0,
            error: null,
          })
          const pinnedOutEdges = getOutgoingEdges(node.id, typedEdges)
          for (const outEdge of pinnedOutEdges) {
            filteredInputs.set(outEdge.id, pinnedOutput)
          }
          continue
        }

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
            filteredInputs.get(inEdge.id) ??
            nodeOutputs.get(inEdge.source) ??
            null
        } else {
          // Join node: multiple predecessors — concatenate all filtered inputs with newline separator
          const parts: string[] = []
          for (const inEdge of incomingEdges) {
            const filteredForThisTarget = filteredInputs.get(inEdge.id)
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
        await publish({ event: "node:start", nodeId: node.id, nodeName, input: nodeInput })

        const nodePluginId = (node.data as { pluginId?: string }).pluginId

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
              input: nodeInput,
              output: responseText,
              tokens: { prompt: 0, completion: 0 },
              durationMs,
            })

            const connOutEdges = getOutgoingEdges(node.id, typedEdges)
            for (const outEdge of connOutEdges) {
              filteredInputs.set(outEdge.id, responseText)
            }

            continue
          } catch (connErr: any) {
            const durationMs = Date.now() - connectorStart
            const errMsg = connErr?.message || "Connector execution failed"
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

            // CONN-02: attribute failure to the connector node
            await db
              .update(executionHistory)
              .set({ failedNodeId: node.id })
              .where(eq(executionHistory.id, runId))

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

            // D-06: queryOverride takes precedence; empty/undefined falls back to nodeInput (pre-Phase-28 behavior).
            const query = kbConfig.queryOverride?.trim() || nodeInput || ''
            const result = await retrieveKnowledgeContext(userId, query, kbConfig)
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
              input: nodeInput,
              output: responseText,
              tokens: { prompt: 0, completion: 0 },
              durationMs,
            })

            const kbOutEdges = getOutgoingEdges(node.id, typedEdges)
            for (const outEdge of kbOutEdges) {
              filteredInputs.set(outEdge.id, responseText)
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
            logicMiddleware,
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
            input: nodeInput,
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

          // Phase 4: Run look-ahead filters for ALL outgoing edges concurrently.
          // Outgoing edges from one source always have distinct targets (React Flow
          // invariant), so parallel Map writes are safe — no key conflicts.
          const outgoingEdges = getOutgoingEdges(node.id, typedEdges)

          const filterResults = await Promise.all(
            outgoingEdges.map(async (outEdge) => {
              if (controller.signal.aborted) return null

              const edgeData = (outEdge.data as LookAheadEdgeData | undefined)
              const filterInstruction =
                edgeData?.filterEnabled && edgeData?.filterInstruction
                  ? edgeData.filterInstruction
                  : null

              // Gate schema normalization on filterEnabled so "disabled" truly
              // means "edge passes raw" — previously schema loading bypassed
              // the toggle and still invoked the filter LLM.
              let downstreamSchema: string | null = null
              if (edgeData?.filterEnabled) {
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
                      downstreamSchema = null
                    }
                  }
                }
              }

              const filterResult = await runLookAheadFilter({
                edgeId: outEdge.id,
                sourceNodeId: node.id,
                targetNodeId: outEdge.target,
                upstreamOutput: result.text,
                filterInstruction,
                downstreamSchema,
                userId,
                filterModel,
                redisClient: pubClient,
                onEvent: publish,
              })

              return { outEdge, filterResult, filterInstruction, downstreamSchema }
            })
          )

          // Process results synchronously — accumulate tokens and logs
          for (const entry of filterResults) {
            if (!entry) continue
            const { outEdge, filterResult, filterInstruction, downstreamSchema } = entry

            filteredInputs.set(outEdge.id, filterResult.filteredOutput)

            totalLookAheadTokens.prompt += filterResult.tokens.prompt
            totalLookAheadTokens.completion += filterResult.tokens.completion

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
          // Log the raw error FIRST so the Render console has the unredacted
          // diagnosis (stack trace, provider response body, etc.) — normalizeError
          // intentionally returns a safe user-facing string and throws away the
          // underlying detail, so without this we lose root cause on every
          // node failure.
          console.error(
            `[worker] node ${node.id} (${nodeName}) raw error:`,
            nodeErr instanceof Error ? (nodeErr.stack ?? nodeErr.message) : nodeErr
          )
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

          // Halt execution at the failed node (per architecture decision).
          // Re-throw the original error (not a new Error wrapping errorMsg) so the
          // run-level catch can call normalizeError on the original object, which
          // still carries status/provider fields needed for accurate error mapping.
          throw nodeErr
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

      // Phase 31 (WFS-03, WFS-04): Generate workflow-level summary.
      // Runs AFTER updateRunComplete so the run is already persisted as "complete" —
      // any failure here leaves summary=NULL but does NOT affect run status.
      // summarizeRun() catches all errors internally and returns null on failure.
      const summarizerResult = await summarizeRun({ runId, userId, nodeLogs })
      if (summarizerResult) {
        const generatedAt = new Date()
        const updated = await db
          .update(executionHistory)
          .set({
            summary: summarizerResult.summary,
            summaryGeneratedAt: generatedAt,
            summaryTokens: summarizerResult.tokens,
          })
          .where(and(eq(executionHistory.id, runId), isNull(executionHistory.summary)))
          .returning({ id: executionHistory.id })

        if (updated.length > 0) {
          await publish({
            event: "workflow:summary",
            runId,
            summary: summarizerResult.summary,
            generatedAt: generatedAt.toISOString(),
          })
        } else {
          console.log(`[worker] run ${runId} summary already present — skipped overwrite`)
        }
      }
      // summarizerResult === null: silent failure path (WFS-04). Summary stays NULL.
      // No publish, no DB write. The run is already "complete" — nothing else to do.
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
      // Phase 25.1 Layer 3 — clean up the pub/sub subscription before disconnecting.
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
 * pattern at L247-249). Do NOT reuse heartbeatClient — it is heartbeat-only.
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
      await db
        .delete(knowledgeChunks)
        .where(eq(knowledgeChunks.documentId, documentId))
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
    await db
      .update(kbDocuments)
      .set({ status: "processing" })
      .where(eq(kbDocuments.id, documentId))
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
    await db
      .update(kbDocuments)
      .set({
        status: "indexed",
        chunkCount: result.chunksAdded,
        indexedAt: new Date(),
      })
      .where(eq(kbDocuments.id, documentId))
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

/**
 * Terminal-failure handler: fires when BullMQ gives up on a job (either because
 * attempts=3 was exhausted OR because the handler threw UnrecoverableError).
 * Updates kb_documents.status='failed' and publishes the 'failed' event.
 */
kbIngestWorker.on("failed", async (job, err) => {
  const documentId = job?.data?.documentId
  const kbId = job?.data?.kbId
  const humanMessage = humanizeIngestError(err)

  console.error(
    `[kb-worker] Job ${job?.id ?? "<unknown>"} failed ` +
      `(attempts=${job?.attemptsMade ?? "?"}): ${humanMessage}`,
  )

  if (!documentId || !kbId) {
    // Defensive: malformed job data; nothing to update.
    return
  }

  try {
    await db
      .update(kbDocuments)
      .set({ status: "failed", errorMessage: humanMessage })
      .where(eq(kbDocuments.id, documentId))
  } catch (dbErr) {
    console.error(
      `[kb-worker] Failed to write failure state for documentId=${documentId}:`,
      dbErr instanceof Error ? dbErr.message : dbErr,
    )
  }

  await publishKBProgress(kbId, { type: "failed", documentId, error: humanMessage })
})

// ---------------------------------------------------------------------------
// Worker heartbeat — written to Redis every 60 seconds
// The /api/health endpoint reads this key to determine if the worker is alive.
// ---------------------------------------------------------------------------

const HEARTBEAT_KEY = "modular9:worker:heartbeat"
const HEARTBEAT_INTERVAL = 60_000  // Phase 25.1 Layer 5 — halve heartbeat command cost

// Create a dedicated Redis client for heartbeat (not the BullMQ internal one)
const heartbeatClient = createRedisClient()

// Set heartbeat immediately on startup so /api/health passes from the first request
heartbeatClient.hset(HEARTBEAT_KEY, "last_seen", String(Date.now())).catch(() => {})

// Phase 25.1 Task B — dev-only Redis command counter.
// Instruments the heartbeat client's `call` method to count every Redis command.
// MUST NOT run in production — the NODE_ENV guard is mandatory.
if (process.env.NODE_ENV !== 'production') {
  let cmdCount = 0
  const origCall = (heartbeatClient as any).call.bind(heartbeatClient)
  ;(heartbeatClient as any).call = (...args: any[]) => {
    cmdCount++
    return origCall(...args)
  }
  setInterval(() => {
    if (cmdCount > 0) {
      console.log(`[worker] Redis commands in last 60s: ${cmdCount}`)
      cmdCount = 0
    }
  }, 60000)
}

// Update heartbeat every 60 seconds to signal the worker is still alive
const heartbeatTimer = setInterval(() => {
  heartbeatClient.hset(HEARTBEAT_KEY, "last_seen", String(Date.now())).catch(() => {})
}, HEARTBEAT_INTERVAL)

// ---------------------------------------------------------------------------
// HTTP keepalive server — required by Render free-tier web services.
// Exposes GET /health returning 200 with heartbeat freshness info.
// Render "background workers" are paid-only, so we run as a web service and
// bind to PORT. Locally, PORT defaults to 3001 (doesn't collide with Next 3000).
// ---------------------------------------------------------------------------

const PORT = Number(process.env.PORT ?? 3001)

const httpServer = createServer(async (req, res) => {
  if (req.url === "/health" || req.url === "/") {
    let lastSeen: string | null = null
    try {
      lastSeen = await heartbeatClient.hget(HEARTBEAT_KEY, "last_seen")
    } catch {}
    const ageMs = lastSeen ? Date.now() - Number(lastSeen) : null
    const healthy = ageMs !== null && ageMs < 90_000
    res.writeHead(healthy ? 200 : 503, { "content-type": "application/json" })
    res.end(
      JSON.stringify({
        status: healthy ? "ok" : "degraded",
        heartbeatAgeMs: ageMs,
        service: "modular9-worker",
      })
    )
    return
  }
  res.writeHead(404).end()
})

httpServer.listen(PORT, () => {
  console.log(`[worker] HTTP keepalive server listening on :${PORT}`)
})

// ---------------------------------------------------------------------------
// Self-ping keepalive — prevents Render free-tier 15-min spin-down.
// RENDER_EXTERNAL_URL is injected automatically by Render for web services.
// Locally this is a no-op (env var unset).
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// Graceful shutdown
// ---------------------------------------------------------------------------

async function shutdown(signal: string): Promise<void> {
  console.log(`[worker] Received ${signal} — shutting down gracefully`)
  if (keepaliveTimer) clearInterval(keepaliveTimer)
  clearInterval(heartbeatTimer)
  await new Promise<void>((resolve) => httpServer.close(() => resolve()))
  await heartbeatClient.disconnect()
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
