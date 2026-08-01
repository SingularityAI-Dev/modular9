'use server'

import { getSessionUserId } from "@/lib/auth"
import { loadEnabledPlugins } from "@/lib/plugins/registry"
import { callLLM } from "@/lib/execution/llm-gateway"
import { pickComposerModel } from "@/lib/execution/default-model"
import { CUSTOM_SKILLS } from "@/lib/custom-skills"
import { buildComposerSystemPrompt } from "@/lib/composer/system-prompt"
import { repairTriggerInvariant, normalizeGraphChanges } from "@/lib/composer/repair-trigger"
import { db } from "@/lib/db"
import { encryptedCredentials } from "@/lib/db/schema"
import { eq } from "drizzle-orm"
import type { Node, Edge } from "@xyflow/react"
import { getErrorMessage, getErrorName, getErrorStatus } from "@/lib/error-message"

export interface AgentResponse {
  message: string
  summary: string
  changes?: {
    nodes?: Node[]
    edges?: Edge[]
  }
}

/**
 * Credential-aware Composer model: route DAG generation to a reliable BYOK
 * provider the user actually holds, instead of staying captive to the
 * timeout-prone shared NIM endpoint. Reliability-first (anthropic → openai),
 * the inverse of the look-ahead filter's free-first ordering — the Composer is
 * a quality-critical, one-shot structured-JSON step where a saturated endpoint
 * kills the whole generation. Curated models only (see COMPOSER_MODELS); never
 * the user's arbitrary default, which may be a weak/reasoning model that
 * corrupts the JSON. Falls back to the NIM default when no strong key exists.
 */
async function resolveComposerModel(userId: string): Promise<string> {
  const credentials = await db
    .select({ provider: encryptedCredentials.provider })
    .from(encryptedCredentials)
    .where(eq(encryptedCredentials.userId, userId))
  return pickComposerModel(new Set(credentials.map((c) => c.provider)))
}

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

    // Pick the Composer model from the user's reliable BYOK keys before anything
    // else — falls back to the NIM default when no strong key is configured.
    const agentModel = await resolveComposerModel(userId)

    const plugins = await loadEnabledPlugins()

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

    // Pre-filter + slim the plugin/skill catalogs to the entries relevant to
    // THIS prompt (lexical only, no extra LLM call). See system-prompt.ts.
    const { systemPrompt, selectedPlugins, selectedSkills } = buildComposerSystemPrompt({
      prompt,
      plugins,
      customSkills: CUSTOM_SKILLS,
      canvasContext,
      refinementInstructions,
    })

    const mode = isRefinement ? 'refinement' : 'greenfield'
    console.log(`[Agent] Calling ${agentModel} for ${mode} (${currentNodes.length} existing nodes)`)
    console.log(`[Agent] System prompt: ${selectedPlugins.length}/${plugins.length} plugins, ${selectedSkills.length}/${CUSTOM_SKILLS.length} custom skills, ${systemPrompt.length} bytes`)
    console.log(`[Agent] Selected plugins: ${selectedPlugins.map((p) => p.id).join(', ')}`)

    // Refinement needs more headroom — the model must parse the existing canvas
    // AND re-emit the complete graph. A 15-node canvas legitimately exceeds 90s
    // when NIM is under load (observed 2026-06-04: two back-to-back aborts at
    // 90s on a 15-node refinement). 180s fits Vercel's 300s function ceiling.
    const timeout = isRefinement ? 180000 : 60000
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), timeout)
    const timeoutLabel = String(timeout / 1000)

    let result
    try {
      result = await callLLM({
        userId,
        model: agentModel,
        system: systemPrompt,
        prompt,
        // Composer graphs for complex cards exceed the 4096 gateway default and
        // truncate mid-JSON. Raise the ceiling for the agent path only — the
        // gateway default is unchanged for all other callers.
        maxOutputTokens: 8192,
        signal: controller.signal
      })
    } catch (llmError) {
      clearTimeout(timeoutId)
      const msg = getErrorMessage(llmError) || "Unknown error"

      // Detect missing API key
      if (msg.includes("No nvidia API key") || msg.includes("No openai API key") || msg.includes("No anthropic API key")) {
        console.error("[Agent] Missing API key:", msg)
        return {
          message: "No NVIDIA NIM API key found. Add one in Settings → API Keys.",
          summary: "### Missing API Key\nThe AI Agent requires an **NVIDIA NIM API key** to build workflows.\n\nGo to **Settings → API Keys** and add your free NVIDIA NIM key.\n\nYou can get one at [build.nvidia.com](https://build.nvidia.com)."
        }
      }

      // Detect timeout / abort
      if (getErrorName(llmError) === "AbortError" || msg.includes("abort")) {
        console.error("[Agent] Request timed out")
        return {
          message: "The AI request timed out. Try a simpler prompt or check your connection.",
          summary: `### Request Timed Out\nThe NVIDIA NIM API did not respond within ${timeoutLabel} seconds.\n\nThis can happen with complex prompts or when the API is under heavy load. Try again with a simpler description.`
        }
      }

      // Detect NVIDIA API error — classify by the HTTP status the gateway
      // attaches to the error object, never by parsing the response body.
      if (msg.includes("NVIDIA API Error")) {
        console.error("[Agent] NVIDIA API error:", msg)
        const status = getErrorStatus(llmError)
        if (status === 401 || status === 403) {
          return {
            message: "NVIDIA API key is invalid or expired. Update it in Settings → API Keys.",
            summary: "### Invalid API Key\nYour NVIDIA NIM API key was rejected (HTTP " + status + ").\n\nGo to **Settings → API Keys**, delete the current key, and add a valid one.\n\nGet a free key at [build.nvidia.com](https://build.nvidia.com)."
          }
        }
        if (status === 429) {
          return {
            message: "NVIDIA rate limit hit. Wait a moment and try again — your API key is fine.",
            summary: "### NVIDIA Rate Limit (HTTP 429)\nYour NVIDIA NIM key hit its request rate limit. This is temporary and **not an API key problem**.\n\nWait a minute and run the prompt again. If it keeps happening, the workflow may be making too many parallel calls for your key tier."
          }
        }
        if (status != null && status >= 500) {
          return {
            message: "NVIDIA NIM is at capacity or having issues. Retry in a few minutes — your API key is fine.",
            summary: `### NVIDIA NIM Unavailable (HTTP ${status})\nNVIDIA's servers refused the request — usually the model endpoint is at capacity. This is transient and **not an API key problem**.\n\nRetry in a few minutes, or switch the workflow to a different NIM model if it persists.`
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
      raw = raw.replace(/(?<=[:,[{]\s*)'([^']*)'/g, '"$1"')
      // 4. Remove trailing commas before } or ]
      raw = raw.replace(/,\s*([}\]])/g, "$1")

      try {
        const parsed = JSON.parse(raw) as AgentResponse
        // Coerce unknown node types + repair edge handles FIRST (so trigger
        // wiring sees registered types and canonical handles), then enforce the
        // trigger invariant.
        parsed.changes = repairTriggerInvariant(normalizeGraphChanges(parsed.changes))
        return parsed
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
  } catch (error) {
    // Outermost catch — handles getSessionUserId, loadPlugins, etc.
    console.error("Agent chat error:", error)
    const msg = getErrorMessage(error) || "Unknown error"
    return {
      message: "Something went wrong. Check the Agent Summary for details.",
      summary: `### Unexpected Error\n${msg}\n\nIf this persists, try refreshing the page.`
    }
  }
}
