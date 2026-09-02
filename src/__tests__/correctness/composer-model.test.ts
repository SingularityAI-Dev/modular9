import { describe, it, expect } from "vitest"
import {
  pickComposerModelFromCatalog,
  DEFAULT_COMPOSER_MODEL,
  type ComposerCatalogGroup,
} from "@/lib/execution/default-model"

/**
 * Credential-aware Composer model resolver (pure selection half).
 *
 * Two regressions this locks down:
 *  1. The Composer was hard-pinned to a NIM-only model (qwen3-coder-480b) that
 *     later stopped being served, and nothing noticed. Selection is now by
 *     model FAMILY against the tenant's live catalog, so a version bump is
 *     picked up and a retirement removes the option instead of 404ing.
 *  2. The fallback was NVIDIA-only, so a tenant holding just a Gemini or
 *     OpenRouter key was routed to an endpoint they had no key for and every
 *     Composer call died with MissingCredentialError.
 */

function group(provider: string, ...ids: string[]): ComposerCatalogGroup {
  return { provider, models: ids.map((id) => ({ value: `${provider}:${id}` })) }
}

const ANTHROPIC = group("anthropic", "claude-haiku-4-5-20251001", "claude-sonnet-4-6")
const OPENAI = group("openai", "gpt-4o-mini", "gpt-4o", "o3-mini")
const GEMINI = group("gemini", "gemini-2.5-flash", "gemini-2.5-pro")
const OPENROUTER = group("openrouter", "meta-llama/llama-4", "anthropic/claude-sonnet-4.6")
const NVIDIA = group("nvidia", "meta/llama-3.3-70b-instruct", "nvidia/llama-3.3-nemotron-super-49b-v1")

describe("pickComposerModelFromCatalog", () => {
  it("prefers a Sonnet-family model when Anthropic is reachable", () => {
    expect(pickComposerModelFromCatalog([ANTHROPIC])).toBe("anthropic:claude-sonnet-4-6")
  })

  it("is reliability-first, not free-first: Anthropic beats NVIDIA", () => {
    expect(pickComposerModelFromCatalog([NVIDIA, ANTHROPIC])).toBe("anthropic:claude-sonnet-4-6")
  })

  it("prefers Anthropic over OpenAI when both are reachable", () => {
    expect(pickComposerModelFromCatalog([OPENAI, ANTHROPIC])).toBe("anthropic:claude-sonnet-4-6")
  })

  it("prefers gpt-4o over gpt-4o-mini when only OpenAI is reachable", () => {
    expect(pickComposerModelFromCatalog([OPENAI])).toBe("openai:gpt-4o")
  })

  it("routes a Gemini-only tenant to Gemini, never to a NIM model they cannot reach", () => {
    expect(pickComposerModelFromCatalog([GEMINI])).toBe("gemini:gemini-2.5-pro")
  })

  it("routes an OpenRouter-only tenant to an OpenRouter-qualified model", () => {
    expect(pickComposerModelFromCatalog([OPENROUTER])).toBe("openrouter:anthropic/claude-sonnet-4.6")
  })

  it("picks a non-reasoning NIM model when NVIDIA is the only provider", () => {
    expect(pickComposerModelFromCatalog([NVIDIA])).toBe(
      "nvidia:nvidia/llama-3.3-nemotron-super-49b-v1"
    )
  })

  it("returns null on an empty catalog so the caller owns the fallback", () => {
    expect(pickComposerModelFromCatalog([])).toBeNull()
  })

  it("returns null when a provider group is present but empty", () => {
    expect(pickComposerModelFromCatalog([{ provider: "anthropic", models: [] }])).toBeNull()
  })

  it("returns null when no catalog entry matches any preference family", () => {
    expect(pickComposerModelFromCatalog([group("openai", "text-babbage-001")])).toBeNull()
  })

  it("never matches a preference against the provider qualifier itself", () => {
    // "openai:" prefixes every OpenAI entry; an /openai/ pattern must not match
    // the qualifier, or every OpenRouter entry would look like an OpenAI model.
    expect(pickComposerModelFromCatalog([group("openrouter", "mistralai/mistral-large")])).toBeNull()
  })

  it("keeps the NIM fallback constant available for callers with no catalog", () => {
    expect(DEFAULT_COMPOSER_MODEL).toBe("nvidia/llama-3.3-nemotron-super-49b-v1")
  })
})
