'use server'

import { getSessionUserId } from "@/lib/auth"
import { loadEnabledPlugins } from "@/lib/plugins/registry"
import { callLLM } from "@/lib/execution/llm-gateway"
import { pickComposerModelFromCatalog, DEFAULT_COMPOSER_MODEL, COMPOSER_JSON_UNSAFE_PATTERN } from "@/lib/execution/default-model"
import { getUserModelCatalog } from "@/lib/models/catalog"
import { parseModelRef, qualifyModel } from "@/lib/models/providers"
import { db } from "@/lib/db"
import { users } from "@/lib/db/schema"
import { eq } from "drizzle-orm"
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
import type { AgentResponse, CompressedNode, CompressedEdge } from "@/lib/composer/types"

export type { AgentResponse } from "@/lib/composer/types"

/**
 * Credential-aware Composer model: route DAG generation to the most reliable
 * provider the tenant can actually reach, chosen from their LIVE catalog.
 *
 * Previously this picked from a two-entry curated table (anthropic → openai)
 * and otherwise fell back to a NIM model, so a tenant holding only a Gemini or
 * OpenRouter key was sent to an endpoint they had no key for, and every
 * Composer call failed with MissingCredentialError. Preference order and the
 * reasoning-model exclusions live in COMPOSER_MODEL_PREFERENCES; matching is by
 * model FAMILY against the catalog, so a pinned id can never rot again (it was
 * a pinned id, qwen3-coder-480b, that left the NIM catalog unnoticed).
 *
 * Stays here (not in default-model.ts): that module is imported by client
 * components, and the catalog touches the DB driver.
 */
async function resolveComposerModel(userId: string): Promise<string> {
  try {
    const groups = await getUserModelCatalog(userId)
    const allowed = new Set(groups.flatMap((g) => g.models.map((m) => m.value)))

    // 1. Respect the user's explicit default model when their catalog can run
    //    it. The Composer used to IGNORE the user's selection and always pick
    //    its own curated model, so changing the model in Settings did nothing
    //    and a bad auto-pick could not be worked around. Now the user is in
    //    control; the curated pick is only the fallback when no default is set.
    const [user] = await db
      .select({ defaultModel: users.defaultModel })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1)
    const userDefault = user?.defaultModel ?? ""
    if (userDefault) {
      const { provider, model } = parseModelRef(userDefault)
      // Honour the default when the catalog can run it and it can actually
      // produce the one-shot JSON. Only reasoning / non-chat models are
      // rejected here (they corrupt the parse); a ":free" or preview default is
      // the user's informed choice and IS honoured, so a free OpenRouter model
      // can drive the Composer. The AUTO pick (step 2) still avoids :free.
      if (allowed.has(qualifyModel(provider, model)) && !COMPOSER_JSON_UNSAFE_PATTERN.test(model)) {
        return userDefault
      }
    }

    // 2. Curated auto-pick: reliable, non-reasoning, non-free, non-preview.
    return pickComposerModelFromCatalog(groups) ?? DEFAULT_COMPOSER_MODEL
  } catch {
    // A provider outage must not take the Composer down with it: fall back to
    // the platform default, which surfaces MissingCredentialError exactly as
    // the pre-catalog code did when the tenant holds no usable key.
    return DEFAULT_COMPOSER_MODEL
  }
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
