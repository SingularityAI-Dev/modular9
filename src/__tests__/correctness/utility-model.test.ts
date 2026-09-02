import { describe, it, expect, vi } from "vitest"
import {
  pickUtilityModelChainFromCatalog,
  DEFAULT_SUMMARIZER_MODEL,
  type ComposerCatalogGroup,
} from "@/lib/execution/default-model"

/**
 * Credential-aware utility-model resolver (pure selection half).
 *
 * The summarizer and improve-prompt calls were hard-pinned to the NVIDIA NIM
 * model, so a tenant whose only key is Gemini or OpenRouter hit a dead NVIDIA
 * model. Selection now walks the tenant's LIVE catalog in the same priority
 * order as the Composer (NVIDIA LAST, because its listed models often 403/404
 * at inference), producing a cross-provider fallback chain.
 */

function group(provider: string, ...ids: string[]): ComposerCatalogGroup {
  return { provider, models: ids.map((id) => ({ value: `${provider}:${id}` })) }
}

describe("pickUtilityModelChainFromCatalog", () => {
  it("orders the chain reliable-first, NVIDIA last", () => {
    const chain = pickUtilityModelChainFromCatalog([
      group("nvidia", "nvidia/llama-3.1-nemotron-70b-instruct"),
      group("gemini", "gemini-2.5-flash"),
      group("anthropic", "claude-haiku-4-5-20251001"),
    ])
    expect(chain).toEqual([
      "anthropic:claude-haiku-4-5-20251001",
      "gemini:gemini-2.5-flash",
      "nvidia:nvidia/llama-3.1-nemotron-70b-instruct",
    ])
  })

  it("routes a Gemini-only tenant to Gemini, never to a dead NVIDIA default", () => {
    expect(pickUtilityModelChainFromCatalog([group("gemini", "gemini-2.5-flash")])).toEqual([
      "gemini:gemini-2.5-flash",
    ])
  })

  it("includes the new OpenAI-compatible providers in priority order", () => {
    const chain = pickUtilityModelChainFromCatalog([
      group("deepinfra", "meta-llama/Llama-3.3-70B-Instruct"),
      group("groq", "llama-3.3-70b-versatile"),
      group("openrouter", "meta-llama/llama-3.3-70b-instruct"),
    ])
    expect(chain).toEqual([
      "openrouter:meta-llama/llama-3.3-70b-instruct",
      "groq:llama-3.3-70b-versatile",
      "deepinfra:meta-llama/Llama-3.3-70B-Instruct",
    ])
  })

  it("skips reasoning models so a summarizer never burns tokens on <think>", () => {
    const chain = pickUtilityModelChainFromCatalog([
      group("nvidia", "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning", "nvidia/llama-3.1-nemotron-70b-instruct"),
    ])
    expect(chain).toEqual(["nvidia:nvidia/llama-3.1-nemotron-70b-instruct"])
  })

  it("returns an empty chain on an empty catalog so the caller owns the fallback", () => {
    expect(pickUtilityModelChainFromCatalog([])).toEqual([])
  })

  it("skips a provider group with no eligible model", () => {
    expect(
      pickUtilityModelChainFromCatalog([group("nvidia", "nvidia/nemotron-3-super-120b-a12b")])
    ).toEqual([])
  })
})

describe("resolveUtilityModelChain never-throw contract", () => {
  it("resolves to DEFAULT_SUMMARIZER_MODEL instead of rejecting when the catalog lookup fails", async () => {
    vi.resetModules()
    vi.doMock("@/lib/models/catalog", () => ({
      getUserModelCatalog: vi.fn(() => Promise.reject(new Error("connection terminated unexpectedly"))),
    }))
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    try {
      const { resolveUtilityModelChain } = await import("@/lib/execution/model-resolver")
      // Callers sit in post-complete worker paths; a rejection here would flip
      // an already-completed run's status to "error". Must resolve, never throw.
      await expect(resolveUtilityModelChain("user-1")).resolves.toEqual([DEFAULT_SUMMARIZER_MODEL])
    } finally {
      errorSpy.mockRestore()
      vi.doUnmock("@/lib/models/catalog")
      vi.resetModules()
    }
  })
})
