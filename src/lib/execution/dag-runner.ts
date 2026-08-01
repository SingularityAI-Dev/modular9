/**
 * Shared DAG execution engine for workflow runs.
 *
 * This is the transport-agnostic orchestration spine used by BOTH executors:
 * - src/workers/execution.worker.ts (BullMQ worker process, Redis pub/sub events)
 * - src/lib/execution/inline-executor.ts (serverless inline path, SSE + Upstash)
 *
 * The engine owns everything the two executors used to duplicate:
 * - Topological sort and deterministic DAG traversal (EXEC-01, EXEC-06)
 * - Per-node dispatch: trigger passthrough, cached-output replay (Phase 32),
 *   pinned output (Phase 32), connector bridge, knowledge-base retrieval,
 *   and the agent (LLM) branch
 * - filteredInputs keyed BY EDGE ID, never by target node id (commit 58aba60:
 *   keying by target id silently discards N-1 parents' filtered content on fan-in)
 * - Look-ahead edge filtering for ALL outgoing edges (Phase 4). Filtering always
 *   runs regardless of cache availability; a missing Redis cache client only
 *   means every filter call is a cache miss.
 * - Unified per-node cancel probe via ctx.checkCancelled() (closes the
 *   lost-cancel-before-pickup gap: a cancel issued while a job sat queued is
 *   seen at the first node iteration)
 * - Token accounting and per-node ceiling checks (EXEC-04); look-ahead tokens
 *   tracked separately and NOT counted toward the ceiling (Pitfall 7)
 * - Run status persistence (running / complete / error / cancelled)
 * - The post-loop terminal block: aborted check, run:complete publish, and
 *   workflow summary generation (Phase 31, WFS-03/WFS-04)
 * - The catch block's cancelled-vs-error classification
 *
 * The transports own: event delivery (Redis pub/sub + RPUSH vs SSE send +
 * Upstash RPUSH), the AbortController wiring (wall-clock timeout, pub/sub
 * cancel listener, poll intervals), and client lifecycle/cleanup.
 *
 * SERVER-SIDE ONLY. Never import from UI code.
 */

import { eq, and, isNull } from "drizzle-orm"
import type { Node, Edge } from "@xyflow/react"
import type { Redis as IoRedisClient } from "ioredis"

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
import { DEFAULT_NODE_FAILURE_POLICY } from "@/lib/execution/node-failure-policy"
import { isKnowledgeBaseEnabled } from "@/lib/feature-flags"
import { summarizeRun } from "@/lib/execution/summarizer"
import { resolveUtilityModelChain } from "@/lib/execution/model-resolver"
import type { LogicSpec } from "@logic-md/core"
import { getErrorMessage } from "@/lib/error-message"

// ---------------------------------------------------------------------------
// Context interface
// ---------------------------------------------------------------------------

/**
 * Transport adapter contract. Each executor builds one of these around its own
 * event channel, cancel mechanism, and Redis clients, then hands the DAG to
 * runWorkflowDag().
 */
export interface DagRunnerContext {
  /** Log prefix for console output, e.g. "[worker]" or "[inline-executor]". */
  logPrefix: string
  /**
   * Event sink. The engine stamps every event with a monotonic `_eventId`
   * transport field (consumed by the SSE route for `id:` frames and by the
   * /events replay endpoint) and passes both the typed event and the tagged
   * payload. Implementations must not throw on delivery failure of the
   * secondary channel (log and continue), matching prior executor behavior.
   */
  emit(event: ExecutionEvent, tagged: Record<string, unknown>): Promise<void>
  /**
   * Transport cancel probe, called once per node iteration BEFORE the node
   * executes. Return true if the user requested cancellation (e.g. the
   * cancel:{runId} Redis key is set). Must never throw; return false on
   * probe failure.
   */
  checkCancelled(): Promise<boolean>
  /**
   * Run-level AbortController. The transport wires the wall-clock timeout and
   * any push-based cancel listeners onto it; the engine aborts it when
   * checkCancelled() reports a user cancellation and reads its signal
   * between and during nodes.
   */
  controller: AbortController
  /**
   * ioredis client for the look-ahead filter content-hash cache. null means
   * no cache is available; filtering still runs, every call is a cache miss.
   */
  lookAheadRedis: IoRedisClient | null
}

/**
 * No-op cache stand-in used when the transport has no ioredis client.
 * runLookAheadFilter only calls get() and set() on the client, so a permanent
 * cache miss keeps filtering fully functional without a Redis connection.
 */
const NOOP_FILTER_CACHE = {
  get: async (): Promise<string | null> => null,
  set: async (): Promise<"OK"> => "OK",
} as unknown as IoRedisClient

// ---------------------------------------------------------------------------
// Database helpers
// ---------------------------------------------------------------------------

/**
 * Sets the run status to 'running' and records the start timestamp.
 * Called at the beginning of each run before any node execution.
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

/** Marks a run as complete: sets status, completedAt, total tokens, and node logs. */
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

/** Marks a run as errored: sets status, completedAt, error message, and partial node logs. */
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

/** Marks a run as cancelled: sets status, completedAt, error message, and partial node logs. */
async function updateRunCancelled(
  runId: string,
  errorMessage: string,
  nodeLogs: NodeLog[]
): Promise<void> {
  await db
    .update(executionHistory)
    .set({
      status: "cancelled",
      completedAt: new Date(),
      errorMessage,
      nodeLogs: nodeLogs as unknown as typeof executionHistory.$inferInsert["nodeLogs"],
    })
    .where(eq(executionHistory.id, runId))
}

// ---------------------------------------------------------------------------
// DAG topology helpers
// ---------------------------------------------------------------------------

/** Returns all edges whose source matches the given node ID (fan-out support). */
function getOutgoingEdges(nodeId: string, edges: Edge[]): Edge[] {
  return edges.filter((e) => e.source === nodeId)
}

/** Returns all edges whose target matches the given node ID (fan-in support). */
function getIncomingEdges(nodeId: string, edges: Edge[]): Edge[] {
  return edges.filter((e) => e.target === nodeId)
}

/**
 * Records a non-agent node failure identically for every node type: one error
 * NodeLog, one node:error event, and failedNodeId attribution on the run.
 *
 * Both the connector branch and the knowledge-base branch call this, so the two
 * cannot drift apart the way they did before (connector halted with
 * attribution, KB silently continued with none). What the caller does next is
 * the policy decision; this only records.
 */
async function recordNodeFailure(args: {
  runId: string
  nodeId: string
  nodeName: string
  input: string | null
  errMsg: string
  durationMs: number
  nodeLogs: NodeLog[]
  publish: (event: ExecutionEvent) => Promise<void>
}): Promise<void> {
  const { runId, nodeId, nodeName, input, errMsg, durationMs, nodeLogs, publish } = args

  nodeLogs.push({
    nodeId,
    nodeName,
    status: "error",
    input,
    output: null,
    tokens: { prompt: 0, completion: 0 },
    durationMs,
    error: errMsg,
  })

  await publish({ event: "node:error", nodeId, error: errMsg })

  // CONN-02: attribute the failure to the node that caused it. The run-level
  // catch's updateRunError does not touch this column, so it survives.
  await db.update(executionHistory).set({ failedNodeId: nodeId }).where(eq(executionHistory.id, runId))
}

// ---------------------------------------------------------------------------
// Engine
// ---------------------------------------------------------------------------

/**
 * Executes a workflow DAG to completion (or error/cancellation) and persists
 * the terminal run state. Never throws: all failures are normalized, published
 * via ctx.emit, and written to executionHistory, matching the prior behavior
 * of both executors. The caller is responsible for transport cleanup
 * (timeouts, intervals, Redis client disconnects) in its own finally block.
 */
export async function runWorkflowDag(jobData: ExecutionJobData, ctx: DagRunnerContext): Promise<void> {
  const { runId, userId, nodes, edges, tokenCeiling, payload, jurisdiction, retryFromNodeId, cachedOutputs } = jobData
  const { logPrefix, controller } = ctx

  // Instantiate LogicMiddleware once per run. The middleware holds the workflow-level
  // LogicSpec as the base layer for the three-layer merge cascade. Currently workflow-level
  // logic config is not part of ExecutionJobData (no canvas.logicConfig field yet), so we
  // pass undefined and the middleware degrades gracefully to per-plugin and per-node layers.
  // When canvas-level logicConfig is added to ExecutionJobData in a future phase, update here.
  const canvasLogicConfig = (jobData as unknown as { logicConfig?: LogicSpec }).logicConfig
  const logicMiddleware = new LogicMiddleware(canvasLogicConfig)

  // Look-ahead filter cache client. Filtering ALWAYS runs; a null client just
  // means every filter call recomputes (permanent cache miss).
  const filterCache = ctx.lookAheadRedis ?? NOOP_FILTER_CACHE

  // Monotonic event ID counter, injected into every event payload as `_eventId`.
  // Shared transport-layer field used by the SSE route (emits `id:` frames) and
  // the /events replay endpoint. Not part of the ExecutionEvent type.
  let nextEventId = 0

  // Publish helper: stamps the monotonic event ID and hands off to the transport.
  const publish = async (event: ExecutionEvent): Promise<void> => {
    const eventId = nextEventId++
    const tagged = { ...(event as unknown as Record<string, unknown>), _eventId: eventId }
    await ctx.emit(event, tagged)
  }

  // Running totals (reset per run, no shared state)
  const totalTokens = { prompt: 0, completion: 0 }

  // Look-ahead tokens tracked SEPARATELY, NOT fed to checkTokenLimit (Pitfall 7).
  // Node token ceiling governs node execution; look-ahead is per-edge utility cost.
  const totalLookAheadTokens = { prompt: 0, completion: 0 }

  const nodeLogs: NodeLog[] = []
  const edgeFilterLogs: EdgeFilterLog[] = []

  // nodeOutputs Map replaces linear previousOutput (Pitfall 1 / fan-out support).
  // Maps nodeId to the full output text from that node's execution.
  const nodeOutputs = new Map<string, string>()

  // filteredInputs Map stores the look-ahead-filtered input for each edge.
  // Maps edgeId to the input text after filtering (what the target node receives
  // via that edge). Keyed by EDGE id so N parents writing to the same join node
  // each get their own slot (commit 58aba60).
  const filteredInputs = new Map<string, string>()

  // Type the edges array for React Flow operations
  const typedEdges = edges as Edge[]

  try {
    // Mark run as running in DB before any node execution
    await updateRunStatus(runId, "running")

    // Topological sort: deterministic execution order (EXEC-01, EXEC-06)
    const sortedNodes = topologicalSort(nodes as Node[], typedEdges)

    // Resolve the look-ahead filter model ONCE per run. The user's available
    // providers don't change mid-execution, so this avoids N redundant DB queries.
    const filterModel = await resolveFilterModel(userId)

    for (const node of sortedNodes) {
      // Bail out immediately if the run was already aborted (timeout or transport cancel)
      if (controller.signal.aborted) break

      // Unified cancel probe: ask the transport whether the user cancelled.
      // This catches cancels issued before the job was picked up (the key was
      // SET while the job sat queued) as well as cancels between nodes.
      if (await ctx.checkCancelled()) {
        console.log(`${logPrefix} cancel detected for run ${runId}, aborting`)
        if (!controller.signal.aborted) {
          controller.abort(new Error("Execution cancelled by user"))
        }
        break
      }

      // -----------------------------------------------------------------
      // Skip trigger nodes: they are entry-point metadata, not executable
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
      // Phase 32: Retry. Skip nodes that already completed in the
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
      // The pin is stored in canvas node data via the UI.
      // -----------------------------------------------------------------
      const pinnedOutput = (node.data as { pinnedOutput?: string | null }).pinnedOutput
      if (pinnedOutput != null && pinnedOutput.length > 0) {
        console.log(`${logPrefix} node ${node.id} has pinned output, skipping LLM`)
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

      // Resolve this node's input:
      // - Root nodes (no incoming edges): use job payload (if any) or start prompt
      // - Non-root nodes: use look-ahead-filtered outputs from predecessor nodes
      const incomingEdges = getIncomingEdges(node.id, typedEdges)

      let nodeInput: string | null = null

      if (incomingEdges.length === 0) {
        // Root node: use the job payload from webhook/chat trigger (if present).
        // Fallback matches agent-runner's default prompt so nodeLog.input is never null.
        nodeInput = payload != null
          ? (typeof payload === "string" ? payload : JSON.stringify(payload))
          : "You are the first node in the workflow. Begin by introducing your task and producing your initial output."
      } else if (incomingEdges.length === 1) {
        // Single predecessor: use its filtered output (or raw output if no filter).
        const inEdge = incomingEdges[0]!
        // filteredInputs is populated after each node's outgoing edges are processed.
        // Fall back to raw nodeOutput if the filter step hasn't populated it yet (shouldn't happen).
        nodeInput =
          filteredInputs.get(inEdge.id) ??
          nodeOutputs.get(inEdge.source) ??
          null
      } else {
        // Join node: multiple predecessors, concatenate all filtered inputs with newline separator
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
        } catch (connErr) {
          const errMsg = getErrorMessage(connErr) || "Connector execution failed"
          console.error(`${logPrefix} Connector node ${node.id} failed:`, errMsg)

          await recordNodeFailure({
            runId,
            nodeId: node.id,
            nodeName,
            input: nodeInput,
            errMsg,
            durationMs: Date.now() - connectorStart,
            nodeLogs,
            publish,
          })

          // Unified failure policy: a connector failure HALTS the run exactly
          // like an agent-node failure. Re-throw the original error so the
          // run-level catch classifies it (cancelled vs error) and persists the
          // terminal state.
          throw connErr
        }
      }

      // ---- Knowledge Base: skip LLM, run pgvector retrieval ----
      if (nodePluginId === "knowledge-base") {
        if (!isKnowledgeBaseEnabled()) {
          console.error(`${logPrefix} KB_FEATURE_DISABLED, node failed:`, { runId, nodeId: node.id, userId })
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
        } catch (kbErr) {
          const errMsg = getErrorMessage(kbErr) || "Knowledge base retrieval failed"
          console.error(`${logPrefix} KB node ${node.id} failed:`, errMsg)

          await recordNodeFailure({
            runId,
            nodeId: node.id,
            nodeName,
            input: nodeInput,
            errMsg,
            durationMs: Date.now() - kbStart,
            nodeLogs,
            publish,
          })

          if (controller.signal.aborted) break

          // Same policy path as every other node type: halt unless this node is
          // explicitly configured to continue. Continuing means downstream
          // specialists run with no retrieved context, so a run that silently
          // produced ungrounded output used to look like a success.
          const kbFailurePolicy =
            (node.data as { kbConfig?: KBRetrievalConfig }).kbConfig?.onFailure ??
            DEFAULT_NODE_FAILURE_POLICY
          if (kbFailurePolicy === "halt") throw kbErr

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

        // Evidence verification for security scanners: deterministically drop
        // findings whose quoted citation is not present verbatim in this node's
        // upstream input, so downstream synthesis only sees verified findings.
        let outputText = result.text
        if (EVIDENCE_BOUND_PLUGIN_IDS.has(nodePluginId ?? "")) {
          const verified = applyEvidenceFilter(result.text, nodeInput)
          outputText = verified.text
          if (verified.dropped > 0) {
            console.warn(`${logPrefix} evidence-filter dropped ${verified.dropped} unverified finding(s) on node ${node.id}`)
          }
        }

        // Store this node's output for use by downstream nodes (fan-out support)
        nodeOutputs.set(node.id, outputText)

        // Accumulate token usage (node tokens only, separate from look-ahead)
        totalTokens.prompt += result.usage.promptTokens
        totalTokens.completion += result.usage.completionTokens

        // Persist node log entry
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

        // Notify monitor that this node completed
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

        // Token ceiling check after each node (EXEC-04).
        // Only node tokens count toward the ceiling; look-ahead tokens excluded (Pitfall 7).
        checkTokenLimit(
          totalTokens.prompt + totalTokens.completion,
          tokenCeiling
        )

        // Run look-ahead filters for ALL outgoing edges concurrently.
        // Outgoing edges from one source always have distinct targets (React Flow
        // invariant), so parallel Map writes are safe: no key conflicts.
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
            // means "edge passes raw". Previously schema loading bypassed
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
              redisClient: filterCache,
              // Run-level abort: a cancelled run must stop paying for edge filters
              signal: controller.signal,
              onEvent: publish,
            })

            return { outEdge, filterResult, filterInstruction, downstreamSchema }
          })
        )

        // Process results synchronously: accumulate tokens and logs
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
      } catch (nodeErr) {
        // Log the raw error FIRST so the host console has the unredacted
        // diagnosis (stack trace, provider response body, etc.). normalizeError
        // intentionally returns a safe user-facing string and throws away the
        // underlying detail, so without this we lose root cause on every
        // node failure.
        console.error(
          `${logPrefix} node ${node.id} (${nodeName}) raw error:`,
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

    // The loop exits via `break` on abort without throwing, so an aborted run
    // (cancel or wall-clock timeout between nodes) would otherwise fall through
    // and be recorded as complete, clobbering the cancelled/timeout status.
    if (controller.signal.aborted) {
      throw controller.signal.reason ?? new Error("Execution aborted")
    }

    // All nodes completed: publish run:complete and persist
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
      // Guarded: the run is ALREADY persisted as "complete" above. A transient
      // DB (or publish) failure here must not bubble to the run-level catch,
      // which would flip the completed run to "error". Log and continue.
      try {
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
          console.log(`${logPrefix} run ${runId} summary already present, skipped overwrite`)
        }
      } catch (summaryErr) {
        console.error(
          `${logPrefix} summary persistence failed for run ${runId} (run stays complete):`,
          summaryErr instanceof Error ? summaryErr.message : summaryErr
        )
      }
    }
    // summarizerResult === null: silent failure path (WFS-04). Summary stays NULL.
    // No publish, no DB write. The run is already "complete"; nothing else to do.
  } catch (err) {
    // Run-level error handler: timeout, cancellation, node failure, or unexpected error
    console.error(`${logPrefix} run error for ${runId}:`, err)
    const errorMsg = normalizeError(err)

    // Distinguish user cancellation from real errors
    const isCancelled =
      err instanceof Error && err.message.includes("cancelled by user")

    if (isCancelled) {
      console.log(`${logPrefix} run ${runId} cancelled, publishing run:cancelled`)
      await publish({ event: "run:cancelled", runId })
      await updateRunCancelled(runId, errorMsg, nodeLogs)
    } else {
      await publish({ event: "run:error", runId, error: errorMsg })
      await updateRunError(runId, errorMsg, nodeLogs)
    }
  }
}
