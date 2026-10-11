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

import { withUserScope } from "@/lib/db/scoped"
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
async function updateRunStatus(runId: string, userId: string, status: "running"): Promise<void> {
  await withUserScope(userId, (tx) =>
    tx
      .update(executionHistory)
      .set({
        status,
        startedAt: new Date(),
      })
      .where(eq(executionHistory.id, runId))
  )
}

/** Marks a run as complete: sets status, completedAt, total tokens, and node logs. */
async function updateRunComplete(
  runId: string,
  userId: string,
  totalTokens: { prompt: number; completion: number },
  nodeLogs: NodeLog[]
): Promise<void> {
  await withUserScope(userId, (tx) =>
    tx
      .update(executionHistory)
      .set({
        status: "complete",
        completedAt: new Date(),
        tokenUsed: totalTokens.prompt + totalTokens.completion,
        nodeLogs: nodeLogs as unknown as typeof executionHistory.$inferInsert["nodeLogs"],
      })
      .where(eq(executionHistory.id, runId))
  )
}

/** Marks a run as errored: sets status, completedAt, error message, and partial node logs. */
async function updateRunError(
  runId: string,
  userId: string,
  errorMessage: string,
  nodeLogs: NodeLog[],
  failedNodeId?: string | null
): Promise<void> {
  await withUserScope(userId, (tx) =>
    tx
      .update(executionHistory)
      .set({
        status: "error",
        completedAt: new Date(),
        errorMessage,
        nodeLogs: nodeLogs as unknown as typeof executionHistory.$inferInsert["nodeLogs"],
        ...(failedNodeId ? { failedNodeId } : {}),
      })
      .where(eq(executionHistory.id, runId))
  )
}

/** Marks a run as cancelled: sets status, completedAt, error message, and partial node logs. */
async function updateRunCancelled(
  runId: string,
  userId: string,
  errorMessage: string,
  nodeLogs: NodeLog[]
): Promise<void> {
  await withUserScope(userId, (tx) =>
    tx
      .update(executionHistory)
      .set({
        status: "cancelled",
        completedAt: new Date(),
        errorMessage,
        nodeLogs: nodeLogs as unknown as typeof executionHistory.$inferInsert["nodeLogs"],
      })
      .where(eq(executionHistory.id, runId))
  )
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
  userId: string
  nodeId: string
  nodeName: string
  input: string | null
  errMsg: string
  durationMs: number
  nodeLogs: NodeLog[]
  publish: (event: ExecutionEvent) => Promise<void>
}): Promise<void> {
  const { runId, userId, nodeId, nodeName, input, errMsg, durationMs, nodeLogs, publish } = args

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
  await withUserScope(userId, (tx) =>
    tx.update(executionHistory).set({ failedNodeId: nodeId }).where(eq(executionHistory.id, runId))
  )
}

// ---------------------------------------------------------------------------
// Run state + per-node building blocks
// ---------------------------------------------------------------------------

/**
 * Mutable per-run state threaded through the node handlers. One instance per
 * runWorkflowDag call — no shared state across runs.
 */
interface RunState {
  runId: string
  userId: string
  payload: ExecutionJobData["payload"]
  logPrefix: string
  controller: AbortController
  publish: (event: ExecutionEvent) => Promise<void>
  typedEdges: Edge[]
  /** nodeId -> full output text (fan-out support, replaces linear previousOutput). */
  nodeOutputs: Map<string, string>
  /**
   * edgeId -> look-ahead-filtered input for the edge's target. Keyed by EDGE
   * id so N parents writing to the same join node each get their own slot
   * (commit 58aba60).
   */
  filteredInputs: Map<string, string>
  /** nodeId -> display name, used to label each parent's input at a join. */
  nodeNames: Map<string, string>
  nodeLogs: NodeLog[]
  edgeFilterLogs: EdgeFilterLog[]
  totalTokens: { prompt: number; completion: number }
  /** Tracked SEPARATELY, never fed to checkTokenLimit (Pitfall 7). */
  totalLookAheadTokens: { prompt: number; completion: number }
}

/** Job payload as the string a node consumes (JSON-stringified when not a string). */
function payloadToString(payload: ExecutionJobData["payload"]): string | null {
  if (payload == null) return null
  return typeof payload === "string" ? payload : JSON.stringify(payload)
}

/**
 * Records a successful node: output stored for downstream fan-out, one
 * complete NodeLog, one node:complete event. Propagation to outgoing edges is
 * separate (propagateRawOutput vs the agent path's edge filters).
 */
async function recordNodeSuccess(
  state: RunState,
  args: {
    nodeId: string
    nodeName: string
    input: string | null
    output: string
    tokens?: { prompt: number; completion: number }
    durationMs: number
  },
): Promise<void> {
  const tokens = args.tokens ?? { prompt: 0, completion: 0 }
  state.nodeOutputs.set(args.nodeId, args.output)
  state.nodeLogs.push({
    nodeId: args.nodeId,
    nodeName: args.nodeName,
    status: "complete",
    input: args.input,
    output: args.output,
    tokens,
    durationMs: args.durationMs,
    error: null,
  })
  await state.publish({
    event: "node:complete",
    nodeId: args.nodeId,
    input: args.input,
    output: args.output,
    tokens,
    durationMs: args.durationMs,
  })
}

/**
 * Sets every outgoing edge's filtered input to the raw output — the
 * propagation used by trigger/cached/pinned/connector/KB nodes, which never
 * run look-ahead filters. Keyed by edge id (58aba60).
 */
function propagateRawOutput(state: RunState, nodeId: string, output: string): void {
  for (const outEdge of getOutgoingEdges(nodeId, state.typedEdges)) {
    state.filteredInputs.set(outEdge.id, output)
  }
}

/**
 * Resolves a node's input:
 * - Root nodes (no incoming edges): rootFallback (payload-derived, caller decides)
 * - Single predecessor: its filtered output (or raw output if no filter yet)
 * - Join node: every parent's filtered input. When `labelSources` is set
 *   (specialist consumers), each part is headed with its source node's name,
 *   id and edge label, so a judge or synthesizer can attribute what it reads.
 *   Otherwise (connectors, knowledge-base queries, whose input leaves the
 *   engine verbatim) parts are joined with a blank line, unlabeled.
 */
function resolveNodeInput(
  state: RunState,
  nodeId: string,
  rootFallback: string | null,
  opts: { labelSources?: boolean } = {},
): string | null {
  const incomingEdges = getIncomingEdges(nodeId, state.typedEdges)
  if (incomingEdges.length === 0) {
    return rootFallback
  }
  if (incomingEdges.length === 1) {
    const inEdge = incomingEdges[0]!
    // filteredInputs is populated after each node's outgoing edges are processed.
    // Fall back to raw nodeOutput if the filter step hasn't populated it yet (shouldn't happen).
    return state.filteredInputs.get(inEdge.id) ?? state.nodeOutputs.get(inEdge.source) ?? null
  }
  const parts: Array<{ edge: Edge; content: string }> = []
  for (const inEdge of incomingEdges) {
    const filteredForThisTarget = state.filteredInputs.get(inEdge.id)
    const rawFromSource = state.nodeOutputs.get(inEdge.source)
    if (filteredForThisTarget != null) {
      parts.push({ edge: inEdge, content: filteredForThisTarget })
    } else if (rawFromSource != null) {
      parts.push({ edge: inEdge, content: rawFromSource })
    }
  }
  if (parts.length === 0) return null
  if (!opts.labelSources) return parts.map((p) => p.content).join("\n\n")
  return formatLabeledFanIn(state, parts)
}

/**
 * Labeled join format. Kept deterministic (edge order, no timestamps) so a
 * replayed run produces byte-identical node input.
 *
 * Section headers start a line with "===". Any line of upstream content that
 * starts the same way is escaped with a backslash, so one source cannot forge
 * another source's section (in an adversarial or tournament graph a
 * candidate could otherwise impersonate a rival or the judge's framing).
 */
function formatLabeledFanIn(state: RunState, parts: Array<{ edge: Edge; content: string }>): string {
  const total = parts.length
  const header =
    `You are receiving ${total} inputs from separate upstream nodes. ` +
    `Each is labeled with its source; attribute claims to the source that made them.`
  const sections = parts.map(({ edge, content }, i) => {
    const sourceName = state.nodeNames.get(edge.source) ?? edge.source
    const edgeLabel = typeof edge.label === "string" && edge.label.trim() ? ` via "${edge.label.trim()}"` : ""
    const safeContent = content.replace(/^===/gm, "\\===")
    return `=== Input ${i + 1} of ${total}: from "${sourceName}" (node ${edge.source})${edgeLabel} ===\n\n${safeContent}`
  })
  return [header, ...sections].join("\n\n")
}

/**
 * Trigger nodes are entry-point metadata, not executable specialists: treat as
 * pass-through, storing the job payload (or empty string for manual runs) as
 * their output so downstream specialists receive it as input.
 */
async function runTriggerNode(state: RunState, node: Node): Promise<void> {
  const triggerType = (node.data as { type?: string }).type ?? "trigger"
  const triggerName = `Trigger (${triggerType})`
  const triggerOutput = payloadToString(state.payload) ?? ""
  const triggerInput = triggerOutput || null
  await state.publish({ event: "node:start", nodeId: node.id, nodeName: triggerName, input: triggerInput })
  await recordNodeSuccess(state, {
    nodeId: node.id,
    nodeName: triggerName,
    input: triggerInput,
    output: triggerOutput,
    durationMs: 0,
  })
  propagateRawOutput(state, node.id, triggerOutput)
}

/**
 * Phase 32 retry: nodes that already completed in the original run replay as
 * instant node:start + node:complete so the monitor shows them — no LLM call.
 */
async function replayCachedNode(state: RunState, node: Node, nodeName: string, cached: string): Promise<void> {
  await state.publish({ event: "node:start", nodeId: node.id, nodeName, input: null })
  await recordNodeSuccess(state, {
    nodeId: node.id,
    nodeName,
    input: null,
    output: cached,
    durationMs: 0,
  })
  propagateRawOutput(state, node.id, cached)
}

/**
 * Phase 32 pinned output: skip LLM execution entirely and use the pinned
 * value stored in canvas node data.
 */
async function runPinnedNode(state: RunState, node: Node, nodeName: string, pinnedOutput: string): Promise<void> {
  console.log(`${state.logPrefix} node ${node.id} has pinned output, skipping LLM`)
  const pinnedNodeInput = resolveNodeInput(state, node.id, payloadToString(state.payload))
  await state.publish({ event: "node:start", nodeId: node.id, nodeName, input: pinnedNodeInput })
  await recordNodeSuccess(state, {
    nodeId: node.id,
    nodeName,
    input: pinnedNodeInput,
    output: pinnedOutput,
    durationMs: 0,
  })
  propagateRawOutput(state, node.id, pinnedOutput)
}

/**
 * Connector bridge: skip LLM, call the service API directly. A failure HALTS
 * the run exactly like an agent-node failure (unified failure policy): the
 * original error is re-thrown so the run-level catch classifies it
 * (cancelled vs error) and persists the terminal state.
 */
async function runConnectorNode(
  state: RunState,
  node: Node,
  nodeName: string,
  nodeInput: string | null,
  nodePluginId: string,
): Promise<void> {
  const connectorStart = Date.now()
  try {
    const cConfig = (node.data as { connectorConfig?: ConnectorConfig }).connectorConfig
    if (!cConfig || !cConfig.action) throw new Error(`Connector config missing for ${nodePluginId}`)

    const connectorResult = await executeConnector(nodePluginId, cConfig, nodeInput ?? "", state.controller.signal)
    const durationMs = Date.now() - connectorStart

    if (!connectorResult.success) throw new Error(connectorResult.raw)

    const responseText = typeof connectorResult.data === "string"
      ? connectorResult.data
      : JSON.stringify(connectorResult.data, null, 2)

    await recordNodeSuccess(state, { nodeId: node.id, nodeName, input: nodeInput, output: responseText, durationMs })
    propagateRawOutput(state, node.id, responseText)
  } catch (connErr) {
    const errMsg = getErrorMessage(connErr) || "Connector execution failed"
    console.error(`${state.logPrefix} Connector node ${node.id} failed:`, errMsg)

    await recordNodeFailure({
      runId: state.runId,
      userId: state.userId,
      nodeId: node.id,
      nodeName,
      input: nodeInput,
      errMsg,
      durationMs: Date.now() - connectorStart,
      nodeLogs: state.nodeLogs,
      publish: state.publish,
    })
    throw connErr
  }
}

/**
 * Knowledge Base: skip LLM, run pgvector retrieval. Same policy path as every
 * other node type: halt unless this node explicitly opts into continuing.
 * Continuing means downstream specialists run with no retrieved context, so a
 * run that silently produced ungrounded output used to look like a success.
 *
 * Returns "aborted" when the run-level signal fired during the failure path
 * (caller breaks the loop) or "continue" when execution should proceed.
 */
async function runKbNode(
  state: RunState,
  node: Node,
  nodeName: string,
  nodeInput: string | null,
): Promise<"continue" | "aborted"> {
  if (!isKnowledgeBaseEnabled()) {
    console.error(`${state.logPrefix} KB_FEATURE_DISABLED, node failed:`, { runId: state.runId, nodeId: node.id, userId: state.userId })
    throw new Error("Knowledge Base feature is disabled. Contact your administrator or run this workflow with ENABLE_KNOWLEDGE_BASE=true.")
  }
  const kbStart = Date.now()
  try {
    const kbConfig = (node.data as { kbConfig?: KBRetrievalConfig }).kbConfig
    if (!kbConfig?.knowledgeBaseId) throw new Error("Knowledge base not configured")

    // D-06: queryOverride takes precedence; empty/undefined falls back to nodeInput (pre-Phase-28 behavior).
    const query = kbConfig.queryOverride?.trim() || nodeInput || ''
    const result = await retrieveKnowledgeContext(state.userId, query, kbConfig)
    const durationMs = Date.now() - kbStart

    const responseText = result.contextBlock || "(No relevant knowledge found)"

    await recordNodeSuccess(state, { nodeId: node.id, nodeName, input: nodeInput, output: responseText, durationMs })
    propagateRawOutput(state, node.id, responseText)
    return "continue"
  } catch (kbErr) {
    const errMsg = getErrorMessage(kbErr) || "Knowledge base retrieval failed"
    console.error(`${state.logPrefix} KB node ${node.id} failed:`, errMsg)

    await recordNodeFailure({
      runId: state.runId,
      userId: state.userId,
      nodeId: node.id,
      nodeName,
      input: nodeInput,
      errMsg,
      durationMs: Date.now() - kbStart,
      nodeLogs: state.nodeLogs,
      publish: state.publish,
    })

    if (state.controller.signal.aborted) return "aborted"

    const kbFailurePolicy =
      (node.data as { kbConfig?: KBRetrievalConfig }).kbConfig?.onFailure ??
      DEFAULT_NODE_FAILURE_POLICY
    if (kbFailurePolicy === "halt") throw kbErr

    return "continue"
  }
}

/**
 * Downstream schema for an edge filter. Gated on filterEnabled so "disabled"
 * truly means "edge passes raw" — previously schema loading bypassed the
 * toggle and still invoked the filter LLM.
 */
async function resolveDownstreamSchema(
  edgeData: LookAheadEdgeData | undefined,
  outEdge: Edge,
  sortedNodes: Node[],
): Promise<string | null> {
  if (!edgeData?.filterEnabled) return null
  const targetNode = sortedNodes.find((n) => n.id === outEdge.target)
  if (!targetNode) return null
  const targetData = targetNode.data as { pluginId?: string; selectedSkill?: string }
  if (!targetData.pluginId || !targetData.selectedSkill) return null
  try {
    const skill = await loadSkillContent(targetData.pluginId, targetData.selectedSkill)
    return skill.inputSchema ?? null
  } catch {
    return null
  }
}

/**
 * Look-ahead filters for ALL outgoing edges, run concurrently. Outgoing edges
 * from one source always have distinct targets (React Flow invariant), so
 * parallel Map writes are safe: no key conflicts. Filtering always runs; a
 * missing cache client only means every call is a cache miss.
 */
async function runEdgeFilters(
  state: RunState,
  node: Node,
  outputText: string,
  sortedNodes: Node[],
  filterModel: string,
  filterCache: IoRedisClient,
): Promise<void> {
  const outgoingEdges = getOutgoingEdges(node.id, state.typedEdges)

  const filterResults = await Promise.all(
    outgoingEdges.map(async (outEdge) => {
      if (state.controller.signal.aborted) return null

      const edgeData = (outEdge.data as LookAheadEdgeData | undefined)
      const filterInstruction =
        edgeData?.filterEnabled && edgeData?.filterInstruction
          ? edgeData.filterInstruction
          : null
      const downstreamSchema = await resolveDownstreamSchema(edgeData, outEdge, sortedNodes)

      const filterResult = await runLookAheadFilter({
        edgeId: outEdge.id,
        sourceNodeId: node.id,
        targetNodeId: outEdge.target,
        upstreamOutput: outputText,
        filterInstruction,
        downstreamSchema,
        userId: state.userId,
        filterModel,
        redisClient: filterCache,
        // Run-level abort: a cancelled run must stop paying for edge filters
        signal: state.controller.signal,
        onEvent: state.publish,
      })

      return { outEdge, filterResult, filterInstruction, downstreamSchema }
    })
  )

  // Process results synchronously: accumulate tokens and logs
  for (const entry of filterResults) {
    if (!entry) continue
    const { outEdge, filterResult, filterInstruction, downstreamSchema } = entry

    state.filteredInputs.set(outEdge.id, filterResult.filteredOutput)

    state.totalLookAheadTokens.prompt += filterResult.tokens.prompt
    state.totalLookAheadTokens.completion += filterResult.tokens.completion

    if (filterInstruction || downstreamSchema) {
      state.edgeFilterLogs.push({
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
}

/**
 * The agent (LLM) branch: run the node, apply the evidence filter for
 * security scanners, accumulate tokens, record success, enforce the token
 * ceiling (node tokens only — Pitfall 7), then run edge filters. On failure,
 * records the error log + event and re-throws the ORIGINAL error so the
 * run-level catch can classify it (it still carries status/provider fields).
 */
async function runAgentBranch(
  state: RunState,
  node: Node,
  nodeName: string,
  nodeInput: string | null,
  deps: {
    jurisdiction: string | null | undefined
    logicMiddleware: LogicMiddleware
    tokenCeiling: number
    sortedNodes: Node[]
    filterModel: string
    filterCache: IoRedisClient
  },
): Promise<void> {
  try {
    const result = await runAgentNode({
      node,
      previousOutput: nodeInput,
      userId: state.userId,
      jurisdiction: deps.jurisdiction,
      signal: state.controller.signal,
      onEvent: state.publish,
      logicMiddleware: deps.logicMiddleware,
    })

    // Evidence verification for security scanners: deterministically drop
    // findings whose quoted citation is not present verbatim in this node's
    // upstream input, so downstream synthesis only sees verified findings.
    let outputText = result.text
    const nodePluginId = (node.data as { pluginId?: string }).pluginId
    if (EVIDENCE_BOUND_PLUGIN_IDS.has(nodePluginId ?? "")) {
      const verified = applyEvidenceFilter(result.text, nodeInput)
      outputText = verified.text
      if (verified.dropped > 0) {
        console.warn(`${state.logPrefix} evidence-filter dropped ${verified.dropped} unverified finding(s) on node ${node.id}`)
      }
    }

    // Accumulate token usage (node tokens only, separate from look-ahead)
    state.totalTokens.prompt += result.usage.promptTokens
    state.totalTokens.completion += result.usage.completionTokens

    await recordNodeSuccess(state, {
      nodeId: node.id,
      nodeName,
      input: nodeInput,
      output: outputText,
      tokens: { prompt: result.usage.promptTokens, completion: result.usage.completionTokens },
      durationMs: result.durationMs,
    })

    // Token ceiling check after each node (EXEC-04).
    checkTokenLimit(state.totalTokens.prompt + state.totalTokens.completion, deps.tokenCeiling)

    await runEdgeFilters(state, node, outputText, deps.sortedNodes, deps.filterModel, deps.filterCache)
  } catch (nodeErr) {
    // Log the raw error FIRST so the host console has the unredacted
    // diagnosis (stack trace, provider response body, etc.). normalizeError
    // intentionally returns a safe user-facing string and throws away the
    // underlying detail, so without this we lose root cause on every
    // node failure.
    console.error(
      `${state.logPrefix} node ${node.id} (${nodeName}) raw error:`,
      nodeErr instanceof Error ? (nodeErr.stack ?? nodeErr.message) : nodeErr
    )
    // Normalize the error before surfacing it (MNTR-05)
    const errorMsg = normalizeError(nodeErr)

    state.nodeLogs.push({
      nodeId: node.id,
      nodeName,
      status: "error",
      input: nodeInput,
      output: null,
      tokens: { prompt: 0, completion: 0 },
      durationMs: 0,
      error: errorMsg,
    })

    await state.publish({ event: "node:error", nodeId: node.id, error: errorMsg })

    // Halt execution at the failed node (per architecture decision).
    // Re-throw the original error (not a new Error wrapping errorMsg) so the
    // run-level catch can call normalizeError on the original object, which
    // still carries status/provider fields needed for accurate error mapping.
    throw nodeErr
  }
}

/**
 * Terminal success path: publish run:complete, persist, then generate the
 * workflow-level summary (Phase 31, WFS-03/WFS-04). The summary runs AFTER
 * updateRunComplete so the run is already persisted as "complete"; any
 * failure here leaves summary=NULL but never affects run status.
 */
async function finalizeRunComplete(state: RunState): Promise<void> {
  await state.publish({
    event: "run:complete",
    runId: state.runId,
    totalTokens: {
      prompt: state.totalTokens.prompt,
      completion: state.totalTokens.completion,
    },
    lookAheadTokens: {
      prompt: state.totalLookAheadTokens.prompt,
      completion: state.totalLookAheadTokens.completion,
    },
  })
  await updateRunComplete(state.runId, state.userId, state.totalTokens, state.nodeLogs)

  // summarizeRun() catches all errors internally and returns null on failure;
  // resolveUtilityModelChain() never throws (degrades to the no-keys default).
  const summarizerModels = await resolveUtilityModelChain(state.userId)
  const summarizerResult = await summarizeRun({ runId: state.runId, userId: state.userId, nodeLogs: state.nodeLogs, models: summarizerModels })
  if (!summarizerResult) {
    // Silent failure path (WFS-04). Summary stays NULL. No publish, no DB
    // write. The run is already "complete"; nothing else to do.
    return
  }
  // Guarded: the run is ALREADY persisted as "complete" above. A transient
  // DB (or publish) failure here must not bubble to the run-level catch,
  // which would flip the completed run to "error". Log and continue.
  try {
    const generatedAt = new Date()
    const updated = await withUserScope(state.userId, (tx) =>
      tx
        .update(executionHistory)
        .set({
          summary: summarizerResult.summary,
          summaryGeneratedAt: generatedAt,
          summaryTokens: summarizerResult.tokens,
        })
        .where(and(eq(executionHistory.id, state.runId), isNull(executionHistory.summary)))
        .returning({ id: executionHistory.id })
    )

    if (updated.length > 0) {
      await state.publish({
        event: "workflow:summary",
        runId: state.runId,
        summary: summarizerResult.summary,
        generatedAt: generatedAt.toISOString(),
      })
    } else {
      console.log(`${state.logPrefix} run ${state.runId} summary already present, skipped overwrite`)
    }
  } catch (summaryErr) {
    console.error(
      `${state.logPrefix} summary persistence failed for run ${state.runId} (run stays complete):`,
      summaryErr instanceof Error ? summaryErr.message : summaryErr
    )
  }
}

/** Run-level failure handler: classify user cancel vs error, publish + persist. */
async function handleRunTermination(state: RunState, err: unknown): Promise<void> {
  console.error(`${state.logPrefix} run error for ${state.runId}:`, err)
  const errorMsg = normalizeError(err)

  // Distinguish user cancellation from real errors
  const isCancelled =
    err instanceof Error && err.message.includes("cancelled by user")

  if (isCancelled) {
    console.log(`${state.logPrefix} run ${state.runId} cancelled, publishing run:cancelled`)
    await state.publish({ event: "run:cancelled", runId: state.runId })
    await updateRunCancelled(state.runId, state.userId, errorMsg, state.nodeLogs)
  } else {
    await state.publish({ event: "run:error", runId: state.runId, error: errorMsg })
    await updateRunError(state.runId, state.userId, errorMsg, state.nodeLogs)
  }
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
  const publish = async (event: ExecutionEvent): Promise<void> => {
    const eventId = nextEventId++
    const tagged = { ...(event as unknown as Record<string, unknown>), _eventId: eventId }
    await ctx.emit(event, tagged)
  }

  const state: RunState = {
    runId,
    userId,
    payload,
    logPrefix,
    controller,
    publish,
    typedEdges: edges as Edge[],
    nodeOutputs: new Map(),
    filteredInputs: new Map(),
    nodeNames: new Map(
      (nodes as Node[]).map((n) => [
        n.id,
        n.type === "trigger"
          ? `Trigger (${(n.data as { type?: string }).type ?? "trigger"})`
          : ((n.data as { pluginName?: string }).pluginName ?? n.id),
      ]),
    ),
    nodeLogs: [],
    edgeFilterLogs: [],
    totalTokens: { prompt: 0, completion: 0 },
    totalLookAheadTokens: { prompt: 0, completion: 0 },
  }

  try {
    // Mark run as running in DB before any node execution
    await updateRunStatus(runId, userId, "running")

    // Topological sort: deterministic execution order (EXEC-01, EXEC-06)
    const sortedNodes = topologicalSort(nodes as Node[], state.typedEdges)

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

      if (node.type === "trigger") {
        await runTriggerNode(state, node)
        continue
      }

      const nodeName = (node.data as { pluginName?: string }).pluginName ?? "Unknown"

      // Phase 32 retry: skip nodes that already completed in the original run.
      const cached = (retryFromNodeId && cachedOutputs && node.id !== retryFromNodeId)
        ? cachedOutputs[node.id]
        : undefined
      if (cached !== undefined) {
        await replayCachedNode(state, node, nodeName, cached)
        continue
      }

      // Phase 32 pinned output: skip LLM execution and use the pinned value.
      const pinnedOutput = (node.data as { pinnedOutput?: string | null }).pinnedOutput
      if (pinnedOutput != null && pinnedOutput.length > 0) {
        await runPinnedNode(state, node, nodeName, pinnedOutput)
        continue
      }

      const nodePluginId = (node.data as { pluginId?: string }).pluginId
      const isConnector = (CONNECTOR_PLUGIN_IDS as readonly string[]).includes(nodePluginId ?? "")
      const isKb = nodePluginId === "knowledge-base"

      // Root nodes fall back to the job payload (webhook/chat trigger), then to
      // agent-runner's default prompt so nodeLog.input is never null. Only
      // specialist consumers get source-labeled join input.
      const nodeInput = resolveNodeInput(
        state,
        node.id,
        payloadToString(payload) ??
          "You are the first node in the workflow. Begin by introducing your task and producing your initial output.",
        { labelSources: !isConnector && !isKb },
      )

      // Notify monitor that this node is starting
      await publish({ event: "node:start", nodeId: node.id, nodeName, input: nodeInput })

      if (isConnector) {
        await runConnectorNode(state, node, nodeName, nodeInput, nodePluginId!)
        continue
      }

      if (isKb) {
        const outcome = await runKbNode(state, node, nodeName, nodeInput)
        if (outcome === "aborted") break
        continue
      }

      await runAgentBranch(state, node, nodeName, nodeInput, {
        jurisdiction,
        logicMiddleware,
        tokenCeiling,
        sortedNodes,
        filterModel,
        filterCache,
      })
    }

    // The loop exits via `break` on abort without throwing, so an aborted run
    // (cancel or wall-clock timeout between nodes) would otherwise fall through
    // and be recorded as complete, clobbering the cancelled/timeout status.
    if (controller.signal.aborted) {
      throw controller.signal.reason ?? new Error("Execution aborted")
    }

    await finalizeRunComplete(state)
  } catch (err) {
    await handleRunTermination(state, err)
  }
}
