import { describe, it, expect } from "vitest"
import {
  pickComposerModel,
  COMPOSER_MODELS,
  DEFAULT_COMPOSER_MODEL,
} from "@/lib/execution/default-model"

/**
 * Credential-aware Composer model resolver (pure selection half).
 *
 * The Composer was hard-pinned to a NIM-only model (qwen3-coder), so a user
 * with a working Anthropic key still hit the timeout-prone NIM endpoint and a
 * 180s abort. pickComposerModel routes DAG generation to a reliable BYOK
 * provider in reliability-first order, falling back to NIM only when no strong
 * key exists.
 */
describe("pickComposerModel", () => {
  it("routes to Anthropic (claude-sonnet-4-6) when an Anthropic key is present", () => {
    expect(pickComposerModel(new Set(["anthropic"]))).toBe(COMPOSER_MODELS.anthropic)
    expect(COMPOSER_MODELS.anthropic).toBe("claude-sonnet-4-6")
  })

  it("routes to OpenAI (gpt-4o) when OpenAI is present but Anthropic is not", () => {
    expect(pickComposerModel(new Set(["openai"]))).toBe(COMPOSER_MODELS.openai)
    expect(COMPOSER_MODELS.openai).toBe("gpt-4o")
  })

  it("is reliability-first, not free-first: Anthropic beats NVIDIA", () => {
    expect(pickComposerModel(new Set(["nvidia", "anthropic"]))).toBe(COMPOSER_MODELS.anthropic)
  })

  it("prefers Anthropic over OpenAI when both are held", () => {
    expect(pickComposerModel(new Set(["openai", "anthropic"]))).toBe(COMPOSER_MODELS.anthropic)
  })

  it("prefers OpenAI over NVIDIA when no Anthropic key", () => {
    expect(pickComposerModel(new Set(["nvidia", "openai"]))).toBe(COMPOSER_MODELS.openai)
  })

  it("falls back to the NIM default with only an NVIDIA key", () => {
    // NVIDIA is the fallback
    expect(DEFAULT_COMPOSER_MODEL).toBe("nvidia/llama-3.3-nemotron-super-49b-v1")
    expect(pickComposerModel(new Set(["nvidia"]))).toBe("nvidia/llama-3.3-nemotron-super-49b-v1")
  })

  it("falls back to the NIM default when no BYOK keys exist", () => {
    expect(pickComposerModel(new Set())).toBe(DEFAULT_COMPOSER_MODEL)
  })
})
