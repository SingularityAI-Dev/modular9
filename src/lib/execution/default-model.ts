/**
 * Single source of truth for default LLM model strings.
 *
 * Every file that needs a default model MUST import from here.
 * When a model is deprecated, change it in ONE place.
 */

// Last-resort fallbacks ONLY. Every live path (Composer, node execution, utility
// calls) resolves from the tenant's catalog first and reaches these only when
// the tenant holds no usable key, at which point callLLM surfaces
// MissingCredentialError. Keep them to models NIM currently serves, and know
// that NIM retires without warning: nemotron-super-49b-v1 (EOL 2026-08-26),
// llama-3.3-70b-instruct, llama-4-maverick/scout and qwen3-coder-480b were all
// pinned here and all returned 410 by 2026-09-02.
export const DEFAULT_NVIDIA_MODEL = "nvidia/llama-3.1-nemotron-70b-instruct"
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

/** Summarizer fallback, used by the worker for workflow-level summaries after DAG completion (Phase 31 / WFS-02). Same rot warning as above. */
export const DEFAULT_SUMMARIZER_MODEL = DEFAULT_NVIDIA_MODEL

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
export const DEFAULT_COMPOSER_MODEL = DEFAULT_NVIDIA_MODEL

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
  // Prefer a CURRENT versioned Gemini (2.x/3.x) before a bare "pro"/"flash":
  // the native model list includes deprecated ids (gemini-1.0-pro,
  // gemini-pro-vision) that 404 on the OpenAI-compatible chat endpoint.
  { provider: "gemini", patterns: [/gemini-[23]\.\d.*pro/i, /gemini-[23]\.\d.*flash/i, /pro$/i, /flash$/i] },
  {
    provider: "openrouter",
    patterns: [/^anthropic\/.*sonnet/i, /^openai\/gpt-4o$/i, /^openai\/gpt-4/i, /^google\/.*pro/i, /-70b/i],
  },
  { provider: "huggingface", patterns: [/llama-3\.3-70b/i, /qwen.*72b/i, /qwen3.*(80b|122b|235b)/i, /-70b/i] },
  { provider: "groq", patterns: [/llama-3\.3-70b/i, /llama-3\.1-70b/i, /qwen.*32b/i, /-70b/i] },
  { provider: "mistral", patterns: [/mistral-large/i, /mistral-medium/i, /-large/i] },
  { provider: "cerebras", patterns: [/llama-3\.3-70b/i, /llama-3\.1-70b/i, /qwen.*(32b|235b)/i, /-70b/i] },
  { provider: "together", patterns: [/llama-3\.3-70b/i, /qwen.*72b/i, /mixtral-8x22b/i, /-70b/i] },
  { provider: "deepinfra", patterns: [/llama-3\.3-70b/i, /qwen.*72b/i, /-70b/i] },
  {
    provider: "nvidia",
    // Last resort. Instruct-tuned, non-reasoning families NIM serves as of
    // 2026-09-02, IF the account is provisioned to run them (many are not).
    patterns: [
      /llama-3\.1-nemotron-70b-instruct/i,
      /nemotron-51b-instruct/i,
      /nemotron-4-340b-instruct/i,
      /dbrx-instruct/i,
      /-instruct$/i,
    ],
  },
]

/**
 * Models that must never run a structured-JSON step. Reasoning variants emit
 * <think> blocks that blow the 60s greenfield timeout and corrupt JSON parsing
 * (commit c89588c); the rest are not general chat models at all.
 */
/**
 * Models that literally cannot produce the Composer's one-shot structured JSON:
 * reasoning models (emit <think> and corrupt the parse) and non-chat families
 * (embeddings, image, audio, guard/safety). Used to guard the USER'S EXPLICIT
 * default: a reasoning or non-chat default falls back to the curated pick, but
 * a ":free" or preview model is the user's informed choice and is HONOURED
 * (they accept the rate-limit / availability tradeoff to run for free). The
 * broader COMPOSER_EXCLUDED_MODEL_PATTERN below still keeps :free/preview out of
 * the AUTO pick, where reliability matters because the app is choosing.
 */
export const COMPOSER_JSON_UNSAFE_PATTERN =
  /reasoning|thinking|-r1\b|qwq|nemotron-3-super|nemotron-3-ultra|guard|safety|reward|embed|rerank|translate|parse|vision|vila|neva|clip|detector|cosmos|ising-calibration|muse-glimmer|whisper|-tts|stable-diffusion|flux|imagen|veo|musicgen|bark|kokoro/i

export const COMPOSER_EXCLUDED_MODEL_PATTERN =
  // Excluded from the Composer's AUTO pick (NOT from a user's explicit default).
  // Reasoning/utility/non-chat families as before, PLUS: reasoning-mandatory NIM
  // families that advertise nothing in their id (nemotron-3-super/ultra burn the
  // token budget on <think> and corrupt the JSON); ":free" OpenRouter variants
  // (gated/rotated, unreliable for a one-shot structured-JSON step); and
  // preview/experimental variants (often 404 on the provider's stable endpoint).
  /reasoning|thinking|-r1\b|qwq|nemotron-3-super|nemotron-3-ultra|guard|safety|reward|embed|rerank|translate|parse|vision|vila|neva|clip|detector|cosmos|ising|codellama|muse|:free\b|preview|-exp\b|-exp-|experimental/i

/** Minimal shape the model resolvers need from the catalog. */
export interface ComposerCatalogGroup {
  provider: string
  models: Array<{ value: string }>
}

function wireId(value: string): string {
  return value.slice(value.indexOf(":") + 1)
}

/**
 * Pure selection from the tenant's live catalog, in three tiers:
 *
 *  1. The highest-preference model in provider order (COMPOSER_MODEL_PREFERENCES).
 *  2. Failing any pattern match, the first eligible model of the highest-priority
 *     provider that has any models at all.
 *  3. Failing that, the first eligible model in any group.
 *
 * Returns null only when the catalog holds nothing eligible, so the caller owns
 * the last-resort constant. Tier 2 and 3 exist because tier 1 alone is what
 * sent a tenant with a full NIM catalog to a dead pinned default: their catalog
 * matched no pattern, so the resolver fell through to DEFAULT_COMPOSER_MODEL,
 * which NIM had retired.
 */
export function pickModelFromCatalog(
  groups: ReadonlyArray<ComposerCatalogGroup>,
  exclude?: RegExp
): string | null {
  const eligible = (m: { value: string }) => !exclude || !exclude.test(wireId(m.value))

  for (const preference of COMPOSER_MODEL_PREFERENCES) {
    const group = groups.find((g) => g.provider === preference.provider)
    if (!group || group.models.length === 0) continue
    for (const pattern of preference.patterns) {
      // Match on the wire id (after the "<provider>:" qualifier), never the
      // qualifier itself, or /openai/ would match every OpenRouter entry.
      const hit = group.models.find((m) => eligible(m) && pattern.test(wireId(m.value)))
      if (hit) return hit.value
    }
  }

  for (const preference of COMPOSER_MODEL_PREFERENCES) {
    const group = groups.find((g) => g.provider === preference.provider)
    const hit = group?.models.find(eligible)
    if (hit) return hit.value
  }

  for (const group of groups) {
    const hit = group.models.find(eligible)
    if (hit) return hit.value
  }

  return null
}

/**
 * Composer selection: the tiered pick with reasoning and non-chat models
 * excluded. Split out from the DB query (resolveComposerModel in agent.ts) so
 * it is unit-testable without a database.
 */
export function pickComposerModelFromCatalog(
  groups: ReadonlyArray<ComposerCatalogGroup>
): string | null {
  return pickModelFromCatalog(groups, COMPOSER_EXCLUDED_MODEL_PATTERN)
}

/**
 * Node-execution default when a tenant has no saved default model: any chat
 * model they can reach, best first. Reasoning models are fine here.
 */
export function pickDefaultModelFromCatalog(
  groups: ReadonlyArray<ComposerCatalogGroup>
): string | null {
  return pickModelFromCatalog(groups)
}

/**
 * Utility-model fallback chain from the tenant's live catalog: one eligible
 * chat model per provider, in the SAME priority order as the Composer
 * (COMPOSER_MODEL_PREFERENCES, NVIDIA last), so a low-stakes summarizer or
 * improve-prompt call runs on whatever the tenant can actually reach and never
 * defaults to NVIDIA's list-but-cannot-run models. Reasoning models are
 * excluded (a summarizer does not need <think>). Returns [] when the catalog is
 * empty; the caller then uses DEFAULT_SUMMARIZER_MODEL, preserving the old
 * no-keys behaviour where callLLM surfaces MissingCredentialError.
 */
export function pickUtilityModelChainFromCatalog(
  groups: ReadonlyArray<ComposerCatalogGroup>
): string[] {
  const chain: string[] = []
  for (const preference of COMPOSER_MODEL_PREFERENCES) {
    const group = groups.find((g) => g.provider === preference.provider)
    if (!group || group.models.length === 0) continue
    const hit = group.models.find((m) => !COMPOSER_EXCLUDED_MODEL_PATTERN.test(wireId(m.value)))
    if (hit) chain.push(hit.value)
  }
  return chain
}
