/**
 * Per-node agent execution runner for Modular9 workflows.
 *
 * The agent runner handles a single specialist node's execution:
 * 1. Validates node configuration (pluginId, selectedSkill, selectedModel)
 * 2. Loads the skill markdown file as the system prompt (skills-only, Phase 3)
 * 3. Calls the LLM gateway with streaming — emits node:chunk events in real-time
 * 4. Returns the full output text, token usage, and wall-clock duration
 *
 * EXEC-03 scope note: Phase 3 implements skills-only. MCP tool loading
 * (spawning per-execution MCP clients in a BullMQ worker) is explicitly
 * deferred — LOW confidence on MCP client lifecycle in BullMQ workers.
 * See RESEARCH.md Open Question #4 and STATE.md blockers.
 *
 * SERVER-SIDE ONLY — runs inside the BullMQ worker process.
 */

import type { Node } from "@xyflow/react"
import { eq } from "drizzle-orm"
import { callLLM } from "@/lib/execution/llm-gateway"
import { loadSkillContent, loadAllSkillsContent, loadPluginSystemPrompt } from "@/lib/plugins/registry"
import { LogicMiddleware } from "@/lib/execution/logic-middleware"
import { buildJsonSchemaFromContractFields } from "@/lib/execution/contract-validator"
import { runWithQualityGates } from "@/lib/execution/quality-gate-runner"
import { TraceCollector } from "@/lib/execution/trace-collector"
import type { TraceGateResult } from "@/lib/execution/trace-collector"
import { assembleSkillModifiers } from "@/lib/custom-skills.server"
import { db } from "@/lib/db"
import { users } from "@/lib/db/schema"
import type { ExecutionEvent } from "@/types/execution"
import type { SpecialistNodeData } from "@/components/canvas/nodes/specialist-node"

import { DEFAULT_MODEL, pickDefaultModelFromCatalog } from "./default-model"
import { getUserModelCatalog } from "@/lib/models/catalog"
import { parseModelRef, qualifyModel } from "@/lib/models/providers"

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface AgentNodeParams {
  /** The React Flow node to execute */
  node: Node
  /** Output from the previous node in the DAG — null for the first node */
  previousOutput: string | null
  /** Authenticated user ID — used for BYOK credential lookup */
  userId: string
  /** User's operating jurisdiction — injected as silent compliance context prefix */
  jurisdiction?: string | null
  /** AbortSignal from the run-level AbortController */
  signal: AbortSignal
  /**
   * Callback to publish SSE events to Redis pub/sub.
   * Called with node:chunk events during streaming.
   */
  onEvent: (event: ExecutionEvent) => Promise<void>
  /**
   * Optional LogicMiddleware instance — instantiated once per run by the executor
   * when workflow logic config is available. When provided, the compiled reasoning
   * scaffold is appended to the system prompt. When absent, execution is identical
   * to today (backward compat guarantee — SDK-03).
   */
  logicMiddleware?: LogicMiddleware
}

export interface AgentNodeResult {
  /** Full output text from this node */
  text: string
  /** Token usage for this node call */
  usage: { promptTokens: number; completionTokens: number }
  /** Wall-clock duration of the LLM call in milliseconds */
  durationMs: number
}

// ---------------------------------------------------------------------------
// Agent node runner
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Pipeline steps (each verbatim from the former inline body of runAgentNode)
// ---------------------------------------------------------------------------

/**
 * Step 1: resolve model, validated against the tenant's LIVE catalog.
 *
 * Order: node selection -> user default -> best catalog model -> constant.
 * Each candidate is accepted only if the tenant's catalog currently serves it.
 * A node saved months ago can carry a model its provider has since retired
 * (nemotron-super-49b-v1 returned 410 "end of life" on 2026-09-02 for exactly
 * this reason), and the browser-side self-heal only runs when the canvas is
 * open, never for a run triggered by webhook, cron or the API. The constant is
 * reached only when the catalog is empty, i.e. the tenant holds no usable key,
 * in which case callLLM surfaces MissingCredentialError as before.
 */
async function resolveNodeModel(nodeData: SpecialistNodeData, userId: string): Promise<void> {
  let groups: Awaited<ReturnType<typeof getUserModelCatalog>> = []
  try {
    groups = await getUserModelCatalog(userId)
  } catch {
    // Catalog unavailable (provider outage, DB hiccup): fall through with an
    // empty catalog so the explicit selection is honoured as-is.
  }
  const allowed = new Set(groups.flatMap((g) => g.models.map((m) => m.value)))
  const servedBy = (value: string | null | undefined): boolean => {
    if (!value) return false
    const { provider, model } = parseModelRef(value)
    return allowed.has(qualifyModel(provider, model))
  }

  // Nothing to validate against: keep whatever was asked for.
  if (allowed.size === 0) {
    if (nodeData.selectedModel) return
    try {
      const [user] = await db.select({ defaultModel: users.defaultModel })
        .from(users).where(eq(users.id, userId)).limit(1)
      nodeData.selectedModel = user?.defaultModel ?? DEFAULT_MODEL
    } catch {
      nodeData.selectedModel = DEFAULT_MODEL
    }
    return
  }

  if (servedBy(nodeData.selectedModel)) return

  let userDefault: string | null | undefined
  try {
    const [user] = await db.select({ defaultModel: users.defaultModel })
      .from(users).where(eq(users.id, userId)).limit(1)
    userDefault = user?.defaultModel
  } catch {
    userDefault = null
  }

  const replacement = servedBy(userDefault)
    ? (userDefault as string)
    : (pickDefaultModelFromCatalog(groups) ?? DEFAULT_MODEL)

  if (nodeData.selectedModel && nodeData.selectedModel !== replacement) {
    console.warn(
      `[AgentRunner] Model "${nodeData.selectedModel}" is not served by any of this tenant's providers; running with "${replacement}" instead.`
    )
  }
  nodeData.selectedModel = replacement
}

/**
 * Step 2: build the system prompt from multiple sources.
 *
 * Priority order:
 *   1. plugin.json `systemPrompt` — the plugin's core identity and behavioral rules
 *   2. Skill content from skills/SKILL.md — domain-specific knowledge and guidance
 *   3. Jurisdiction prefix — silent compliance context
 *   4. Custom skill modifiers — user-configured behavioral overlays
 *
 * Previously only skill content was used. Most plugins (101/120) define their
 * identity in systemPrompt but have no skill files, resulting in an empty
 * system prompt and nodes that "do their own thing" ignoring their role.
 */
async function buildAgentSystemPrompt(
  nodeData: SpecialistNodeData,
  jurisdiction: string | null | undefined,
): Promise<string> {
  // 2a: Load the plugin's systemPrompt from plugin.json (the plugin's identity)
  let pluginPrompt: string | null = null
  try {
    pluginPrompt = await loadPluginSystemPrompt(nodeData.pluginId!)
  } catch {
    // Non-fatal — fall through to skill content
  }

  // 2b: Load skill content (domain knowledge from SKILL.md files)
  let skillContent = ""
  try {
    const skill = nodeData.selectedSkill
      ? await loadSkillContent(nodeData.pluginId!, nodeData.selectedSkill)
      : await loadAllSkillsContent(nodeData.pluginId!)
    skillContent = skill.content
  } catch (loadErr) {
    console.warn(
      `[agent-runner] Failed to load skill for plugin "${nodeData.pluginId}":`,
      loadErr instanceof Error ? loadErr.message : loadErr
    )
  }

  // 2c: Assemble the system prompt — identity first, then knowledge, then execution mandate
  const parts: string[] = []
  if (pluginPrompt) {
    parts.push(pluginPrompt)
  }
  if (skillContent) {
    parts.push(skillContent)
  }
  if (parts.length === 0) {
    // No plugin prompt AND no skill content — generic fallback
    parts.push(
      `You are a helpful assistant acting as "${nodeData.pluginName ?? nodeData.pluginId}". Do your best to help with the task using the input provided.`
    )
  }

  // 2c-ii: Execution mandate — force the LLM to produce artifacts, not descriptions.
  // This is critical for workflow chaining: the next node needs actual data to consume,
  // not a summary of what this node "would" do.
  parts.push(
    `IMPORTANT: You are a node in an automated workflow pipeline. Your output is consumed by the next node in the chain. Do NOT describe what you would do or explain your process — actually DO the work and produce the complete deliverable. Your output IS the artifact.`
  )

  // 2d: Inject silent jurisdiction compliance prefix
  if (jurisdiction) {
    parts.push(
      `[JURISDICTION CONTEXT] The user operates under ${jurisdiction} jurisdiction. Apply applicable legal, regulatory, and compliance frameworks for this jurisdiction where relevant. Do not explicitly mention this context unless the user asks about jurisdiction.`
    )
  }

  // 2e: Inject custom skill modifiers (user-configured behavioral overlays)
  const activeCustomSkills = (nodeData.activeCustomSkills as string[] | undefined) ?? []
  const modifierBlock = assembleSkillModifiers(activeCustomSkills)
  if (modifierBlock) {
    parts.push(modifierBlock)
  }

  return parts.join("\n\n")
}

interface LogicScaffold {
  finalSystemPrompt: string
  compiledStep: import('@logic-md/core').CompiledStep | null
  mergedSpecForGates: import('@logic-md/core').LogicSpec | null
  traceCollector: TraceCollector | null
}

/**
 * Steps 2f+2g: Logic-MD reasoning scaffold + trace collector.
 * When logicMiddleware is undefined or compile() returns null,
 * finalSystemPrompt === systemPrompt — the execution path is byte-for-byte
 * identical to today (SDK-03 backward compat guarantee). The compiled step and
 * merged spec are captured so gate enforcement reuses them without duplicate
 * filesystem calls; the trace collector only exists when a compiled step does
 * (zero overhead for workflows without LOGIC.md).
 */
async function compileLogicScaffold(
  node: Node,
  nodeData: SpecialistNodeData,
  systemPrompt: string,
  logicMiddleware: LogicMiddleware | undefined,
): Promise<LogicScaffold> {
  let finalSystemPrompt = systemPrompt
  let compiledStep: import('@logic-md/core').CompiledStep | null = null
  let mergedSpecForGates: import('@logic-md/core').LogicSpec | null = null
  if (logicMiddleware) {
    try {
      compiledStep = await logicMiddleware.compile(
        nodeData.pluginId!,
        nodeData.logicConfig  // per-node override from SpecialistNodeData
      )
      if (compiledStep) {
        // Append compiled scaffold after existing system prompt (per user decision)
        finalSystemPrompt = systemPrompt + '\n\n' + compiledStep.systemPromptSegment
        // Pre-load the merged spec for quality gate extraction (served from cache — no extra I/O)
        mergedSpecForGates = await logicMiddleware.getMergedSpec(nodeData.pluginId!, nodeData.logicConfig)
      }
    } catch (err) {
      console.warn('[agent-runner] Logic middleware compile failed, proceeding without scaffold:', err)
    }
  }

  let traceCollector: TraceCollector | null = null
  if (compiledStep && mergedSpecForGates && logicMiddleware) {
    traceCollector = new TraceCollector(node.id, nodeData.pluginId!)
    const traceMeta = logicMiddleware.getTraceMetadata(compiledStep, mergedSpecForGates)
    traceCollector.addStepFromCompiled(compiledStep, traceMeta.strategy)
    traceCollector.recordAvailableBranches(
      compiledStep.metadata.stepName,
      traceMeta.availableBranches
    )
  }

  return { finalSystemPrompt, compiledStep, mergedSpecForGates, traceCollector }
}

/**
 * Step 3: build the user message with clear framing.
 *
 * Two responsibilities:
 *   a) Tell the LLM to PRODUCE a concrete artifact (not describe what it would do)
 *   b) When receiving upstream output, frame it as DATA to consume and transform
 *
 * When the node has logicConfig.contracts.outputs, append output format
 * instructions so the LLM knows exactly what fields to produce — the bridge
 * between contract definitions in templates and structured execution output.
 */
function buildAgentUserPrompt(nodeData: SpecialistNodeData, previousOutput: string | null): string {
  const logicCfg = nodeData.logicConfig as import('@logic-md/core').LogicSpec | undefined

  // Build output format instructions from contracts
  let outputFormatBlock = ''
  if (logicCfg?.contracts?.outputs && logicCfg.contracts.outputs.length > 0) {
    const fields = logicCfg.contracts.outputs as Array<{
      name: string; type: string; required?: boolean; description?: string
    }>
    const fieldLines = fields.map(f =>
      `- **${f.name}** (${f.type}${f.required ? ', required' : ''}): ${f.description ?? ''}`
    )
    outputFormatBlock = [
      '\n\n## Required Output',
      'You MUST produce a concrete artifact with the following structure. Do not describe what you would do — actually do it and produce the output.',
      '',
      ...fieldLines,
      '',
      'Produce the actual content for each field. If the field is an array, produce the full array of items. If the field is a string, produce the complete text.',
    ].join('\n')
  } else {
    // No contracts — still enforce artifact production
    outputFormatBlock = '\n\nProduce your actual output — the complete deliverable, not a description of what you would do.'
  }

  // Build input framing from contracts (what the upstream node produced)
  let inputContextBlock = ''
  if (logicCfg?.contracts?.inputs && logicCfg.contracts.inputs.length > 0) {
    const fields = logicCfg.contracts.inputs as Array<{
      name: string; type: string; description?: string
    }>
    const fieldLines = fields.map(f =>
      `- **${f.name}** (${f.type}): ${f.description ?? ''}`
    )
    inputContextBlock = [
      'The input data contains the following fields:',
      ...fieldLines,
      '',
      'Use this data to produce your output.',
    ].join('\n')
  }

  if (previousOutput) {
    return inputContextBlock
      ? `## Input Data\n\n${previousOutput}\n\n${inputContextBlock}${outputFormatBlock}`
      : `## Input Data\n\nThe previous specialist in this workflow produced the following output:\n\n${previousOutput}\n\nUse this data to complete your task.${outputFormatBlock}`
  }
  return `You are the first node in this workflow. Produce your initial output based on your role and instructions above.${outputFormatBlock}`
}

/**
 * Step 4b: the JSON Schema of the node's declared output contract, from the
 * SAME merged spec the contract validator checks against (workflow <- plugin
 * <- node), built by the SAME builder. Undefined when no contract is declared
 * or the spec cannot be loaded; the call then runs as plain text, as before.
 */
async function resolveResponseSchema(
  nodeData: SpecialistNodeData,
  logicMiddleware: LogicMiddleware | undefined,
): Promise<Record<string, unknown> | undefined> {
  if (!logicMiddleware) return undefined
  try {
    const spec = await logicMiddleware.getMergedSpec(
      nodeData.pluginId!,
      nodeData.logicConfig as import('@logic-md/core').LogicSpec | undefined,
    )
    const outputs = spec?.contracts?.outputs
    return outputs && outputs.length > 0 ? buildJsonSchemaFromContractFields(outputs) : undefined
  } catch {
    return undefined
  }
}

/**
 * Step 5 (gated path): wrap the LLM call in the quality-gate retry loop,
 * populate the trace collector, and surface exhausted-gate outcomes.
 */
async function executeWithGates(
  gateOpts: NonNullable<ReturnType<LogicMiddleware['getQualityGateOpts']>>,
  callParams: {
    node: Node
    nodeData: SpecialistNodeData
    finalSystemPrompt: string
    prompt: string
    userId: string
    signal: AbortSignal
    onEvent: AgentNodeParams['onEvent']
    responseSchema: Record<string, unknown> | undefined
  },
  traceCollector: TraceCollector | null,
  resultUsage: { promptTokens: number; completionTokens: number },
): Promise<string> {
  const { node, nodeData, finalSystemPrompt, prompt, userId, signal, onEvent, responseSchema } = callParams
  const gateResult = await runWithQualityGates(gateOpts, async (attemptNumber) => {
    const llmResult = await callLLM({
      userId,
      model: nodeData.selectedModel!,
      system: finalSystemPrompt,
      prompt: attemptNumber > 1
        ? `${prompt}\n\n[RETRY ATTEMPT ${attemptNumber}] Previous output failed quality checks. Please review and improve your response.`
        : prompt,
      signal,
      responseSchema,
      onChunk: (textDelta) => {
        // Fire-and-forget with a swallow: an unhandled rejection here (e.g. a
        // Redis hiccup in the transport emit) would terminate the worker
        // process and kill every concurrent run.
        void onEvent({ event: "node:chunk", nodeId: node.id, textDelta }).catch(() => {})
      },
    })
    // Accumulate tokens across attempts
    resultUsage.promptTokens += llmResult.usage.promptTokens
    resultUsage.completionTokens += llmResult.usage.completionTokens
    return llmResult.text
  })

  // Populate trace collector with gate results and retry info
  if (traceCollector) {
    traceCollector.setRetryAttempts(gateResult.attemptNumber)
    // Record each gate failure as a trace gate result
    for (const failure of gateResult.failures) {
      const gateTraceResult: TraceGateResult = {
        gateName: failure.gateName,
        passed: false,
        actionTaken: failure.action,
        attemptNumber: gateResult.attemptNumber,
        failureMessage: failure.message,
      }
      traceCollector.addGateResult(gateTraceResult)
    }
    // If all gates passed, record a passing result
    if (gateResult.passed) {
      traceCollector.addGateResult({
        gateName: 'all-gates',
        passed: true,
        actionTaken: null,
        attemptNumber: gateResult.attemptNumber,
        failureMessage: null,
      })
    }
  }

  if (!gateResult.passed) {
    // All retries exhausted or escalation/fallback triggered
    if (gateResult.action === 'circuit-open') {
      throw new Error(`Circuit breaker open for node "${node.id}" — cooldown in effect, skipping LLM call`)
    }
    if (gateResult.action === 'escalate') {
      // Emit escalation event but continue with last output
      // (Phase 11 trace will show the escalation)
      console.warn(`[agent-runner] Node "${node.id}" escalated after quality gate failure`)
    }
    if (gateResult.action === 'fallback') {
      // Retries exhausted — use last output (may be empty on first attempt failure)
      console.warn(`[agent-runner] Node "${node.id}" entering fallback — ${gateResult.attemptNumber} attempts exhausted`)
    }
  }

  return gateResult.output
}

/**
 * Step 5b: validate output against declared contract (MW-05). On failure,
 * emit a contract-violation event and throw to prevent malformed data
 * downstream; unexpected validation errors are swallowed — never crash
 * execution for validation bugs.
 */
async function validateOutputContract(
  node: Node,
  nodeData: SpecialistNodeData,
  resultText: string,
  logicMiddleware: LogicMiddleware,
  onEvent: AgentNodeParams['onEvent'],
): Promise<void> {
  try {
    const validation = await logicMiddleware.validateOutput(
      nodeData.pluginId!,
      nodeData.logicConfig,
      resultText
    )
    if (validation && !validation.valid) {
      // Emit violation event so execution monitor shows which fields failed
      await onEvent({
        event: "node:contract-violation",
        nodeId: node.id,
        errors: validation.errors,
      })
      throw new Error(
        `Output contract violation: ${validation.errors.map(e => `${e.field}: ${e.message}`).join('; ')}`
      )
    }
  } catch (err) {
    // Re-throw contract violation errors (they are intentional failures)
    if (err instanceof Error && err.message.startsWith('Output contract violation:')) {
      throw err
    }
    // Swallow unexpected validation errors — never crash execution for validation bugs
    console.warn('[agent-runner] Contract validation error, proceeding:', err)
  }
}

/**
 * Executes a single specialist node in the workflow DAG.
 *
 * Pure orchestration — makes zero routing decisions. Receives a node,
 * loads its skill (system prompt), calls the LLM, and returns the output.
 * All routing is determined by the topological sort in the worker (EXEC-06).
 *
 * @throws Error if node is missing pluginId, selectedSkill, or selectedModel
 * @throws Error if skill file cannot be read
 * @throws Error (propagated) from callLLM for LLM provider errors
 */
export async function runAgentNode({
  node,
  previousOutput,
  userId,
  jurisdiction,
  signal,
  onEvent,
  logicMiddleware,
}: AgentNodeParams): Promise<AgentNodeResult> {
  // Step 1: Extract and validate node data
  const nodeData = node.data as unknown as SpecialistNodeData

  if (!nodeData.pluginId) {
    throw new Error(
      `Node "${node.id}" is missing a plugin selection. Assign a plugin before running.`
    )
  }
  await resolveNodeModel(nodeData, userId)

  // Step 2: system prompt (identity + skills + mandate + jurisdiction + modifiers)
  const systemPrompt = await buildAgentSystemPrompt(nodeData, jurisdiction)

  // Steps 2f+2g: LOGIC.md scaffold + trace collector
  const { finalSystemPrompt, compiledStep, mergedSpecForGates, traceCollector } =
    await compileLogicScaffold(node, nodeData, systemPrompt, logicMiddleware)

  // Step 3: user message with contract-driven input/output framing
  const prompt = buildAgentUserPrompt(nodeData, previousOutput)

  // Step 4: Record start time
  const startMs = Date.now()

  // Step 4b: generate in schema mode when an output contract is declared
  const responseSchema = await resolveResponseSchema(nodeData, logicMiddleware)

  // Step 5: Execute LLM call with optional quality gate enforcement.
  // When no quality gates exist, falls through to the single-call path — zero
  // behavioral change for workflows without quality gates (SDK-03).
  let resultText: string
  let resultUsage = { promptTokens: 0, completionTokens: 0 }

  const gateOpts = (compiledStep && mergedSpecForGates && logicMiddleware)
    ? logicMiddleware.getQualityGateOpts(node.id, compiledStep, mergedSpecForGates, onEvent)
    : null

  if (gateOpts && gateOpts.gates.length > 0) {
    resultText = await executeWithGates(
      gateOpts,
      { node, nodeData, finalSystemPrompt, prompt, userId, signal, onEvent, responseSchema },
      traceCollector,
      resultUsage,
    )
  } else {
    // No quality gates — single LLM call (existing behavior)
    const llmResult = await callLLM({
      userId,
      model: nodeData.selectedModel!,
      system: finalSystemPrompt,
      prompt,
      signal,
      responseSchema,
      onChunk: (textDelta) => {
        // Fire-and-forget: onEvent is async but we don't await in onChunk
        // to avoid blocking the streaming pipeline. Errors from publish are
        // non-fatal; the chunk was still generated. The .catch prevents an
        // unhandled rejection from terminating the worker process.
        void onEvent({ event: "node:chunk", nodeId: node.id, textDelta }).catch(() => {})
      },
    })
    resultText = llmResult.text
    resultUsage = llmResult.usage

    // Record single attempt in trace (no retries on no-gate path)
    if (traceCollector) {
      traceCollector.setRetryAttempts(1)
    }
  }

  // Step 5b: contract validation (MW-05)
  if (logicMiddleware) {
    await validateOutputContract(node, nodeData, resultText, logicMiddleware, onEvent)
  }

  // Step 5c: Emit execution trace event (MW-09, TR-01)
  // Emitted per-node in real time as each node completes — not batched at run end.
  // Only emitted when traceCollector was initialized (i.e. LOGIC.md was active for this node).
  if (traceCollector) {
    const trace = traceCollector.build()
    await onEvent({
      event: "node:trace",
      nodeId: trace.nodeId,
      pluginId: trace.pluginId,
      steps: trace.steps,
      durationMs: trace.durationMs,
      timestamp: trace.timestamp,
    })
  }

  // Step 6: Calculate wall-clock duration
  const durationMs = Date.now() - startMs

  return {
    text: resultText,
    usage: resultUsage,
    durationMs,
  }
}
