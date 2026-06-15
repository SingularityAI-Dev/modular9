/**
 * Utility-LLM provider fallback chain.
 *
 * The summarizer and improve-prompt are utility-tier calls routed FREE-FIRST
 * (NVIDIA NIM when an NVIDIA key is held). NIM 503s under capacity saturation
 * (project_nvidia_503_capacity), which used to silently NULL the whole run
 * summary. callUtilityLLMWithFallback walks the user's HELD providers in order:
 * on a retry-worthy failure (429 / 5xx / timeout) or a missing/undecryptable
 * credential it advances to the next provider; on a deterministic client error
 * (400/402/404) it aborts so a real bug surfaces instead of being masked.
 *
 * Classification is by HTTP STATUS, never response-body text (per CLAUDE.md).
 */

import { describe, it, expect, vi, beforeEach } from "vitest"

const { callLLMMock } = vi.hoisted(() => ({ callLLMMock: vi.fn() }))
vi.mock("@/lib/execution/llm-gateway", () => ({ callLLM: callLLMMock }))

import { callUtilityLLMWithFallback } from "@/lib/execution/utility-llm"

function httpError(status: number): Error & { status: number } {
  const e = new Error(`HTTP ${status}`) as Error & { status: number }
  e.status = status
  return e
}

function namedError(name: string): Error {
  const e = new Error(name)
  e.name = name
  return e
}

// The Vercel AI SDK (OpenAI / Anthropic providers) throws APICallError, which
// carries the HTTP status on `statusCode`, NOT `status`. Only the NVIDIA path
// sets `status`. The classifier must read both, or AI-SDK errors all look
// status-less and wrongly advance.
function aiSdkError(statusCode: number): Error & { statusCode: number } {
  const e = new Error(`AI SDK HTTP ${statusCode}`) as Error & { statusCode: number }
  e.name = "AI_APICallError"
  e.statusCode = statusCode
  return e
}

const ok = (text: string) => ({ text, usage: { promptTokens: 1, completionTokens: 1 } })

describe("callUtilityLLMWithFallback", () => {
  beforeEach(() => callLLMMock.mockReset())

  it("returns the first model's result and never invokes fallback when it succeeds", async () => {
    callLLMMock.mockResolvedValueOnce(ok("first"))
    const res = await callUtilityLLMWithFallback({
      userId: "u1",
      models: ["model-a", "model-b"],
      system: "s",
      prompt: "p",
    })
    expect(res.text).toBe("first")
    expect(callLLMMock).toHaveBeenCalledTimes(1)
    expect(callLLMMock.mock.calls[0]![0]).toMatchObject({ model: "model-a" })
  })

  it("advances to the next held provider on a 503 and returns its result", async () => {
    callLLMMock.mockRejectedValueOnce(httpError(503)).mockResolvedValueOnce(ok("second"))
    const res = await callUtilityLLMWithFallback({
      userId: "u1",
      models: ["nim", "anthropic"],
      system: "s",
      prompt: "p",
    })
    expect(res.text).toBe("second")
    expect(callLLMMock).toHaveBeenCalledTimes(2)
    expect(callLLMMock.mock.calls[1]![0]).toMatchObject({ model: "anthropic" })
  })

  it("advances twice when the first two providers return retryable errors", async () => {
    callLLMMock
      .mockRejectedValueOnce(httpError(503))
      .mockRejectedValueOnce(httpError(429))
      .mockResolvedValueOnce(ok("third"))
    const res = await callUtilityLLMWithFallback({
      userId: "u1",
      models: ["nim", "anthropic", "openai"],
      system: "s",
      prompt: "p",
    })
    expect(res.text).toBe("third")
    expect(callLLMMock).toHaveBeenCalledTimes(3)
    expect(callLLMMock.mock.calls[2]![0]).toMatchObject({ model: "openai" })
  })

  it("skips a provider whose credential is missing rather than aborting the chain", async () => {
    callLLMMock
      .mockRejectedValueOnce(namedError("MissingCredentialError"))
      .mockResolvedValueOnce(ok("after-skip"))
    const res = await callUtilityLLMWithFallback({
      userId: "u1",
      models: ["nim", "anthropic"],
      system: "s",
      prompt: "p",
    })
    expect(res.text).toBe("after-skip")
    expect(callLLMMock).toHaveBeenCalledTimes(2)
  })

  it("throws the last error when every held provider fails", async () => {
    callLLMMock.mockRejectedValueOnce(httpError(503)).mockRejectedValueOnce(httpError(429))
    await expect(
      callUtilityLLMWithFallback({
        userId: "u1",
        models: ["nim", "anthropic"],
        system: "s",
        prompt: "p",
      }),
    ).rejects.toMatchObject({ status: 429 })
    expect(callLLMMock).toHaveBeenCalledTimes(2)
  })

  it("aborts immediately on a deterministic 400 without trying other providers", async () => {
    callLLMMock.mockRejectedValueOnce(httpError(400))
    await expect(
      callUtilityLLMWithFallback({
        userId: "u1",
        models: ["nim", "anthropic"],
        system: "s",
        prompt: "p",
      }),
    ).rejects.toMatchObject({ status: 400 })
    expect(callLLMMock).toHaveBeenCalledTimes(1)
  })

  it("aborts on a deterministic AI-SDK 400 (statusCode, not status) without trying other providers", async () => {
    callLLMMock.mockRejectedValueOnce(aiSdkError(400))
    await expect(
      callUtilityLLMWithFallback({
        userId: "u1",
        models: ["openai", "anthropic"],
        system: "s",
        prompt: "p",
      }),
    ).rejects.toMatchObject({ statusCode: 400 })
    expect(callLLMMock).toHaveBeenCalledTimes(1)
  })

  it("advances on an AI-SDK 503 (statusCode) and returns the next provider's result", async () => {
    callLLMMock.mockRejectedValueOnce(aiSdkError(503)).mockResolvedValueOnce(ok("recovered"))
    const res = await callUtilityLLMWithFallback({
      userId: "u1",
      models: ["openai", "anthropic"],
      system: "s",
      prompt: "p",
    })
    expect(res.text).toBe("recovered")
    expect(callLLMMock).toHaveBeenCalledTimes(2)
  })
})
