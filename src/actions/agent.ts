'use server'

import { getSessionUserId } from "@/lib/auth"
import { loadPlugins } from "@/lib/plugins/registry"
import { callLLM } from "@/lib/execution/llm-gateway"
import type { Node, Edge } from "@xyflow/react"

export interface AgentResponse {
  message: string
  summary: string
  changes?: {
    nodes?: Node[]
    edges?: Edge[]
  }
}

const AGENT_MODEL = "meta/llama-3.3-70b-instruct"

export async function chatWithAgent(
  prompt: string,
  currentNodes: Node[],
  currentEdges: Edge[]
): Promise<AgentResponse> {
  try {
    const userId = await getSessionUserId()

    const plugins = await loadPlugins()
    const pluginContexts = plugins.map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description,
      color: p.color,
      icon: p.icon,
      skills: p.skills
    }))

    const systemPrompt = `You are the Vulpin Agent, an expert AI workflow architect.
Your goal is to build COMPLETE, connected workflows based on user requirements.

AVAILABLE PLUGINS:
${JSON.stringify(pluginContexts)}

CRITICAL RULES FOR WORKFLOWS:
1. START WITH A TRIGGER: Every workflow MUST start with a "trigger" node (type: "trigger").
2. CONNECT EVERYTHING: Use edges to connect nodes. Nodes MUST be connected from sourceHandle "out" to targetHandle "in".
3. USE FILTERS: Every edge between nodes SHOULD have a look-ahead filter. Add this to the edge "data": { "filterEnabled": true, "filterInstruction": "Brief rule for when to follow this path" }.
4. SKILL SELECTION: Leave "selectedSkill" as null (default) — the plugin uses ALL its skills automatically. Only set a specific skill if the user explicitly asks to narrow focus.

NODE STRUCTURES:
- Trigger: { id: "uuid", type: "trigger", position: {x,y}, data: { type: "chat"|"cron"|"webhook", config: {}, enabled: true } }
- Specialist: { id: "uuid", type: "specialist", position: {x,y}, data: { pluginId, pluginName, pluginColor, pluginIcon, skills, selectedSkill, status: "idle" } }

EDGE STRUCTURE:
- { id: "uuid", source: "node-id", target: "node-id", sourceHandle: "out", targetHandle: "in", data: { filterEnabled: true, filterInstruction: "..." } }

LAYOUT:
Linear flow, left-to-right. Spacing: x+350px. New row every 3 nodes.

RESPONSE:
Return JSON ONLY. No preamble.
{
  "message": "Short confirmation.",
  "summary": "Technical explanation.",
  "changes": { "nodes": [...], "edges": [...] }
}`

    console.log(`[Agent] Calling ${AGENT_MODEL} for a complete workflow build`)

    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), 90000)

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
          summary: "### Request Timed Out\nThe NVIDIA NIM API did not respond within 60 seconds.\n\nThis can happen with complex prompts or when the API is under heavy load. Try again with a simpler description."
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
      return JSON.parse(jsonMatch[0]) as AgentResponse
    }

    return {
      message: "AI response formatting error.",
      summary: "### Response\n" + result.text
    }
  } catch (error: any) {
    // Outermost catch — handles getSessionUserId, loadPlugins, JSON parse failures, etc.
    console.error("Agent chat error:", error)
    const msg = error?.message ?? "Unknown error"
    return {
      message: "Something went wrong. Check the Agent Summary for details.",
      summary: `### Unexpected Error\n${msg}\n\nIf this persists, try refreshing the page.`
    }
  }
}
