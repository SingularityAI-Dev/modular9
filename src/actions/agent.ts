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
  const userId = await getSessionUserId()

  try {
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
    const timeoutId = setTimeout(() => controller.abort(), 25000)

    const result = await callLLM({
      userId,
      model: AGENT_MODEL,
      system: systemPrompt,
      prompt,
      signal: controller.signal
    })

    clearTimeout(timeoutId)

    if (!result.text) throw new Error("Empty response from AI")

    const jsonMatch = result.text.match(/\{[\s\S]*\}/)
    if (jsonMatch) {
      return JSON.parse(jsonMatch[0]) as AgentResponse
    }

    return { 
      message: "AI response formatting error.",
      summary: "### Response\n" + result.text 
    }
  } catch (error: any) {
    console.error("Agent chat error:", error)
    return { 
      message: "The agent request failed.",
      summary: `### Error\n${error.message}`
    }
  }
}
