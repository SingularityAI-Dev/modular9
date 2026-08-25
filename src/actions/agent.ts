'use server'

import { getSessionUserId } from "@/lib/auth"
import { loadEnabledPlugins } from "@/lib/plugins/registry"
import { callLLM } from "@/lib/execution/llm-gateway"
import { pickComposerModel } from "@/lib/execution/default-model"
import { CUSTOM_SKILLS } from "@/lib/custom-skills"
import { buildComposerSystemPrompt } from "@/lib/composer/system-prompt"
import { repairTriggerInvariant, normalizeGraphChanges } from "@/lib/composer/repair-trigger"
import { buildCanvasContext } from "@/lib/composer/canvas-context"
import { parseAgentJson } from "@/lib/composer/parse-response"
import {
  composerLlmErrorCard,
  emptyResponseCard,
  malformedResponseCard,
  unformattedResponseCard,
  unexpectedErrorCard,
} from "@/lib/composer/error-cards"
import { withUserScope } from "@/lib/db/scoped"
import { encryptedCredentials } from "@/lib/db/schema"
import { eq } from "drizzle-orm"
import type { AgentResponse, CompressedNode, CompressedEdge } from "@/lib/composer/types"

export type { AgentResponse } from "@/lib/composer/types"

/**
 * Credential-aware Composer model: route DAG generation to a reliable BYOK
 * provider the user actually holds, instead of staying captive to the
 * timeout-prone shared NIM endpoint. Reliability-first (anthropic → openai),
 * the inverse of the look-ahead filter's free-first ordering — the Composer is
 * a quality-critical, one-shot structured-JSON step where a saturated endpoint
 * kills the whole generation. Curated models only (see COMPOSER_MODELS); never
 * the user's arbitrary default, which may be a weak/reasoning model that
 * corrupts the JSON. Falls back to the NIM default when no strong key exists.
 *
 * Stays here (not in default-model.ts): that module is imported by client
 * components, and this function touches the DB driver.
 */
async function resolveComposerModel(userId: string): Promise<string> {
  const credentials = await withUserScope(userId, (tx) =>
    tx
      .select({ provider: encryptedCredentials.provider })
      .from(encryptedCredentials)
      .where(eq(encryptedCredentials.userId, userId))
  )
  return pickComposerModel(new Set(credentials.map((c) => c.provider)))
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

    const { isRefinement, canvasContext, refinementInstructions } =
      buildCanvasContext(currentNodes, currentEdges)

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
      return composerLlmErrorCard(llmError, String(timeout / 1000))
    } finally {
      clearTimeout(timeoutId)
    }

    if (!result.text) return emptyResponseCard()

    const outcome = parseAgentJson(result.text)
    if (outcome.status === "ok") {
      const parsed = outcome.parsed
      // Coerce unknown node types + repair edge handles FIRST (so trigger
      // wiring sees registered types and canonical handles), then enforce the
      // trigger invariant.
      parsed.changes = repairTriggerInvariant(normalizeGraphChanges(parsed.changes))
      return parsed
    }
    if (outcome.status === "invalid") {
      console.error("[Agent] JSON parse failed after repair")
      console.error("[Agent] Raw LLM output (first 500 chars):", result.text.slice(0, 500))
      return malformedResponseCard(result.text)
    }
    return unformattedResponseCard(result.text)
  } catch (error) {
    // Outermost catch — handles getSessionUserId, loadPlugins, etc.
    console.error("Agent chat error:", error)
    return unexpectedErrorCard(error)
  }
}
