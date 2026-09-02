/**
 * Single source of truth for default LLM model strings.
 *
 * Every file that needs a default model MUST import from here.
 * When a model is deprecated, change it in ONE place.
 */

export const DEFAULT_NVIDIA_MODEL = "nvidia/llama-3.3-nemotron-super-49b-v1"
export const DEFAULT_OPENAI_MODEL = "gpt-4o-mini"
export const DEFAULT_ANTHROPIC_MODEL = "claude-haiku-4-5-20251001"

/**
 * Anthropic models offered in every model picker (specialist node + settings).
 * SSOT — when Anthropic retires a model, change it HERE only. Pinning model
 * strings in pickers or the key-test probe is exactly what let the retired
 * claude-3-5-* IDs rot silently into 404s. The key test no longer references a
 * model at all (it probes GET /v1/models), so this list is the only place a
 * model string lives.
 */
export const ANTHROPIC_MODELS: ReadonlyArray<{ value: string; label: string }> = [
  { value: "claude-opus-4-8", label: "Claude Opus 4.8" },
  { value: "claude-sonnet-4-6", label: "Claude Sonnet 4.6" },
  { value: "claude-haiku-4-5-20251001", label: "Claude Haiku 4.5" },
]

/** Primary platform default — used as the fallback when no user/node model is set. */
export const DEFAULT_MODEL = DEFAULT_NVIDIA_MODEL

/** Summarizer model — used by the worker to generate workflow-level summaries after DAG completion (Phase 31 / WFS-02). */
export const DEFAULT_SUMMARIZER_MODEL = "meta/llama-3.3-70b-instruct"

/**
 * Composer DAG generation, last-resort fallback only.
 *
 * The live path is pickComposerModelFromCatalog below; this value is used when
 * the tenant's catalog is empty or unreachable, in which case callLLM surfaces
 * MissingCredentialError exactly as it did before the catalog existed.
 *
 * Non-reasoning by requirement: reasoning models (Nemotron reasoning variants,
 * deepseek) emit <think> blocks that blow the 60s greenfield timeout and corrupt
 * JSON parsing. See commit c89588c. The previous pin here was qwen3-coder-480b,
 * chosen in a 7-example bake-off and left in place after it stopped being served.
 */
export const DEFAULT_COMPOSER_MODEL = "nvidia/llama-3.3-nemotron-super-49b-v1"

/**
 * Composer model preferences, expressed as ordered PATTERNS matched against the
 * tenant's live catalog rather than pinned model ids.
 *
 * Two problems this solves at once. First, a pinned id rots: the Composer was
 * hard-pinned to qwen3-coder-480b until that model left the NIM catalog, and
 * nothing in the code noticed. Second, the fallback was NVIDIA-only, so a
 * tenant holding just a Gemini or OpenRouter key was routed to a NIM endpoint
 * they had no key for and every Composer call died with MissingCredentialError.
 *
 * Provider order is reliability-first (anthropic → openai → gemini → openrouter
 * → nvidia), the INVERSE of the look-ahead filter's free-first ordering: the
 * Composer is a quality-critical, one-shot structured-JSON step where a
 * saturated or weak endpoint kills the whole generation. Within a provider the
 * patterns are ordered best-first, and they deliberately match model FAMILIES
 * (sonnet, gpt-4, nemotron-super) so a version bump on the provider's side is
 * picked up automatically instead of going stale.
 *
 * Reasoning models are excluded on purpose: Nemotron/DeepSeek-class models emit
 * <think> blocks that blow the 60s greenfield timeout and corrupt JSON parsing
 * (commit c89588c).
 */
export const COMPOSER_MODEL_PREFERENCES: ReadonlyArray<{
  provider: string
  patterns: RegExp[]
}> = [
  { provider: "anthropic", patterns: [/sonnet/i, /opus/i, /haiku/i] },
  { provider: "openai", patterns: [/^gpt-4o$/i, /^gpt-4\.?\d*$/i, /^gpt-4/i, /^o3/i] },
  { provider: "gemini", patterns: [/pro$/i, /pro\b/i, /flash$/i, /flash\b/i] },
  {
    provider: "openrouter",
    patterns: [/^anthropic\/.*sonnet/i, /^openai\/gpt-4o$/i, /^openai\/gpt-4/i, /^google\/.*pro/i],
  },
  { provider: "nvidia", patterns: [/nemotron-super/i, /llama-3\.3-70b/i, /llama-4-maverick/i] },
]

/** Minimal shape the Composer resolver needs from the catalog. */
export interface ComposerCatalogGroup {
  provider: string
  models: Array<{ value: string }>
}

/**
 * Pure selection for the credential-aware Composer model: given the tenant's
 * live catalog, return the highest-preference model they can actually reach.
 *
 * Returns null when nothing in the catalog matches, so the caller decides the
 * fallback (DEFAULT_COMPOSER_MODEL, which preserves the previous behaviour of
 * surfacing MissingCredentialError when the tenant holds no usable key).
 * Split out from the DB query (resolveComposerModel in agent.ts) so it is
 * unit-testable without a database.
 */
export function pickComposerModelFromCatalog(
  groups: ReadonlyArray<ComposerCatalogGroup>
): string | null {
  for (const preference of COMPOSER_MODEL_PREFERENCES) {
    const group = groups.find((g) => g.provider === preference.provider)
    if (!group || group.models.length === 0) continue
    for (const pattern of preference.patterns) {
      // Match on the wire id (after the "<provider>:" qualifier), never the
      // qualifier itself, or /openai/ would match every OpenRouter entry.
      const hit = group.models.find((m) => pattern.test(m.value.slice(m.value.indexOf(":") + 1)))
      if (hit) return hit.value
    }
  }
  return null
}

/**
 * Utility tier for background/cheap call sites (workflow summarizer,
 * improve-prompt). FREE-FIRST ordering (nvidia, then openai, then anthropic),
 * the same ordering as the look-ahead filter and the INVERSE of
 * COMPOSER_MODEL_PREFERENCES' reliability-first ordering: these are low-stakes utility
 * calls where a free NVIDIA key should win when present. Values compose
 * strictly from the existing exported constants, no new model strings.
 */
export const UTILITY_MODELS: { nvidia: string; openai: string; anthropic: string } = {
  nvidia: DEFAULT_SUMMARIZER_MODEL,
  openai: DEFAULT_OPENAI_MODEL,
  anthropic: DEFAULT_ANTHROPIC_MODEL,
}

/**
 * Pure selection for the credential-aware utility model: given the providers a
 * user holds BYOK keys for, pick the utility model in free-first order. Falls
 * back to DEFAULT_SUMMARIZER_MODEL when the user has no keys, preserving the
 * prior behavior: callLLM surfaces the missing-credential error as before.
 * Split out from the DB query (resolveUtilityModel in model-resolver.ts) so it
 * is unit-testable without a database.
 */
export function pickUtilityModel(providers: Set<string>): string {
  return pickUtilityModelChain(providers)[0]
}

/**
 * Ordered fallback chain for utility calls: every utility model the user can
 * actually reach, in free-first order (nvidia, then openai, then anthropic).
 * The caller (callUtilityLLMWithFallback) walks the chain, advancing to the
 * next provider when one fails transiently. When the user holds no BYOK keys
 * the chain is the single DEFAULT_SUMMARIZER_MODEL, preserving prior behavior:
 * callLLM surfaces the missing-credential error exactly as before. Values
 * compose strictly from the existing SSOT constants, no new model strings.
 */
export function pickUtilityModelChain(providers: Set<string>): string[] {
  const chain: string[] = []
  if (providers.has("nvidia")) chain.push(UTILITY_MODELS.nvidia)
  if (providers.has("openai")) chain.push(UTILITY_MODELS.openai)
  if (providers.has("anthropic")) chain.push(UTILITY_MODELS.anthropic)
  return chain.length > 0 ? chain : [DEFAULT_SUMMARIZER_MODEL]
}
