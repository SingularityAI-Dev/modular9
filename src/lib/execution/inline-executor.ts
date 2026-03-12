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
  const { runId, userId, nodes, edges, tokenCeiling, timeoutMinutes, payload, jurisdiction } = jobData
  console.log(`[inline-executor] processing run ${runId}`)

  // Upstash REST client — used for event publishing (RPUSH) and cancel polling (GET).
  // This is the primary cross-instance communication channel on Vercel.
  const upstash = createUpstashClient()
  if (!upstash) {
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

  // Publish helper — pushes events to Upstash Redis List so the SSE stream
  // route (running in a separate Vercel function instance) can poll them
  // via LRANGE. Also calls the direct send() callback for legacy compatibility.
  const publish = async (event: ExecutionEvent): Promise<void> => {
    console.log(`[inline-executor] event ${event.event} for run ${runId}`)
    send(event.event, event)
    if (upstash) {
      try {
        const listKey = EVENT_LIST_KEY(runId)
        await upstash.rpush(listKey, JSON.stringify(event))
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
  const nodeOutputs = new Map<string, string>()
  const filteredInputs = new Map<string, string>()

  const typedEdges = edges as Edge[]

  try {
    // Mark run as running in DB
    await updateRunStatus(runId, "running")

    // Topological sort
    const sortedNodes = topologicalSort(nodes as Node[], typedEdges)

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

        const triggerOutEdges = getOutgoingEdges(node.id, typedEdges)
        for (const outEdge of triggerOutEdges) {
          filteredInputs.set(outEdge.target, triggerOutput)
        }

        continue
      }

      const nodeName = (node.data as { pluginName?: string }).pluginName ?? "Unknown"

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
          filteredInputs.get(node.id) ??
          nodeOutputs.get(inEdge.source) ??
          null
      } else {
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

      // Notify: node starting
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

          // Build context array if requested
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

          // Process outgoing edges (look-ahead filters)
          const zapierOutEdges = getOutgoingEdges(node.id, typedEdges)
          for (const outEdge of zapierOutEdges) {
            filteredInputs.set(outEdge.target, responseText)
          }

          continue
        } catch (zapierErr: any) {
          const durationMs = Date.now() - zapierStart
          const errMsg = zapierErr?.message ?? "Zapier webhook failed"
          console.error(`[inline-executor] Zapier node ${node.id} failed:`, errMsg)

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
        })

        nodeOutputs.set(node.id, result.text)

        totalTokens.prompt += result.usage.promptTokens
        totalTokens.completion += result.usage.completionTokens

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

        // Token ceiling check
        checkTokenLimit(
          totalTokens.prompt + totalTokens.completion,
          tokenCeiling
        )

        // Look-ahead filter for outgoing edges
        const outgoingEdges = getOutgoingEdges(node.id, typedEdges)

        for (const outEdge of outgoingEdges) {
          if (controller.signal.aborted) break

          const edgeData = (outEdge.data as LookAheadEdgeData | undefined)

          const filterInstruction =
            edgeData?.filterEnabled && edgeData?.filterInstruction
              ? edgeData.filterInstruction
              : null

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
                downstreamSchema = null
              }
            }
          }

          // Run look-ahead filter — requires an ioredis client for caching (GET/SET)
          // If ioredis is unavailable, skip the filter and pass through raw output
          if (ioRedisClient) {
            const filterResult = await runLookAheadFilter({
              edgeId: outEdge.id,
              sourceNodeId: node.id,
              targetNodeId: outEdge.target,
              upstreamOutput: result.text,
              filterInstruction,
              downstreamSchema,
              userId,
              redisClient: ioRedisClient,
              onEvent: publish,
            })

            filteredInputs.set(outEdge.target, filterResult.filteredOutput)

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
          } else {
            // No ioredis — pass through raw output without filtering
            filteredInputs.set(outEdge.target, result.text)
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
        throw new Error(errorMsg)
      }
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
