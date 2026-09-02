/**
 * Provider registry + model-reference parsing.
 *
 * The regression these guard: before qualified references, the gateway inferred
 * a provider from the model string's prefix. That is unrecoverable once a live
 * per-tenant catalog is in play, because an aggregator (OpenRouter) serves ids
 * that LOOK like another provider's ("anthropic/claude-...", "google/gemini-..."),
 * and the old heuristic routed them to the wrong API, or, for Gemini and
 * OpenRouter, to OpenAI, because neither had a branch at all.
 */
import { describe, it, expect } from "vitest"
import {
  PROVIDER_IDS,
  ALWAYS_AVAILABLE_PROVIDERS,
  qualifyModel,
  parseModelRef,
  isQualified,
  inferProviderFromModelId,
} from "@/lib/models/providers"

describe("qualifyModel / parseModelRef round-trip", () => {
  it.each(PROVIDER_IDS)("round-trips a plain id for %s", (provider) => {
    const ref = parseModelRef(qualifyModel(provider, "some-model-1.0"))
    expect(ref).toEqual({ provider, model: "some-model-1.0" })
  })

  it("keeps slashes in the wire id intact", () => {
    expect(parseModelRef("openrouter:anthropic/claude-sonnet-4.6")).toEqual({
      provider: "openrouter",
      model: "anthropic/claude-sonnet-4.6",
    })
  })

  it("splits on the FIRST colon only, so colon-bearing model ids survive", () => {
    expect(parseModelRef("openrouter:meta-llama/llama-4:free")).toEqual({
      provider: "openrouter",
      model: "meta-llama/llama-4:free",
    })
  })
})

describe("aggregator ids never route to the impersonated provider", () => {
  it("routes an OpenRouter-served Anthropic model to OpenRouter", () => {
    expect(parseModelRef("openrouter:anthropic/claude-sonnet-4.6").provider).toBe("openrouter")
  })

  it("routes an OpenRouter-served Gemini model to OpenRouter", () => {
    expect(parseModelRef("openrouter:google/gemini-3-pro").provider).toBe("openrouter")
  })

  it("routes an OpenRouter-served NVIDIA model to OpenRouter", () => {
    expect(parseModelRef("openrouter:nvidia/nemotron-super-49b").provider).toBe("openrouter")
  })
})

describe("legacy bare values keep their previous routing", () => {
  it.each([
    ["claude-haiku-4-5-20251001", "anthropic"],
    ["gpt-4o-mini", "openai"],
    ["o3-mini", "openai"],
    ["nvidia/llama-3.3-nemotron-super-49b-v1", "nvidia"],
    ["meta/llama-3.3-70b-instruct", "nvidia"],
    ["deepseek-ai/deepseek-v3.2", "nvidia"],
    ["mistralai/mistral-large-2-instruct", "nvidia"],
    ["qwen/qwq-32b", "nvidia"],
  ] as const)("%s -> %s", (model, provider) => {
    expect(parseModelRef(model).provider).toBe(provider)
    expect(parseModelRef(model).model).toBe(model)
    expect(inferProviderFromModelId(model)).toBe(provider)
  })

  it("bare gemini ids now resolve to gemini instead of falling through to openai", () => {
    // The settings picker briefly offered bare "gemini-2.5-pro"; those saved
    // values were being posted to api.openai.com with the OpenAI key.
    expect(parseModelRef("gemini-2.5-pro").provider).toBe("gemini")
  })

  it("an unrecognised bare id still falls back to openai, as before", () => {
    expect(parseModelRef("some-unknown-model").provider).toBe("openai")
  })
})

describe("isQualified", () => {
  it.each([
    ["openai:gpt-4o", true],
    ["openrouter:anthropic/claude-sonnet-4.6", true],
    ["gpt-4o", false],
    ["nvidia/llama-3.3-nemotron-super-49b-v1", false],
    ["notaprovider:model", false],
    ["openai:", false],
    [":gpt-4o", false],
  ] as const)("%s -> %s", (value, expected) => {
    expect(isQualified(value)).toBe(expected)
  })
})

describe("provider gating", () => {
  it("no provider is available without a tenant key", () => {
    // resolveApiKey in llm-gateway reads only the tenant's own credential row;
    // there is no platform key on the execution path, so an ungated provider
    // would offer models that fail with MissingCredentialError at run time.
    expect(ALWAYS_AVAILABLE_PROVIDERS).toEqual([])
  })
})
