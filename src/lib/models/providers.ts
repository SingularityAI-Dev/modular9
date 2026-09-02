/**
 * Provider registry and model-reference parsing.
 *
 * Dependency-free by design: this module is imported by client components
 * (the model pickers) as well as by the server-side gateway, so it must never
 * pull in the postgres driver or anything else server-only. See the
 * "Client components must not import from server modules" gotcha in CLAUDE.md.
 *
 * ## Why model references are qualified
 *
 * A model was historically a bare string ("gpt-4o") and the gateway guessed its
 * provider from the prefix. That guess cannot survive a per-tenant live catalog:
 * OpenRouter serves "anthropic/claude-sonnet-4.6" and "google/gemini-3-pro",
 * which prefix-sniffing would route to Anthropic and to nothing respectively.
 *
 * So a stored model value may now be QUALIFIED as `<provider>:<model id>`, e.g.
 * "openrouter:anthropic/claude-sonnet-4.6". Provider ids contain no colon and
 * the set is closed, so the split is unambiguous. Bare legacy values still work:
 * they fall through to inferProviderFromModelId, which is the old heuristic.
 */

export const PROVIDER_IDS = [
  // Priority order, reliable providers first. This drives picker group order
  // AND the resolver's provider preference everywhere. NVIDIA is LAST on
  // purpose: its /v1/models is a public catalog that does NOT reflect what a
  // key can invoke (verified 2026-09-02: a bogus key lists 82 models; a real
  // key lists but returns 403 "Authorization failed" / 404 "function not found
  // for account" at inference). Every other provider here gates listing and
  // invocation together, so a key that appears in the picker can actually run.
  "anthropic",
  "openai",
  "gemini",
  "openrouter",
  "huggingface",
  "groq",
  "mistral",
  "cerebras",
  "together",
  "deepinfra",
  "nvidia",
] as const

export type ProviderId = (typeof PROVIDER_IDS)[number]

const PROVIDER_ID_SET: ReadonlySet<string> = new Set(PROVIDER_IDS)

export const PROVIDER_LABELS: Record<ProviderId, string> = {
  anthropic: "Anthropic",
  openai: "OpenAI",
  gemini: "Google Gemini",
  openrouter: "OpenRouter",
  huggingface: "Hugging Face",
  groq: "Groq",
  mistral: "Mistral AI",
  cerebras: "Cerebras",
  together: "Together AI",
  deepinfra: "DeepInfra",
  nvidia: "NVIDIA NIM (unmetered list, may not run)",
}

/**
 * Providers whose models stay selectable without a tenant key.
 *
 * Empty, and deliberately so. The settings picker used to show NVIDIA NIM
 * unconditionally under a "Free" label, but resolveApiKey in llm-gateway.ts
 * only ever reads the tenant's own encrypted_credentials row, there is no
 * platform NVIDIA key on the execution path (NVIDIA_DEMO_API_KEY is scoped to
 * the demo-agent action alone). Offering those models to a tenant with no
 * NVIDIA key produced a MissingCredentialError at run time instead of a
 * missing option at pick time. Every provider is now gated on a saved key.
 */
export const ALWAYS_AVAILABLE_PROVIDERS: ReadonlyArray<ProviderId> = []

/** Builds the qualified storage form for a catalog entry. */
export function qualifyModel(provider: ProviderId, model: string): string {
  return `${provider}:${model}`
}

/**
 * Legacy heuristic for bare (unqualified) model strings. Retained verbatim in
 * behaviour for openai/anthropic/nvidia so previously-saved defaults and
 * per-node selections keep resolving exactly as they did, with gemini added
 * because the settings picker briefly offered bare Gemini ids.
 */
export function inferProviderFromModelId(model: string): ProviderId {
  if (model.startsWith("claude")) return "anthropic"
  if (model.startsWith("gemini")) return "gemini"
  if (model.startsWith("gpt") || model.startsWith("o1") || model.startsWith("o3")) return "openai"
  if (
    model.startsWith("nvidia/") ||
    model.startsWith("deepseek") ||
    model.startsWith("meta/") ||
    model.startsWith("mistralai/") ||
    model.startsWith("qwen/") ||
    model.includes("nemotron")
  )
    return "nvidia"
  return "openai"
}

export interface ModelRef {
  provider: ProviderId
  /** The id the provider itself expects on the wire, with no qualifier. */
  model: string
}

/**
 * Splits a stored model value into provider + wire model id.
 *
 * Qualified ("openrouter:anthropic/claude-sonnet-4.6") splits on the FIRST
 * colon only, so model ids containing colons survive intact. Unqualified values
 * fall back to the legacy prefix heuristic.
 */
export function parseModelRef(value: string): ModelRef {
  const colon = value.indexOf(":")
  if (colon > 0) {
    const head = value.slice(0, colon)
    if (PROVIDER_ID_SET.has(head)) {
      const model = value.slice(colon + 1)
      if (model) return { provider: head as ProviderId, model }
    }
  }
  return { provider: inferProviderFromModelId(value), model: value }
}

/** True when the value already carries a provider qualifier. */
export function isQualified(value: string): boolean {
  const colon = value.indexOf(":")
  return colon > 0 && PROVIDER_ID_SET.has(value.slice(0, colon)) && value.length > colon + 1
}
