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
import { runWithQualityGates } from "@/lib/execution/quality-gate-runner"
import { TraceCollector } from "@/lib/execution/trace-collector"
import type { TraceGateResult } from "@/lib/execution/trace-collector"
import { assembleSkillModifiers } from "@/lib/custom-skills"
import { db } from "@/lib/db"
import { users } from "@/lib/db/schema"
import type { ExecutionEvent } from "@/types/execution"
import type { SpecialistNodeData } from "@/components/canvas/nodes/specialist-node"

const DEFAULT_MODEL = "nvidia/llama-3.3-nemotron-super-49b-v1"

/**
 * Models known to be valid. Used to detect stale/broken persisted model values
 * so we can silently fall back to the default rather than sending a 404-bound
 * model string to the NVIDIA API.
 *
 * Keep in sync with SUPPORTED_MODELS in src/actions/credentials.ts and
 * the specialist-node.tsx UI list.
 */
const KNOWN_VALID_MODELS = new Set([
  // NVIDIA Nemotron
  "nvidia/llama-3.3-nemotron-super-49b-v1",
  "nvidia/llama-3.3-nemotron-super-49b-v1.5",
  "nvidia/llama-3.1-nemotron-ultra-253b-v1",
  "nvidia/nemotron-4-340b-instruct",
  "nvidia/llama-3.1-nemotron-70b-instruct",
  "nvidia/llama-3.1-nemotron-51b-instruct",
  "nvidia/nemotron-nano-3-30b-a3b",
  "nvidia/llama-3.1-nemotron-nano-8b-v1",
  "nvidia/nemotron-mini-4b-instruct",
  "nvidia/mistral-nemo-minitron-8b-8k-instruct",
  // Meta Llama
  "meta/llama-4-maverick-17b-128e-instruct",
  "meta/llama-4-scout-17b-16e-instruct",
  "meta/llama-3.3-70b-instruct",
  "meta/llama-3.1-405b-instruct",
  "meta/llama-3.1-70b-instruct",
  "meta/llama-3.1-8b-instruct",
  // DeepSeek
  "deepseek-ai/deepseek-r1",
  "deepseek-ai/deepseek-v3.2",
  "deepseek-ai/deepseek-v3.1",
  "deepseek-ai/deepseek-r1-distill-qwen-32b",
  "deepseek-ai/deepseek-r1-distill-llama-8b",
  // Mistral
  "mistralai/mistral-large-3-675b-instruct-2512",
  "mistralai/mistral-large-2-instruct",
  "mistralai/mistral-medium-3-instruct",
  "mistralai/mistral-small-3.1-24b-instruct-2503",
  "mistralai/ministral-14b-instruct-2512",
  "mistralai/codestral-22b-instruct-v0.1",
  "mistralai/mixtral-8x22b-instruct-v0.1",
  "mistralai/mistral-nemotron",
  "nv-mistralai/mistral-nemo-12b-instruct",
  // Qwen
  "qwen/qwen3.5-397b-a17b",
  "qwen/qwen3.5-122b-a10b",
  "qwen/qwq-32b",
  "qwen/qwen3-coder-480b-a35b-instruct",
  "qwen/qwen3-next-80b-a3b-instruct",
  "qwen/qwen2.5-72b-instruct",
  "qwen/qwen2.5-coder-32b-instruct",
  // Google Gemma
  "google/gemma-4-31b-it",
  "google/gemma-3-27b-it",
  "google/gemma-3-12b-it",
  "google/gemma-3-4b-it",
  // Microsoft Phi
  "microsoft/phi-4-mini-instruct",
  "microsoft/phi-3.5-moe-instruct",
  "microsoft/phi-3.5-mini-instruct",
  // Other NIM
  "moonshotai/kimi-k2-instruct",
  "openai/gpt-oss-120b",
  "ibm/granite-3.3-8b-instruct",
  // OpenAI
  "gpt-4o-mini",
  "gpt-4o",
  "o1",
  "o3",
  // Anthropic
  "claude-3-5-haiku-20241022",
  "claude-3-5-sonnet-20241022",
  // Google Gemini
  "gemini-2.0-flash",
  "gemini-1.5-pro",
  // OpenRouter
  "openrouter/auto",
])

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
  // Resolve model: node selection → user default → hardcoded fallback
  //
  // Two conditions require resolution:
  //   1. selectedModel is falsy (null/undefined) — node was added before any model was chosen
  //   2. selectedModel is a non-empty string that is NOT in KNOWN_VALID_MODELS — the node was
  //      saved while a now-defunct model was the default (e.g. "nemotron-3-super-120b-a12b").
  //      Rather than propagating the bad model string to the NVIDIA API (which returns 404),
  //      we silently remap to the user's current default (or the hardcoded fallback).
  if (!nodeData.selectedModel || !KNOWN_VALID_MODELS.has(nodeData.selectedModel)) {
    if (nodeData.selectedModel && !KNOWN_VALID_MODELS.has(nodeData.selectedModel)) {
      console.warn(
        `[agent-runner] Node "${node.id}" has unknown model "${nodeData.selectedModel}" — remapping to user default.`
      )
    }
    // Models that were once defaults but are now defunct/404-bound.
    // Kept in sync with OUTDATED_DEFAULTS in src/actions/credentials.ts.
    // NOTE: We cannot call getDefaultModel() here (worker context — no HTTP session).
    // We inline the same migration logic using the userId already available.
    const OUTDATED_DB_DEFAULTS = new Set([
      "gpt-4o-mini",
      "meta/llama-3.3-70b-instruct",
      "nemotron-3-super-120b-a12b",
      // Removed from NVIDIA NIM catalog
      "nvidia/llama-3.1-nemotron-70b-instruct",
    ])
    try {
      const [user] = await db.select({ defaultModel: users.defaultModel })
        .from(users).where(eq(users.id, userId)).limit(1)
      let resolvedDefault = user?.defaultModel ?? DEFAULT_MODEL
      if (OUTDATED_DB_DEFAULTS.has(resolvedDefault)) {
        console.warn(
          `[agent-runner] User ${userId} has outdated DB defaultModel "${resolvedDefault}" — remapping to ${DEFAULT_MODEL}.`
        )
        resolvedDefault = DEFAULT_MODEL
        // Persist the corrected default so subsequent runs don't re-hit this path.
        await db.update(users)
          .set({ defaultModel: DEFAULT_MODEL, updatedAt: new Date() })
          .where(eq(users.id, userId))
      }
      nodeData.selectedModel = resolvedDefault
    } catch {
      nodeData.selectedModel = DEFAULT_MODEL
    }
  }

  // Step 2: Build the system prompt from multiple sources
  //
  // Priority order:
  //   1. plugin.json `systemPrompt` — the plugin's core identity and behavioral rules
  //   2. Skill content from skills/*/SKILL.md — domain-specific knowledge and guidance
  //   3. Jurisdiction prefix — silent compliance context
  //   4. Custom skill modifiers — user-configured behavioral overlays
  //
  // Previously only skill content was used. Most plugins (101/120) define their
  // identity in systemPrompt but have no skill files, resulting in an empty
  // system prompt and nodes that "do their own thing" ignoring their role.

  // 2a: Load the plugin's systemPrompt from plugin.json (the plugin's identity)
  let pluginPrompt: string | null = null
  try {
    pluginPrompt = await loadPluginSystemPrompt(nodeData.pluginId)
  } catch {
    // Non-fatal — fall through to skill content
  }

  // 2b: Load skill content (domain knowledge from SKILL.md files)
  let skillContent = ""
  try {
    const skill = nodeData.selectedSkill
      ? await loadSkillContent(nodeData.pluginId, nodeData.selectedSkill)
      : await loadAllSkillsContent(nodeData.pluginId)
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

  const systemPrompt = parts.join("\n\n")

  // Step 2f: Inject Logic-MD reasoning scaffold (if middleware provided and config exists)
  // When logicMiddleware is undefined or compile() returns null, finalSystemPrompt === systemPrompt
  // — the execution path is byte-for-byte identical to today (SDK-03 backward compat guarantee).
  //
  // We capture the compiled step and merged spec here so Step 5 can reuse them for quality gate
  // enforcement without making duplicate filesystem calls.
  let finalSystemPrompt = systemPrompt
  let compiledStep: import('@logic-md/core').CompiledStep | null = null
  let mergedSpecForGates: import('@logic-md/core').LogicSpec | null = null
  if (logicMiddleware) {
    try {
      compiledStep = await logicMiddleware.compile(
        nodeData.pluginId,
        nodeData.logicConfig  // per-node override from SpecialistNodeData
      )
      if (compiledStep) {
        // Append compiled scaffold after existing system prompt (per user decision)
        finalSystemPrompt = systemPrompt + '\n\n' + compiledStep.systemPromptSegment
        // Pre-load the merged spec for quality gate extraction (served from cache — no extra I/O)
        mergedSpecForGates = await logicMiddleware.getMergedSpec(nodeData.pluginId, nodeData.logicConfig)
      }
    } catch (err) {
      console.warn('[agent-runner] Logic middleware compile failed, proceeding without scaffold:', err)
    }
  }

  // Step 2g: Initialize trace collector (when logic middleware produced a compiled step)
  // Only instantiated when a compiled step exists — zero overhead for workflows without LOGIC.md (SDK-03).
  let traceCollector: TraceCollector | null = null
  if (compiledStep && mergedSpecForGates && logicMiddleware) {
    traceCollector = new TraceCollector(node.id, nodeData.pluginId)
    const traceMeta = logicMiddleware.getTraceMetadata(compiledStep, mergedSpecForGates)
    traceCollector.addStepFromCompiled(compiledStep, traceMeta.strategy)
    traceCollector.recordAvailableBranches(
      compiledStep.metadata.stepName,
      traceMeta.availableBranches
    )
  }

  // Step 3: Build the user message with clear framing
  //
  // Two responsibilities:
  //   a) Tell the LLM to PRODUCE a concrete artifact (not describe what it would do)
  //   b) When receiving upstream output, frame it as DATA to consume and transform
  //
  // When the node has logicConfig.contracts.outputs, append output format instructions
  // so the LLM knows exactly what fields to produce. This is the bridge between
  // the contract definitions in templates and actual structured execution output.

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

  let prompt: string
  if (previousOutput) {
    prompt = inputContextBlock
      ? `## Input Data\n\n${previousOutput}\n\n${inputContextBlock}${outputFormatBlock}`
      : `## Input Data\n\nThe previous specialist in this workflow produced the following output:\n\n${previousOutput}\n\nUse this data to complete your task.${outputFormatBlock}`
  } else {
    prompt = `You are the first node in this workflow. Produce your initial output based on your role and instructions above.${outputFormatBlock}`
  }

  // Step 4: Record start time
  const startMs = Date.now()

  // Step 5: Execute LLM call with optional quality gate enforcement
  //
  // When quality gates are compiled into the step, wrap the LLM call in a retry loop.
  // The loop respects max_retries from the retry policy and dispatches to
  // escalate/fallback when gates are exhausted.
  //
  // When no quality gates exist, falls through to single-call path — zero
  // behavioral change for workflows without quality gates (SDK-03).
  let resultText: string
  let resultUsage = { promptTokens: 0, completionTokens: 0 }

  // Determine whether quality gates need enforcement
  const gateOpts = (compiledStep && mergedSpecForGates && logicMiddleware)
    ? logicMiddleware.getQualityGateOpts(node.id, compiledStep, mergedSpecForGates, onEvent)
    : null

  if (gateOpts && gateOpts.gates.length > 0) {
    // Quality gates present — wrap LLM call in retry loop
    const gateResult = await runWithQualityGates(gateOpts, async (attemptNumber) => {
      const llmResult = await callLLM({
        userId,
        model: nodeData.selectedModel!,
        system: finalSystemPrompt,
        prompt: attemptNumber > 1
          ? `${prompt}\n\n[RETRY ATTEMPT ${attemptNumber}] Previous output failed quality checks. Please review and improve your response.`
          : prompt,
        signal,
        onChunk: (textDelta) => {
          void onEvent({ event: "node:chunk", nodeId: node.id, textDelta })
        },
      })
      // Accumulate tokens across attempts
      resultUsage.promptTokens += llmResult.usage.promptTokens
      resultUsage.completionTokens += llmResult.usage.completionTokens
      return llmResult.text
    })

    resultText = gateResult.output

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
  } else {
    // No quality gates — single LLM call (existing behavior)
    const llmResult = await callLLM({
      userId,
      model: nodeData.selectedModel,
      system: finalSystemPrompt,
      prompt,
      signal,
      onChunk: (textDelta) => {
        // Fire-and-forget: onEvent is async but we don't await in onChunk
        // to avoid blocking the streaming pipeline. Errors from publish are
        // non-fatal — the chunk was still generated.
        void onEvent({ event: "node:chunk", nodeId: node.id, textDelta })
      },
    })
    resultText = llmResult.text
    resultUsage = llmResult.usage

    // Record single attempt in trace (no retries on no-gate path)
    if (traceCollector) {
      traceCollector.setRetryAttempts(1)
    }
  }

  // Step 5b: Validate output against declared contract (MW-05)
  // When logicMiddleware is present and the merged LOGIC.md declares
  // contracts.outputs, validate the LLM response. On failure, emit a
  // contract-violation event and throw to prevent malformed data downstream.
  if (logicMiddleware) {
    try {
      const validation = await logicMiddleware.validateOutput(
        nodeData.pluginId,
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
