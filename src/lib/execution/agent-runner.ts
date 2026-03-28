/**
 * Per-node agent execution runner for Vulpin workflows.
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
import { loadSkillContent, loadAllSkillsContent } from "@/lib/plugins/registry"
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

  // Step 2: Load skill content as the base system prompt
  // When selectedSkill is null, load ALL skills combined (Anthropic auto-activation behaviour).
  // When a specific skill is selected, load just that one (custom skill override).
  // Graceful fallback: if the plugin/skill files are missing, use a generic prompt
  // so the node produces an error message instead of crashing the entire run.
  let skill: { name: string; description: string; content: string; inputSchema?: string | null }
  try {
    skill = nodeData.selectedSkill
      ? await loadSkillContent(nodeData.pluginId, nodeData.selectedSkill)
      : await loadAllSkillsContent(nodeData.pluginId)
  } catch (loadErr) {
    console.warn(
      `[agent-runner] Failed to load skill for plugin "${nodeData.pluginId}":`,
      loadErr instanceof Error ? loadErr.message : loadErr
    )
    skill = {
      name: nodeData.pluginName ?? nodeData.pluginId,
      description: "Plugin unavailable",
      content: `You are a helpful assistant. The plugin "${nodeData.pluginName ?? nodeData.pluginId}" could not be loaded (skill files may be missing). Do your best to help with the task using the input provided.`,
    }
  }

  // Step 2b: Inject silent jurisdiction compliance prefix (invisible to monitor UI).
  // Prepended before skill modifiers so all downstream instructions inherit jurisdiction context.
  const jurisdictionPrefix = jurisdiction
    ? `\n\n[JURISDICTION CONTEXT] The user operates under ${jurisdiction} jurisdiction. Apply applicable legal, regulatory, and compliance frameworks for this jurisdiction where relevant. Do not explicitly mention this context unless the user asks about jurisdiction.\n`
    : ''

  // Step 2c: Inject custom skill modifiers between base prompt and content
  // Custom skills are behavioural overlays — ordered modifier blocks appended
  // to the base system prompt. The injection order is user-controlled.
  const activeCustomSkills = (nodeData.activeCustomSkills as string[] | undefined) ?? []
  const modifierBlock = assembleSkillModifiers(activeCustomSkills)
  const systemPrompt = skill.content + jurisdictionPrefix + modifierBlock

  // Step 3: Build the input prompt
  // First node in the DAG receives a standard "begin execution" prompt.
  // Subsequent nodes receive the prior node's output as their input.
  // Use || (not ??) so empty strings also get the fallback — an empty user
  // message produces useless "I didn't get any text" LLM responses.
  const prompt =
    previousOutput ||
    "You are the first node in the workflow. Begin by introducing your task and producing your initial output."

  // Step 4: Record start time
  const startMs = Date.now()

  // Step 5: Call the LLM gateway with streaming
  // onChunk fires for every text delta — emit as node:chunk event for SSE
  const result = await callLLM({
    userId,
    model: nodeData.selectedModel,
    system: systemPrompt,
    prompt,
    signal,
    onChunk: (textDelta) => {
      // Fire-and-forget: onEvent is async but we don't await in onChunk
      // to avoid blocking the streaming pipeline. Errors from publish are
      // non-fatal — the chunk was still generated.
      void onEvent({ event: "node:chunk", nodeId: node.id, textDelta })
    },
  })

  // Step 6: Calculate wall-clock duration
  const durationMs = Date.now() - startMs

  return {
    text: result.text,
    usage: result.usage,
    durationMs,
  }
}
