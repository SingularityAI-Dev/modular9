import { describe, it, expect } from "vitest"
import {
  pickComposerModelFromCatalog,
  pickDefaultModelFromCatalog,
  DEFAULT_COMPOSER_MODEL,
  DEFAULT_NVIDIA_MODEL,
  DEFAULT_SUMMARIZER_MODEL,
  COMPOSER_EXCLUDED_MODEL_PATTERN,
  COMPOSER_JSON_UNSAFE_PATTERN,
  type ComposerCatalogGroup,
} from "@/lib/execution/default-model"

/**
 * Credential-aware model resolvers (pure selection half).
 *
 * Regressions locked down here:
 *  1. The Composer was hard-pinned to a NIM model that later stopped being
 *     served, and nothing noticed. Selection is by model FAMILY against the
 *     tenant's live catalog.
 *  2. The fallback was NVIDIA-only, so a tenant holding just a Gemini or
 *     OpenRouter key was routed to an endpoint they had no key for.
 *  3. A tenant with a full NIM catalog that matched no preference pattern fell
 *     through to the pinned constant, which NIM had retired (410, 2026-09-02).
 *     The resolver now degrades to "best available" before touching a constant.
 */

function group(provider: string, ...ids: string[]): ComposerCatalogGroup {
  return { provider, models: ids.map((id) => ({ value: `${provider}:${id}` })) }
}

const ANTHROPIC = group("anthropic", "claude-haiku-4-5-20251001", "claude-sonnet-4-6")
const OPENAI = group("openai", "gpt-4o-mini", "gpt-4o", "o3-mini")
const GEMINI = group("gemini", "gemini-2.5-flash", "gemini-2.5-pro")
const OPENROUTER = group("openrouter", "meta-llama/llama-4", "anthropic/claude-sonnet-4.6")
// NIM as served on 2026-09-02: no nemotron-super-49b, no llama-3.3-70b.
const NVIDIA = group(
  "nvidia",
  "nvidia/nemotron-3-super-120b-a12b",
  "databricks/dbrx-instruct",
  "nvidia/llama-3.1-nemotron-70b-instruct",
  "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning"
)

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

  it("picks the instruct Nemotron on today's NIM, skipping the reasoning-only super", () => {
    expect(pickComposerModelFromCatalog([NVIDIA])).toBe("nvidia:nvidia/llama-3.1-nemotron-70b-instruct")
  })

  it("never selects a reasoning model even when it is the only pattern match", () => {
    const reasoningOnly = group("nvidia", "nvidia/nemotron-3-super-120b-a12b", "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning")
    // "super" is not a preference pattern any more, and "-reasoning" is excluded,
    // so tier 2/3 must skip both rather than hand the Composer a <think> emitter.
    expect(pickComposerModelFromCatalog([reasoningOnly])).toBeNull()
  })

  it("degrades to the best available model when nothing matches a preference family", () => {
    // This is the 410 regression: a populated catalog with no pattern hit used
    // to fall through to a pinned constant NIM had retired.
    const unmatched = group("nvidia", "01-ai/yi-large", "databricks/dbrx-base")
    expect(pickComposerModelFromCatalog([unmatched])).toBe("nvidia:01-ai/yi-large")
  })

  it("degrades within provider priority: an unmatched Anthropic entry beats an unmatched NVIDIA one", () => {
    const odd = group("anthropic", "claude-x1")
    const unmatched = group("nvidia", "01-ai/yi-large")
    expect(pickComposerModelFromCatalog([unmatched, odd])).toBe("anthropic:claude-x1")
  })

  it("prefers a current Gemini 2.x over a deprecated bare 'pro' that 404s on the compat endpoint", () => {
    // gemini-1.0-pro / gemini-pro-vision are listed by the native endpoint but
    // 404 on the OpenAI-compatible chat endpoint. The versioned pattern wins.
    expect(
      pickComposerModelFromCatalog([group("gemini", "gemini-1.0-pro", "gemini-2.5-flash")])
    ).toBe("gemini:gemini-2.5-flash")
  })

  it("excludes OpenRouter :free variants from the auto pick (gated/unreliable)", () => {
    expect(
      pickComposerModelFromCatalog([group("openrouter", "minimax/minimax-m2.7:free")])
    ).toBeNull()
  })

  it("excludes preview/experimental variants from the auto pick", () => {
    expect(
      pickComposerModelFromCatalog([group("gemini", "gemini-2.5-pro-preview-06-05")])
    ).toBeNull()
    expect(
      pickComposerModelFromCatalog([group("openai", "gpt-5-preview"), group("openrouter", "openai/o1-exp")])
    ).toBeNull()
  })

  it("still picks a non-free, non-preview OpenRouter model when one exists", () => {
    expect(
      pickComposerModelFromCatalog([
        group("openrouter", "minimax/minimax-m2.7:free", "openai/gpt-4o"),
      ])
    ).toBe("openrouter:openai/gpt-4o")
  })

  it("returns null on an empty catalog so the caller owns the fallback", () => {
    expect(pickComposerModelFromCatalog([])).toBeNull()
  })

  it("returns null when every group is empty", () => {
    expect(pickComposerModelFromCatalog([{ provider: "anthropic", models: [] }])).toBeNull()
  })

  it("never matches a preference against the provider qualifier itself", () => {
    expect(pickComposerModelFromCatalog([group("openrouter", "mistralai/mistral-large")])).toBe(
      "openrouter:mistralai/mistral-large"
    )
  })
})

describe("pickDefaultModelFromCatalog", () => {
  it("allows reasoning models for ordinary node execution", () => {
    const reasoningOnly = group("nvidia", "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning")
    expect(pickDefaultModelFromCatalog([reasoningOnly])).toBe(
      "nvidia:nvidia/nemotron-3-nano-omni-30b-a3b-reasoning"
    )
  })

  it("follows the same provider priority as the Composer", () => {
    expect(pickDefaultModelFromCatalog([NVIDIA, OPENAI])).toBe("openai:gpt-4o")
  })
})

describe("last-resort constants", () => {
  it("point at a model NIM serves today, not the retired nemotron-super-49b", () => {
    expect(DEFAULT_NVIDIA_MODEL).toBe("nvidia/llama-3.1-nemotron-70b-instruct")
    expect(DEFAULT_COMPOSER_MODEL).toBe(DEFAULT_NVIDIA_MODEL)
    expect(DEFAULT_SUMMARIZER_MODEL).toBe(DEFAULT_NVIDIA_MODEL)
  })
})

describe("composer model exclusion patterns", () => {
  it("the AUTO-pick pattern keeps :free and preview OUT (reliability when we choose)", () => {
    expect(COMPOSER_EXCLUDED_MODEL_PATTERN.test("minimax/minimax-m2.7:free")).toBe(true)
    expect(COMPOSER_EXCLUDED_MODEL_PATTERN.test("gemini-2.5-pro-preview-06")).toBe(true)
  })

  it("the user-default guard ALLOWS :free and preview (the user's informed choice)", () => {
    expect(COMPOSER_JSON_UNSAFE_PATTERN.test("minimax/minimax-m2.7:free")).toBe(false)
    expect(COMPOSER_JSON_UNSAFE_PATTERN.test("gemini-2.5-pro-preview-06")).toBe(false)
    expect(COMPOSER_JSON_UNSAFE_PATTERN.test("openai/gpt-4o-mini")).toBe(false)
  })

  it("both patterns reject reasoning and non-chat models that cannot produce JSON", () => {
    for (const p of [COMPOSER_EXCLUDED_MODEL_PATTERN, COMPOSER_JSON_UNSAFE_PATTERN]) {
      expect(p.test("deepseek-ai/deepseek-r1")).toBe(true)
      expect(p.test("nvidia/nemotron-3-super-120b-a12b")).toBe(true)
      expect(p.test("openai/text-embedding-3-large")).toBe(true)
    }
  })
})
