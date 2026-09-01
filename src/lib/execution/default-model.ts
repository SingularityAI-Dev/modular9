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
 * Composer DAG generation. Non-reasoning model: reasoning models (Nemotron,
 * deepseek) emit <think> blocks that blow the 60s greenfield timeout and corrupt
 * JSON parsing. See commit c89588c. Swapped from llama-3.3-70b after a 7-example
 * bake-off — the incumbent dropped triggers / left orphans on 4/7 and ran median
 * 57s (over the 60s timeout). qwen3-coder-480b: 7/7 completion, 6/7 clean, 3/3
 * destination connectors, median 45s.
 */
export const DEFAULT_COMPOSER_MODEL = "nvidia/llama-3.3-nemotron-super-49b-v1"

/**
 * Curated per-provider Composer models for the credential-aware resolver
 * (resolveComposerModel in agent.ts). When a user holds a reliable BYOK key we
 * route DAG generation to it instead of staying captive to the timeout-prone
 * shared NIM endpoint.
 *
 * Reliability-first order (anthropic → openai), the INVERSE of the look-ahead
 * filter's free-first ordering: the Composer is a quality-critical, one-shot
 * structured-JSON step where a stalled/saturated endpoint kills the whole
 * generation, so correctness and availability beat "free." Each entry is
 * hand-vetted for clean structured-JSON DAG output — do NOT swap in a user's
 * arbitrary default model here (see the bake-off note above: weak/reasoning
 * models corrupt the JSON). NVIDIA stays the DEFAULT_COMPOSER_MODEL fallback.
 */
export const COMPOSER_MODELS: { anthropic: string; openai: string } = {
  anthropic: "claude-sonnet-4-6",
  openai: "gpt-4o",
}

/**
 * Pure selection for the credential-aware Composer model: given the providers a
 * user holds BYOK keys for, pick the curated Composer model in reliability-first
 * order, falling back to the NIM default. Split out from the DB query
 * (resolveComposerModel in agent.ts) so it is unit-testable without a database.
 */
export function pickComposerModel(providers: Set<string>): string {
  if (providers.has("anthropic")) return COMPOSER_MODELS.anthropic
  if (providers.has("openai")) return COMPOSER_MODELS.openai
  return DEFAULT_COMPOSER_MODEL
}

/**
 * Utility tier for background/cheap call sites (workflow summarizer,
 * improve-prompt). FREE-FIRST ordering (nvidia, then openai, then anthropic),
 * the same ordering as the look-ahead filter and the INVERSE of
 * COMPOSER_MODELS' reliability-first ordering: these are low-stakes utility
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
