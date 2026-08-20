'use server'

import { loadEnabledPlugins } from "@/lib/plugins/registry"
import { DEFAULT_NVIDIA_MODEL } from "@/lib/execution/default-model"
import type { AgentResponse } from "@/actions/agent"
import { cookies } from "next/headers"
import { getErrorMessage, getErrorName } from "@/lib/error-message"

const AGENT_MODEL = DEFAULT_NVIDIA_MODEL
const DEMO_RATE_LIMIT = 3
const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000 // 1 hour

/**
 * Demo-specific agent action.
 * Uses a platform-level NVIDIA API key (no user auth required).
 * Rate-limited to 3 builds per hour via cookie.
 */
/** Parse the rate-limit cookie and drop entries older than the window. */
function readRecentBuilds(cookieValue: string | undefined, now: number): number[] {
  let builds: number[] = []
  if (cookieValue) {
    try {
      builds = JSON.parse(cookieValue) as number[]
    } catch { /* corrupted cookie, reset */ }
  }
  return builds.filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS)
}

export async function chatWithDemoAgent(
  prompt: string
): Promise<AgentResponse & { rateLimited?: boolean }> {
  // ── Rate limiting via cookie ──────────────────────────────
  const cookieStore = await cookies()
  const now = Date.now()
  const builds = readRecentBuilds(cookieStore.get("modular9-demo-builds")?.value, now)

  if (builds.length >= DEMO_RATE_LIMIT) {
    return {
      message: "You've reached the demo limit. Sign up free for unlimited builds.",
      summary: "### Demo Limit Reached\nYou can build up to 3 demo workflows per hour.\n\n[Sign up free](/register) to unlock unlimited builds.",
      rateLimited: true,
    }
  }

  // ── Resolve API key ───────────────────────────────────────
  const apiKey =
    process.env.NVIDIA_DEMO_API_KEY ??
    process.env.NVIDIA_API_KEY

  if (!apiKey) {
    return {
      message: "Demo is temporarily unavailable.",
      summary: "### Service Unavailable\nThe demo AI service is not configured. Please try again later or [sign up](/register) to use your own API key.",
    }
  }

  // ── Build prompt ──────────────────────────────────────────
  const plugins = await loadEnabledPlugins()
  const pluginContexts = plugins.map((p) => ({
    id: p.id,
    name: p.name,
    description: p.description,
    color: p.color,
    icon: p.icon,
    skills: p.skills,
  }))

  const systemPrompt = `You are the Modular9 Agent, an expert AI workflow architect.
Your goal is to build COMPLETE, connected workflows based on user requirements.

AVAILABLE PLUGINS:
${JSON.stringify(pluginContexts)}

CRITICAL RULES FOR WORKFLOWS:
1. START WITH A TRIGGER: Every workflow MUST start with a "trigger" node (type: "trigger").
2. CONNECT EVERYTHING: Use edges to connect nodes. Nodes MUST be connected from sourceHandle "out" to targetHandle "in".
3. FILTERS ARE OPT-IN: Leave edges as plain passthrough by default (filterEnabled: false). Only set filterEnabled: true and add a filterInstruction when you actually need to transform, reshape, or gate data between two nodes. Adding a filter that just says "pass output through" wastes an LLM call and can mask upstream failures.
4. SKILL SELECTION: Leave "selectedSkill" as null (default) — the plugin uses ALL its skills automatically. Only set a specific skill if the user explicitly asks to narrow focus.

NODE STRUCTURES:
- Trigger: { id: "uuid", type: "trigger", position: {x,y}, data: { type: "chat"|"cron"|"webhook", config: {}, enabled: true } }
- Specialist: { id: "uuid", type: "specialist", position: {x,y}, data: { pluginId, pluginName, pluginColor, pluginIcon, skills, selectedSkill, status: "idle" } }

EDGE STRUCTURE:
- { id: "uuid", source: "node-id", target: "node-id", sourceHandle: "out", targetHandle: "in", data: { filterEnabled: false, filterInstruction: null } }

LAYOUT:
Linear flow, left-to-right. Spacing: x+350px. New row every 3 nodes.

RESPONSE:
Return JSON ONLY. No preamble.
{
  "message": "Short confirmation.",
  "summary": "Technical explanation.",
  "changes": { "nodes": [...], "edges": [...] }
}`

  // ── Call NVIDIA NIM ────────────────────────────────────────
  try {
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), 90000)

    const response = await fetch(
      "https://integrate.api.nvidia.com/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: AGENT_MODEL,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: prompt },
          ],
          max_tokens: 4096,
          temperature: 0.1,
          stream: false,
        }),
        signal: controller.signal,
      }
    )
    clearTimeout(timeoutId)

    if (!response.ok) {
      const errorText = await response.text()
      console.error("[DemoAgent] NVIDIA API Error:", errorText)
      return {
        message: "The AI service returned an error. Please try again.",
        summary: `### Error\nNVIDIA API returned status ${response.status}.\n\nPlease try again or [sign up](/register) to use your own API key.`,
      }
    }

    const data = await response.json()
    const text = data.choices?.[0]?.message?.content || ""

    if (!text) {
      return {
        message: "The AI returned an empty response. Try rephrasing your prompt.",
        summary: "### Empty Response\nThe model returned no content. Try being more specific.",
      }
    }

    const jsonMatch = text.match(/\{[\s\S]*\}/)
    if (!jsonMatch) {
      return {
        message: "AI response formatting error.",
        summary: "### Response\n" + text,
      }
    }

    const parsed = JSON.parse(jsonMatch[0]) as AgentResponse

    // ── Record successful build in cookie ─────────────────
    builds.push(now)
    cookieStore.set("modular9-demo-builds", JSON.stringify(builds), {
      maxAge: 3600,
      path: "/",
      httpOnly: true,
      sameSite: "lax",
    })

    return parsed
  } catch (error) {
    console.error("[DemoAgent] Error:", error)

    if (getErrorName(error) === "AbortError") {
      return {
        message: "The request timed out. Try a simpler prompt.",
        summary: "### Timeout\nThe AI service did not respond in time. Try a shorter prompt.",
      }
    }

    return {
      message: "Something went wrong. Please try again.",
      summary: `### Error\n${getErrorMessage(error) || "Unknown error"}`,
    }
  }
}
