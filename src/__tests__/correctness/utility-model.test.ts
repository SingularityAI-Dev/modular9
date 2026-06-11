import { describe, it, expect } from "vitest"
import {
  pickUtilityModel,
  UTILITY_MODELS,
  DEFAULT_SUMMARIZER_MODEL,
  DEFAULT_OPENAI_MODEL,
  DEFAULT_ANTHROPIC_MODEL,
} from "@/lib/execution/default-model"

/**
 * Credential-aware utility model resolver (pure selection half).
 *
 * The summarizer and improve-prompt call sites were hard-pinned to the NVIDIA
 * NIM summarizer model, so a user whose only BYOK key is anthropic or openai
 * hit "No API key stored for nvidia". pickUtilityModel routes these cheap
 * background calls in FREE-FIRST order (nvidia, then openai, then anthropic),
 * the same ordering as the look-ahead filter and the inverse of the Composer's
 * reliability-first ordering.
 */
describe("pickUtilityModel", () => {
  it("is free-first: NVIDIA beats both paid providers when all keys are held", () => {
    expect(pickUtilityModel(new Set(["nvidia", "openai", "anthropic"]))).toBe(
      UTILITY_MODELS.nvidia,
    )
  })

  it("prefers NVIDIA over Anthropic", () => {
    expect(pickUtilityModel(new Set(["nvidia", "anthropic"]))).toBe(UTILITY_MODELS.nvidia)
  })

  it("prefers OpenAI over Anthropic when no NVIDIA key", () => {
    expect(pickUtilityModel(new Set(["openai", "anthropic"]))).toBe(UTILITY_MODELS.openai)
  })

  it("routes to OpenAI with only an OpenAI key", () => {
    expect(pickUtilityModel(new Set(["openai"]))).toBe(UTILITY_MODELS.openai)
  })

  it("routes to Anthropic with only an Anthropic key", () => {
    expect(pickUtilityModel(new Set(["anthropic"]))).toBe(UTILITY_MODELS.anthropic)
  })

  it("routes to NVIDIA with only an NVIDIA key", () => {
    expect(pickUtilityModel(new Set(["nvidia"]))).toBe(UTILITY_MODELS.nvidia)
  })

  it("falls back to DEFAULT_SUMMARIZER_MODEL when no BYOK keys exist (preserves prior behavior: callLLM surfaces the missing-credential error)", () => {
    expect(pickUtilityModel(new Set())).toBe(DEFAULT_SUMMARIZER_MODEL)
  })

  it("ignores unknown providers and falls back", () => {
    expect(pickUtilityModel(new Set(["custom"]))).toBe(DEFAULT_SUMMARIZER_MODEL)
  })
})

describe("UTILITY_MODELS drift guard", () => {
  it("values are exactly the existing SSOT constants, no new model strings", () => {
    expect(UTILITY_MODELS).toEqual({
      nvidia: DEFAULT_SUMMARIZER_MODEL,
      openai: DEFAULT_OPENAI_MODEL,
      anthropic: DEFAULT_ANTHROPIC_MODEL,
    })
  })
})
