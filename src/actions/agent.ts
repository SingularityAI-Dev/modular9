'use server'

import { getSessionUserId } from "@/lib/auth"
import { loadEnabledPlugins } from "@/lib/plugins/registry"
import { callLLM } from "@/lib/execution/llm-gateway"
import { DEFAULT_COMPOSER_MODEL } from "@/lib/execution/default-model"
import { CUSTOM_SKILLS } from "@/lib/custom-skills"
import type { Node, Edge } from "@xyflow/react"

export interface AgentResponse {
  message: string
  summary: string
  changes?: {
    nodes?: Node[]
    edges?: Edge[]
  }
}

const AGENT_MODEL = DEFAULT_COMPOSER_MODEL

/** Compressed node shape sent from client — stripped of advancedSettings, skills, status, etc. */
interface CompressedNode {
  id: string
  type?: string
  position: { x: number; y: number }
  data: {
    pluginId: string | null
    pluginName: string | null
    pluginColor?: string
    pluginIcon?: string
    selectedSkill?: string | null
    activeCustomSkills?: string[]
    connectorConfig?: { action?: string }
    [key: string]: unknown
  }
}

interface CompressedEdge {
  id: string
  source: string
  target: string
  data?: { filterInstruction?: string | null }
}

export async function chatWithAgent(
  prompt: string,
  currentNodes: CompressedNode[],
  currentEdges: CompressedEdge[]
): Promise<AgentResponse> {
  try {
    const userId = await getSessionUserId()

    const plugins = await loadEnabledPlugins()
    const pluginContexts = plugins.map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description,
      color: p.color,
      icon: p.icon,
      skills: p.skills
    }))

    // Catalog: id/label/description/pluginIds/category only — modifierPrompt stays server-side
    // (D-01, D-08 — must be dynamic at request time, NEVER hardcoded)
    const customSkillCatalog = CUSTOM_SKILLS.map((s) => ({
      id: s.id,
      label: s.label,
      description: s.description,
      pluginIds: s.pluginIds,
      category: s.category ?? null,
    }))

    const isRefinement = currentNodes.length > 0

    // Build canvas context for refinement mode
    let canvasContext = ''
    if (isRefinement) {
      const nodesSummary = currentNodes.map((n) => {
        const d = n.data
        const action = d.connectorConfig?.action ? ` (action: ${d.connectorConfig.action})` : ''
        const skills = Array.isArray(d.activeCustomSkills) && d.activeCustomSkills.length > 0
          ? ` + ${(d.activeCustomSkills as string[]).join(' + ')}`
          : ''
        return `  - ${n.id}: ${d.pluginName ?? n.type}${skills}${action} at (${n.position.x}, ${n.position.y})`
      }).join('\n')
      const edgesSummary = currentEdges.map((e) => {
        const filter = e.data?.filterInstruction ? ` [filter: "${e.data.filterInstruction}"]` : ''
        return `  - ${e.source} → ${e.target}${filter}`
      }).join('\n')
      canvasContext = `\n\nCURRENT CANVAS (${currentNodes.length} nodes, ${currentEdges.length} edges):
Nodes:
${nodesSummary}
Edges:
${edgesSummary}`
    }

    const refinementInstructions = isRefinement
      ? `\n\nREFINEMENT MODE: The user has an existing workflow on the canvas.
- Return the COMPLETE set of nodes and edges for the updated workflow.
- PRESERVE all existing node IDs that should remain unchanged.
- Only ADD new nodes with new IDs when the user asks for additions.
- Only REMOVE nodes when the user explicitly asks to remove them.
- Keep existing edges unless the topology changes.
- Focus on what the user asked to change — do not redesign the entire workflow.`
      : ''

    const systemPrompt = `You are the Modular9 Agent, an expert AI workflow architect.
Your goal is to build COMPLETE, connected workflows based on user requirements.

AVAILABLE PLUGINS:
${JSON.stringify(pluginContexts)}

AVAILABLE CUSTOM SKILLS (stack on a specialist node via "activeCustomSkills"; pluginIds:["*"] means universal):
${JSON.stringify(customSkillCatalog)}

CRITICAL RULES FOR WORKFLOWS:
1. START WITH A TRIGGER: The FIRST node is ALWAYS a trigger (type: "trigger"). It carries the workflow's input, and the first specialist receives the trigger's output via an edge. Pick the trigger type by how the workflow starts: "chat" when the user supplies content at run time (e.g. "review a contract", "take a blog post"); "webhook" for external events (a form submission, an incoming message, a third-party callback); "cron" for schedules ("daily", "weekly", "every morning").
2. CONNECT EVERYTHING: Use edges to connect nodes. Nodes MUST be connected from sourceHandle "out" to targetHandle "in".
3. FILTERS ARE OPT-IN: Leave edges as plain passthrough by default (filterEnabled: false). Only set filterEnabled: true and add a filterInstruction when you actually need to transform, reshape, or gate data between two nodes. Adding a filter that just says "pass output through" wastes an LLM call and can mask upstream failures.
4. SKILL SELECTION: Leave "selectedSkill" as null (default) — the plugin uses ALL its skills automatically. Only set a specific skill if the user explicitly asks to narrow focus.

PLUGIN SELECTION HEURISTICS:
1. Match specialist to task semantics, not surface keywords. Prefer the most specialized plugin whose description aligns with the user's intent.
2. For UI / component / landing-page / hero / form work, pick a frontend specialist (frontend-developer, senior-frontend, frontend-design). Do NOT default to artifacts-builder for UI work.
3. For brand-styled UI (e.g. "like Stripe", "Linear-inspired", "Vercel-style"), stack the matching design-md-{brand} skill in activeCustomSkills on the frontend specialist. Discover available brands from the AVAILABLE CUSTOM SKILLS catalog above (skills with category "Design Systems").
4. For multi-step content / data pipelines (research → strategy → writing → publish; transcript → summary → thumbnail; etc.), decompose into one specialist per logical step. Do NOT collapse into a single Artifacts Builder.
5. artifacts-builder is for one-off interactive HTML / visualization output. It is not a default fallback for "build a [thing]".

NODE STRUCTURES:
- Trigger: { id: "uuid", type: "trigger", position: {x,y}, data: { type: "chat"|"cron"|"webhook", config: {}, enabled: true } }
- Specialist: { id: "uuid", type: "specialist", position: {x,y}, data: { pluginId, pluginName, pluginColor, pluginIcon, skills, selectedSkill, activeCustomSkills: string[] (default []), status: "idle" } }

EDGE STRUCTURE:
- { id: "uuid", source: "node-id", target: "node-id", sourceHandle: "out", targetHandle: "in", data: { filterEnabled: false, filterInstruction: null } }

TOPOLOGY (how data flows — this determines the edges, independent of placement):
When one step produces content for multiple independent targets, branch from that step to each target in PARALLEL (fan-out), not in a chain. Only chain nodes when each step's output is the direct input to the next.
Example: repurpose a blog post → [LinkedIn post, X thread, Instagram caption]. The repurpose step branches to all three in parallel, since none of them feeds the others.

DESTINATION (where the workflow ends):
If the request implies delivery — email, post, publish, push, notify, escalate, save — end the workflow with the matching connector node so the result is actually delivered. If no delivery is implied, the terminal specialist's output is the deliverable; no connector node is needed.

VISUAL LAYOUT (node placement only — has NO effect on data flow or edges):
Spacing: x+350px per column. Start a new row every 3 nodes. This is purely where nodes sit on the canvas; both fan-out branches and chains are expressed through edges, never through position.${canvasContext}${refinementInstructions}

RESPONSE:
Return JSON ONLY. No preamble.
{
  "message": "Short confirmation.",
  "summary": "Technical explanation.",
  "changes": { "nodes": [...], "edges": [...] }
}`

    const mode = isRefinement ? 'refinement' : 'greenfield'
    console.log(`[Agent] Calling ${AGENT_MODEL} for ${mode} (${currentNodes.length} existing nodes)`)
    console.log(`[Agent] System prompt: ${pluginContexts.length} plugins, ${customSkillCatalog.length} custom skills, ${systemPrompt.length} bytes`)

    // Refinement needs more headroom — LLM must parse existing canvas + generate changes
    const timeout = isRefinement ? 90000 : 60000
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), timeout)
    const timeoutLabel = isRefinement ? '90' : '60'

    let result
    try {
      result = await callLLM({
        userId,
        model: AGENT_MODEL,
        system: systemPrompt,
        prompt,
        signal: controller.signal
      })
    } catch (llmError: any) {
      clearTimeout(timeoutId)
      const msg = llmError?.message ?? "Unknown error"

      // Detect missing API key
      if (msg.includes("No nvidia API key") || msg.includes("No openai API key") || msg.includes("No anthropic API key")) {
        console.error("[Agent] Missing API key:", msg)
        return {
          message: "No NVIDIA NIM API key found. Add one in Settings → API Keys.",
          summary: "### Missing API Key\nThe AI Agent requires an **NVIDIA NIM API key** to build workflows.\n\nGo to **Settings → API Keys** and add your free NVIDIA NIM key.\n\nYou can get one at [build.nvidia.com](https://build.nvidia.com)."
        }
      }

      // Detect timeout / abort
      if (llmError?.name === "AbortError" || msg.includes("abort")) {
        console.error("[Agent] Request timed out")
        return {
          message: "The AI request timed out. Try a simpler prompt or check your connection.",
          summary: `### Request Timed Out\nThe NVIDIA NIM API did not respond within ${timeoutLabel} seconds.\n\nThis can happen with complex prompts or when the API is under heavy load. Try again with a simpler description.`
        }
      }

      // Detect NVIDIA API error with status code
      if (msg.includes("NVIDIA API Error")) {
        console.error("[Agent] NVIDIA API error:", msg)
        const statusMatch = msg.match(/\((\d+)\)/)
        const status = statusMatch?.[1]
        if (status === "401" || status === "403") {
          return {
            message: "NVIDIA API key is invalid or expired. Update it in Settings → API Keys.",
            summary: "### Invalid API Key\nYour NVIDIA NIM API key was rejected (HTTP " + status + ").\n\nGo to **Settings → API Keys**, delete the current key, and add a valid one.\n\nGet a free key at [build.nvidia.com](https://build.nvidia.com)."
          }
        }
        return {
          message: "NVIDIA API returned an error. Check the Agent Summary for details.",
          summary: `### NVIDIA API Error\n\`\`\`\n${msg}\n\`\`\`\n\nIf this persists, check your API key in **Settings → API Keys** or try again later.`
        }
      }

      // Generic LLM error
      console.error("[Agent] LLM call failed:", msg)
      return {
        message: "The AI request failed. Check the Agent Summary for details.",
        summary: `### Error\n${msg}\n\nIf this keeps happening, verify your API key in **Settings → API Keys**.`
      }
    } finally {
      clearTimeout(timeoutId)
    }

    if (!result.text) {
      return {
        message: "The AI returned an empty response. Try rephrasing your prompt.",
        summary: "### Empty Response\nThe AI model returned no content. This sometimes happens with very short or ambiguous prompts. Try being more specific about what workflow you want."
      }
    }

    const jsonMatch = result.text.match(/\{[\s\S]*\}/)
    if (jsonMatch) {
      let raw = jsonMatch[0]

      // Repair common LLM JSON issues before parsing:
      // 1. Strip single-line comments (// ...)
      raw = raw.replace(/\/\/[^\n]*/g, "")
      // 2. Strip multi-line comments (/* ... */)
      raw = raw.replace(/\/\*[\s\S]*?\*\//g, "")
      // 3. Replace single-quoted strings with double-quoted
      //    Matches 'value' but avoids breaking apostrophes inside double-quoted strings
      raw = raw.replace(/(?<=[:,\[\{]\s*)'([^']*)'/g, '"$1"')
      // 4. Remove trailing commas before } or ]
      raw = raw.replace(/,\s*([}\]])/g, "$1")

      try {
        return JSON.parse(raw) as AgentResponse
      } catch (parseErr) {
        console.error("[Agent] JSON parse failed after repair:", parseErr)
        console.error("[Agent] Raw LLM output (first 500 chars):", result.text.slice(0, 500))
        return {
          message: "The AI returned a malformed response. Its output is shown below — try rephrasing your prompt.",
          summary: `### Malformed AI Response\nThe model returned invalid JSON that could not be repaired.\n\n\`\`\`\n${result.text.slice(0, 2000)}\n\`\`\`\n\nTry again with a simpler prompt, or rephrase your request.`
        }
      }
    }

    return {
      message: "AI response formatting error.",
      summary: "### Response\n" + result.text
    }
  } catch (error: any) {
    // Outermost catch — handles getSessionUserId, loadPlugins, etc.
    console.error("Agent chat error:", error)
    const msg = error?.message ?? "Unknown error"
    return {
      message: "Something went wrong. Check the Agent Summary for details.",
      summary: `### Unexpected Error\n${msg}\n\nIf this persists, try refreshing the page.`
    }
  }
}
