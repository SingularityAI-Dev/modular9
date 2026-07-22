/**
 * Inline workflow executor for serverless environments (Vercel).
 *
 * Replicates the BullMQ worker's DAG traversal logic but runs directly
 * inside an API route handler (via Next.js `after()`). Events are delivered
 * to the SSE stream route via Upstash Redis Lists (RPUSH/LRANGE) — the only
 * cross-instance communication channel that works on Vercel, where the
 * executor and SSE stream run in separate serverless function instances
 * with separate memory spaces.
 *
 * Event delivery pattern:
 * - Executor: RPUSH run:{runId}:events <JSON event> (this file)
 * - SSE stream: LRANGE run:{runId}:events {lastIndex} -1 every 500ms
 * - List auto-expires via EXPIRE with 300s TTL
 *
 * This module is used when no BullMQ worker process is available
 * (e.g. Vercel serverless deployment). The Docker/self-host deployment
 * continues to use the BullMQ worker (src/workers/execution.worker.ts).
 *
 * Key behaviors (mirrored from worker):
 * - Topological sort for DAG traversal (EXEC-01, EXEC-06)
 * - Trigger node skip with pass-through output
 * - Look-ahead filter between edges (Phase 4)
 * - Token ceiling enforcement (EXEC-04)
 * - Wall-clock timeout via AbortController (EXEC-04)
 * - Cancellation polling via Redis cancel key (GET — works on Upstash)
 * - Error normalization (MNTR-05)
 *
 * SERVER-SIDE ONLY — runs inside Next.js API route.
 */

import { Redis as IoRedis } from "ioredis"
import { Redis as UpstashRedis } from "@upstash/redis"
import { eq, and, isNull } from "drizzle-orm"
import type { Node, Edge } from "@xyflow/react"

import { db } from "@/lib/db"
import { executionHistory } from "@/lib/db/schema"
import { topologicalSort } from "@/lib/execution/dag"
import { runAgentNode } from "@/lib/execution/agent-runner"
import { LogicMiddleware } from "@/lib/execution/logic-middleware"
import { runLookAheadFilter, resolveFilterModel } from "@/lib/execution/look-ahead-filter"
import type { LookAheadEdgeData } from "@/lib/execution/look-ahead-filter"
import { loadSkillContent } from "@/lib/plugins/registry"
import { checkTokenLimit } from "@/lib/execution/limits"
import { normalizeError } from "@/lib/execution/error-normalizer"
import { applyEvidenceFilter, EVIDENCE_BOUND_PLUGIN_IDS } from "@/lib/execution/evidence-filter"
import type { ExecutionJobData, ExecutionEvent, NodeLog, EdgeFilterLog } from "@/types/execution"
import { CONNECTOR_PLUGIN_IDS, executeConnector, type ConnectorConfig } from "@/lib/execution/connector-executor"
import { retrieveKnowledgeContext, type KBRetrievalConfig } from "@/lib/knowledge-base/retriever"
import { isKnowledgeBaseEnabled } from "@/lib/feature-flags"
import { publishLocal, isLocalInlineMode } from "@/lib/execution/local-event-bus"
import { summarizeRun } from "@/lib/execution/summarizer"
import { resolveUtilityModelChain } from "@/lib/execution/model-resolver"
import type { LogicSpec } from "@logic-md/core"

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface InlineExecutorParams {
  jobData: ExecutionJobData
  /** SSE send callback — writes an event to the response stream */
  send: (event: string, data: unknown) => void
}

// ---------------------------------------------------------------------------
// Redis connection factories
// ---------------------------------------------------------------------------

/** ioredis client for look-ahead filter cache (GET/SET via TLS — works on Upstash) */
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
/** TTL for event list — auto-cleanup after 5 minutes */
const EVENT_LIST_TTL_SECONDS = 300

// ---------------------------------------------------------------------------
// Database helpers (same as worker)
// ---------------------------------------------------------------------------

async function updateRunStatus(runId: string, status: "running"): Promise<void> {
  await db
    .update(executionHistory)
    .set({
      status,
      startedAt: new Date(),
    })
    .where(eq(executionHistory.id, runId))
}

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
// DAG topology helpers (same as worker)
// ---------------------------------------------------------------------------

function getOutgoingEdges(nodeId: string, edges: Edge[]): Edge[] {
  return edges.filter((e) => e.source === nodeId)
}

function getIncomingEdges(nodeId: string, edges: Edge[]): Edge[] {
  return edges.filter((e) => e.target === nodeId)
}

// ---------------------------------------------------------------------------
// Inline executor
// ---------------------------------------------------------------------------

/**
 * Executes a workflow DAG inline (no BullMQ) and streams SSE events
 * directly through the provided send() callback.
 *
 * This function runs the full execution loop synchronously within the
 * request lifecycle. It mirrors the BullMQ worker logic exactly.
 *
 * @param params.jobData - The execution job data (same shape as BullMQ job)
 * @param params.send - SSE write callback: send(eventName, dataObject)
 */
export async function executeInline({ jobData, send }: InlineExecutorParams): Promise<void> {
  const { runId, userId, nodes, edges, tokenCeiling, timeoutMinutes, payload, jurisdiction, retryFromNodeId, cachedOutputs } = jobData
  console.log(`[inline-executor] processing run ${runId}`)

  // Instantiate LogicMiddleware once per run. The middleware holds the workflow-level
  // LogicSpec as the base layer for the three-layer merge cascade. Currently workflow-level
  // logic config is not part of ExecutionJobData (no canvas.logicConfig field yet), so we
  // pass undefined — the middleware degrades gracefully to per-plugin and per-node layers only.
  // When canvas-level logicConfig is added to ExecutionJobData in a future phase, update here.
  const canvasLogicConfig = (jobData as unknown as { logicConfig?: LogicSpec }).logicConfig
  const logicMiddleware = new LogicMiddleware(canvasLogicConfig)

  // Upstash REST client — used for event publishing (RPUSH) and cancel polling (GET).
  // This is the primary cross-instance communication channel on Vercel.
  const upstash = createUpstashClient()
  const localBus = isLocalInlineMode()
  if (!upstash && !localBus) {
    console.error("[inline-executor] Upstash REST client unavailable — cannot publish events")
  }

  // ioredis client — used for look-ahead filter cache (GET/SET via TLS).
  // Kept separate because the look-ahead filter expects an ioredis instance.
  let ioRedisClient: IoRedis | null = null
  try {
    ioRedisClient = createIoRedisClient()
  } catch {
    console.warn("[inline-executor] ioredis unavailable — running without look-ahead cache")
  }

  // Monotonic event ID counter — injected into every event payload as `_eventId`.
  // This is a transport-layer field consumed by the SSE route to emit `id:` SSE
  // frames and by the /events replay endpoint. It is NOT part of the ExecutionEvent
  // union type; the client strips/ignores it when dispatching.
  let nextEventId = 0

  // Publish helper — pushes events to Upstash Redis List so the SSE stream
  // route (running in a separate Vercel function instance) can poll them
  // via LRANGE. Also calls the direct send() callback for legacy compatibility.
  const publish = async (event: ExecutionEvent): Promise<void> => {
    console.log(`[inline-executor] event ${event.event} for run ${runId}`)
    // Tag event with monotonic ID before sending/persisting. Guarantees
    // stable ordering for Last-Event-ID replay even if RPUSH is racy.
    const eventId = nextEventId++
    const tagged = { ...(event as unknown as Record<string, unknown>), _eventId: eventId }
    send(event.event, tagged)
    if (localBus) {
      publishLocal(runId, event.event, tagged)
    }
    if (upstash) {
      try {
        const listKey = EVENT_LIST_KEY(runId)
        await upstash.rpush(listKey, JSON.stringify(tagged))
        // Refresh TTL on every push so the list lives long enough for the SSE
        // stream to drain it, then auto-cleans
        await upstash.expire(listKey, EVENT_LIST_TTL_SECONDS)
      } catch (rpushErr) {
        console.error(`[inline-executor] RPUSH failed for run ${runId}:`, rpushErr)
      }
    }
  }

  // Per-run AbortController — wall-clock timeout (EXEC-04)
  const controller = new AbortController()
  const timeoutHandle = setTimeout(() => {
    controller.abort(new Error(`Workflow timed out after ${timeoutMinutes} minutes`))
  }, timeoutMinutes * 60 * 1000)

  // Poll Redis cancel key every 2s via Upstash REST (if available)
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

  // Running totals
  const totalTokens = { prompt: 0, completion: 0 }
  const totalLookAheadTokens = { prompt: 0, completion: 0 }
  const nodeLogs: NodeLog[] = []
  const edgeFilterLogs: EdgeFilterLog[] = []

  // Phase 4: nodeOutputs and filteredInputs maps (same as worker)
  // filteredInputs is keyed by edge id so N parents writing to the same join node each get their own slot
  const nodeOutputs = new Map<string, string>()
  const filteredInputs = new Map<string, string>()

  const typedEdges = edges as Edge[]

  try {
    // Mark run as running in DB
    await updateRunStatus(runId, "running")

    // Topological sort
    const sortedNodes = topologicalSort(nodes as Node[], typedEdges)

    // Resolve the look-ahead filter model once per run
    const filterModel = await resolveFilterModel(userId)

    for (const node of sortedNodes) {
      if (controller.signal.aborted) break

      // Poll Redis for cancellation via Upstash REST
      if (upstash) {
        try {
          const cancelled = await upstash.get(`cancel:${runId}`)
          if (cancelled) {
            controller.abort(new Error("Execution cancelled by user"))
            break
          }
        } catch {
          // Non-fatal
        }
      }

      // Skip trigger nodes — pass-through
      if (node.type === "trigger") {
        const triggerType = (node.data as { type?: string }).type ?? "trigger"
        const triggerName = `Trigger (${triggerType})`
        // Resolve trigger output: use string payload directly, stringify objects for backward compat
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
      // them, but no LLM call is made. Mirrors execution.worker.ts.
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
          // Set downstream inputs from cached output (keyed by edge id)
          const cachedOutEdges = getOutgoingEdges(node.id, typedEdges)
          for (const outEdge of cachedOutEdges) {
            filteredInputs.set(outEdge.id, cached)
          }
          continue
        }
      }

      // -----------------------------------------------------------------
      // Phase 32: Pinned output. If the node has a pinnedOutput in its
      // canvas data, skip LLM execution entirely and use the pinned value.
      // The pin is stored in canvas node data via the UI. Mirrors
      // execution.worker.ts.
      // -----------------------------------------------------------------
      const pinnedOutput = (node.data as { pinnedOutput?: string | null }).pinnedOutput
      if (pinnedOutput != null && pinnedOutput.length > 0) {
        console.log(`[inline-executor] node ${node.id} has pinned output, skipping LLM`)
        nodeOutputs.set(node.id, pinnedOutput)

        const pinnedIncomingEdges = getIncomingEdges(node.id, typedEdges)
        let pinnedNodeInput: string | null = null
        if (pinnedIncomingEdges.length === 0) {
          pinnedNodeInput = payload != null
            ? (typeof payload === "string" ? payload : JSON.stringify(payload))
            : null
        } else if (pinnedIncomingEdges.length === 1) {
          pinnedNodeInput = filteredInputs.get(pinnedIncomingEdges[0]!.id) ?? nodeOutputs.get(pinnedIncomingEdges[0]!.source) ?? null
        } else {
          const parts: string[] = []
          for (const inEdge of pinnedIncomingEdges) {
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
        // Keyed by edge id, never by target node id (multi-parent fan-in fix, commit 58aba60)
        const pinnedOutEdges = getOutgoingEdges(node.id, typedEdges)
        for (const outEdge of pinnedOutEdges) {
          filteredInputs.set(outEdge.id, pinnedOutput)
        }
        continue
      }

      // Resolve node input
      const incomingEdges = getIncomingEdges(node.id, typedEdges)
      let nodeInput: string | null = null

      if (incomingEdges.length === 0) {
        nodeInput = payload != null
          ? (typeof payload === "string" ? payload : JSON.stringify(payload))
          : "You are the first node in the workflow. Begin by introducing your task and producing your initial output."
      } else if (incomingEdges.length === 1) {
        const inEdge = incomingEdges[0]!
        nodeInput =
          filteredInputs.get(inEdge.id) ??
          nodeOutputs.get(inEdge.source) ??
          null
      } else {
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

      // Notify: node starting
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
          console.error(`[inline-executor] Connector node ${node.id} failed:`, errMsg)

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
        if (!isKnowledgeBaseEnabled()) {
          console.error("[inline-executor] KB_FEATURE_DISABLED — node failed:", { nodeId: node.id, userId })
          throw new Error("Knowledge Base feature is disabled. Contact your administrator or run this workflow with ENABLE_KNOWLEDGE_BASE=true.")
        }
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
          console.error(`[inline-executor] KB node ${node.id} failed:`, errMsg)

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

        // Evidence verification for security scanners — deterministically drop
        // findings whose quoted citation is not present verbatim in this node's
        // upstream input, so downstream synthesis only sees verified findings.
        let outputText = result.text
        if (EVIDENCE_BOUND_PLUGIN_IDS.has(nodePluginId ?? "")) {
          const verified = applyEvidenceFilter(result.text, nodeInput)
          outputText = verified.text
          if (verified.dropped > 0) {
            console.warn(`[inline-executor] evidence-filter dropped ${verified.dropped} unverified finding(s) on node ${node.id}`)
          }
        }

        nodeOutputs.set(node.id, outputText)

        totalTokens.prompt += result.usage.promptTokens
        totalTokens.completion += result.usage.completionTokens

        nodeLogs.push({
          nodeId: node.id,
          nodeName,
          status: "complete",
          input: nodeInput,
          output: outputText,
          tokens: {
            prompt: result.usage.promptTokens,
            completion: result.usage.completionTokens,
          },
          durationMs: result.durationMs,
          error: null,
        })

        await publish({
          event: "node:complete",
          nodeId: node.id,
          input: nodeInput,
          output: outputText,
          tokens: {
            prompt: result.usage.promptTokens,
            completion: result.usage.completionTokens,
          },
          durationMs: result.durationMs,
        })

        // Token ceiling check
        checkTokenLimit(
          totalTokens.prompt + totalTokens.completion,
          tokenCeiling
        )

        // Look-ahead filters for ALL outgoing edges concurrently
        const outgoingEdges = getOutgoingEdges(node.id, typedEdges)

        if (ioRedisClient) {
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
                upstreamOutput: outputText,
                filterInstruction,
                downstreamSchema,
                userId,
                filterModel,
                redisClient: ioRedisClient,
                onEvent: publish,
              })

              return { outEdge, filterResult, filterInstruction, downstreamSchema }
            })
          )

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
                rawInput: outputText,
                filteredOutput: filterResult.filteredOutput,
                tokens: filterResult.tokens,
                fromCache: filterResult.fromCache,
              })
            }
          }
        } else {
          // No ioredis — pass through raw output without filtering
          for (const outEdge of outgoingEdges) {
            filteredInputs.set(outEdge.id, outputText)
          }
        }
      } catch (nodeErr) {
        console.error(`[inline-executor] node error on ${node.id}:`, nodeErr)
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

        await publish({ event: "node:error", nodeId: node.id, error: errorMsg })
        throw nodeErr
      }
    }

    // The loop exits via `break` on abort without throwing, so an aborted run
    // (cancel or wall-clock timeout between nodes) would otherwise fall through
    // and be recorded as complete, clobbering the cancelled/timeout status.
    if (controller.signal.aborted) {
      throw controller.signal.reason ?? new Error("Execution aborted")
    }

    // All nodes completed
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
    // Runs AFTER updateRunComplete so the run is already persisted as "complete";
    // any failure here leaves summary=NULL but does NOT affect run status.
    // summarizeRun() catches all errors internally and returns null on failure;
    // resolveUtilityModelChain() never throws (degrades to the no-keys default).
    const summarizerModels = await resolveUtilityModelChain(userId)
    const summarizerResult = await summarizeRun({ runId, userId, nodeLogs, models: summarizerModels })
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
        console.log(`[inline-executor] run ${runId} summary already present, skipped overwrite`)
      }
    }
    // summarizerResult === null: silent failure path (WFS-04). Summary stays NULL.
    // No publish, no DB write. The run is already "complete"; nothing else to do.
  } catch (err) {
    console.error(`[inline-executor] run error for ${runId}:`, err)
    const errorMsg = normalizeError(err)
    const isCancelled =
      err instanceof Error && err.message.includes("cancelled by user")

    if (isCancelled) {
      console.log(`[inline-executor] run ${runId} cancelled`)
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
    if (cancelPollHandle) clearInterval(cancelPollHandle)
    if (ioRedisClient) {
      try { ioRedisClient.disconnect() } catch { /* non-fatal */ }
    }
    // Upstash REST client has no persistent connection to close
  }
}
