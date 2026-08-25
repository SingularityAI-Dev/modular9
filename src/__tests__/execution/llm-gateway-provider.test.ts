/**
 * llm-gateway provider stamping.
 *
 * The NVIDIA direct-fetch path already sets `err.provider = "nvidia"` before
 * throwing, so error-normalizer's detectProvider can attribute it from the
 * field. The OpenAI / Anthropic branches go through the Vercel AI SDK, whose
 * APICallError carries no provider, so attribution used to fall back to
 * sniffing the provider name out of the message text. callLLM now stamps
 * `provider` on AI-SDK errors at the gateway boundary, where the active
 * provider (inferProvider(model)) is known, making attribution deterministic.
 */

import { describe, it, expect, vi, beforeEach } from "vitest"

const { generateTextMock, streamTextMock, findFirstMock } = vi.hoisted(() => ({
  generateTextMock: vi.fn(),
  streamTextMock: vi.fn(),
  findFirstMock: vi.fn(),
}))

vi.mock("ai", () => ({ generateText: generateTextMock, streamText: streamTextMock }))
vi.mock("@ai-sdk/openai", () => ({ createOpenAI: () => () => ({}) }))
vi.mock("@ai-sdk/anthropic", () => ({ createAnthropic: () => () => ({}) }))
vi.mock("@/lib/crypto", () => ({ decryptApiKey: () => "decrypted-test-key" }))
vi.mock("@/lib/db", () => {
  const db = {
    query: { encryptedCredentials: { findFirst: findFirstMock } },
    execute: vi.fn().mockResolvedValue(undefined),
    transaction: vi.fn(async (fn: (tx: unknown) => unknown) => fn(db)),
  }
  return { db }
})

import { callLLM } from "@/lib/execution/llm-gateway"

// AI SDK APICallError shape: HTTP status on statusCode, no provider field.
function aiSdkError(statusCode: number): Error & { statusCode: number } {
  const e = new Error(`AI SDK error ${statusCode}`) as Error & { statusCode: number }
  e.name = "AI_APICallError"
  e.statusCode = statusCode
  return e
}

beforeEach(() => {
  generateTextMock.mockReset()
  streamTextMock.mockReset()
  findFirstMock.mockReset()
  // A decryptable credential exists for whichever provider is looked up.
  findFirstMock.mockResolvedValue({ encryptedKey: "enc", provider: "stub" })
})

describe("callLLM stamps provider on AI-SDK errors (OpenAI/Anthropic branches)", () => {
  it("stamps provider=openai on a generateText failure", async () => {
    generateTextMock.mockRejectedValueOnce(aiSdkError(400))
    await expect(
      callLLM({ userId: "u1", model: "gpt-4o", system: "s", prompt: "p" }),
    ).rejects.toMatchObject({ provider: "openai", statusCode: 400 })
  })

  it("stamps provider=anthropic on a generateText failure", async () => {
    generateTextMock.mockRejectedValueOnce(aiSdkError(429))
    await expect(
      callLLM({ userId: "u1", model: "claude-sonnet-4-6", system: "s", prompt: "p" }),
    ).rejects.toMatchObject({ provider: "anthropic", statusCode: 429 })
  })

  it("stamps provider on a streamText (onChunk) failure too", async () => {
    streamTextMock.mockReturnValue({
      get text() {
        return Promise.reject(aiSdkError(503))
      },
      get usage() {
        return Promise.resolve({ inputTokens: 0, outputTokens: 0 })
      },
    })
    await expect(
      callLLM({ userId: "u1", model: "gpt-4o", system: "s", prompt: "p", onChunk: () => {} }),
    ).rejects.toMatchObject({ provider: "openai", statusCode: 503 })
  })

  it("is additive: leaves an already-present provider field intact", async () => {
    const err = aiSdkError(500) as Error & { statusCode: number; provider: string }
    err.provider = "preset"
    generateTextMock.mockRejectedValueOnce(err)
    await expect(
      callLLM({ userId: "u1", model: "gpt-4o", system: "s", prompt: "p" }),
    ).rejects.toMatchObject({ provider: "preset" })
  })

  it("does not stamp on success", async () => {
    generateTextMock.mockResolvedValueOnce({
      text: "ok",
      usage: { inputTokens: 1, outputTokens: 1 },
    })
    const result = await callLLM({ userId: "u1", model: "gpt-4o", system: "s", prompt: "p" })
    expect(result.text).toBe("ok")
  })
})
