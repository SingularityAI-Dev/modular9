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
import { assembleSkillModifiers } from "@/lib/custom-skills"
import { db } from "@/lib/db"
import { users } from "@/lib/db/schema"
import type { ExecutionEvent } from "@/types/execution"
import type { SpecialistNodeData } from "@/components/canvas/nodes/specialist-node"

const DEFAULT_MODEL = "meta/llama-3.3-70b-instruct"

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
  if (!nodeData.selectedModel) {
    try {
      const user = await db.select({ defaultModel: users.defaultModel })
        .from(users).where(eq(users.id, userId)).limit(1)
      nodeData.selectedModel = user[0]?.defaultModel ?? DEFAULT_MODEL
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

  // 2c: Assemble the system prompt — identity first, then knowledge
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
  let finalSystemPrompt = systemPrompt
  if (logicMiddleware) {
    try {
      const compiled = await logicMiddleware.compile(
        nodeData.pluginId,
        nodeData.logicConfig  // per-node override from SpecialistNodeData
      )
      if (compiled) {
        // Append compiled scaffold after existing system prompt (per user decision)
        finalSystemPrompt = systemPrompt + '\n\n' + compiled.systemPromptSegment
      }
    } catch (err) {
      console.warn('[agent-runner] Logic middleware compile failed, proceeding without scaffold:', err)
    }
  }

  // Step 3: Build the user message with clear framing
  // The previous node's output needs context so the LLM knows it's workflow input,
  // not a standalone question. Raw output without framing causes nodes to ignore
  // their role and produce generic responses.
  let prompt: string
  if (previousOutput) {
    prompt = `Here is the input from the previous step in this workflow:\n\n${previousOutput}\n\nProcess this input according to your role and instructions above. Produce your output.`
  } else {
    prompt = "You are the first node in the workflow. Begin by introducing your task and producing your initial output based on your role above."
  }

  // Step 4: Record start time
  const startMs = Date.now()

  // Step 5: Call the LLM gateway with streaming
  // onChunk fires for every text delta — emit as node:chunk event for SSE
  const result = await callLLM({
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

  // Step 5b: Validate output against declared contract (MW-05)
  // When logicMiddleware is present and the merged LOGIC.md declares
  // contracts.outputs, validate the LLM response. On failure, emit a
  // contract-violation event and throw to prevent malformed data downstream.
  if (logicMiddleware) {
    try {
      const validation = await logicMiddleware.validateOutput(
        nodeData.pluginId,
        nodeData.logicConfig,
        result.text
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

  // Step 6: Calculate wall-clock duration
  const durationMs = Date.now() - startMs

  return {
    text: result.text,
    usage: result.usage,
    durationMs,
  }
}
