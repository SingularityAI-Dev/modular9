/**
 * llm-gateway schema mode.
 *
 * When a node declares an output contract, callLLM receives its JSON Schema as
 * `responseSchema` and asks AI SDK providers to generate in schema mode. A
 * provider or model that rejects schema mode (400/422) is retried once as
 * plain text; any other failure propagates unchanged. A schema-mode reply that
 * fails the SDK's own parse is returned as raw text, so the contract validator
 * judges it exactly as it did before schema mode existed.
 */

import { describe, it, expect, vi, beforeEach } from "vitest"

const { generateTextMock, streamTextMock, findFirstMock } = vi.hoisted(() => ({
  generateTextMock: vi.fn(),
  streamTextMock: vi.fn(),
  findFirstMock: vi.fn(),
}))

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("ai")>()
  return {
    Output: actual.Output,
    jsonSchema: actual.jsonSchema,
    NoObjectGeneratedError: actual.NoObjectGeneratedError,
    generateText: generateTextMock,
    streamText: streamTextMock,
  }
})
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

import { NoObjectGeneratedError } from "ai"
import { callLLM } from "@/lib/execution/llm-gateway"

const schema = {
  type: "object",
  properties: { verdict: { type: "string" } },
  required: ["verdict"],
}

function aiSdkError(statusCode: number): Error & { statusCode: number } {
  const e = new Error(`AI SDK error ${statusCode}`) as Error & { statusCode: number }
  e.name = "AI_APICallError"
  e.statusCode = statusCode
  return e
}

function ok(text: string) {
  return { text, usage: { inputTokens: 3, outputTokens: 2 } }
}

function optionsOfCall(n: number): Record<string, unknown> {
  return generateTextMock.mock.calls[n]![0] as Record<string, unknown>
}

beforeEach(() => {
  generateTextMock.mockReset()
  streamTextMock.mockReset()
  findFirstMock.mockReset()
  findFirstMock.mockResolvedValue({ encryptedKey: "enc", provider: "stub" })
})

describe("callLLM schema mode", () => {
  it("sends no output spec when no responseSchema is given", async () => {
    generateTextMock.mockResolvedValueOnce(ok("plain"))
    const result = await callLLM({ userId: "u1", model: "gpt-4o", system: "s", prompt: "p" })
    expect(result.text).toBe("plain")
    expect(optionsOfCall(0).output).toBeUndefined()
  })

  it("generates in schema mode when a responseSchema is given", async () => {
    generateTextMock.mockResolvedValueOnce(ok('{"verdict":"pass"}'))
    const result = await callLLM({
      userId: "u1",
      model: "claude-sonnet-4-6",
      system: "s",
      prompt: "p",
      responseSchema: schema,
    })
    expect(result.text).toBe('{"verdict":"pass"}')
    expect(optionsOfCall(0).output).toBeDefined()
    // Strict mode rejects optional properties, which contracts routinely declare.
    expect(optionsOfCall(0).providerOptions).toEqual({ openai: { strictJsonSchema: false } })
  })

  it.each([400, 422])("retries once as plain text when the provider rejects schema mode with %i", async (status) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    generateTextMock.mockRejectedValueOnce(aiSdkError(status)).mockResolvedValueOnce(ok("fallback text"))
    const result = await callLLM({
      userId: "u1",
      model: "groq:llama-x",
      system: "s",
      prompt: "p",
      responseSchema: schema,
    })
    expect(result.text).toBe("fallback text")
    expect(generateTextMock).toHaveBeenCalledTimes(2)
    expect(optionsOfCall(0).output).toBeDefined()
    expect(optionsOfCall(1).output).toBeUndefined()
    expect(optionsOfCall(1).providerOptions).toBeUndefined()
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("rejected schema mode"))
    warn.mockRestore()
  })

  it("does not fall back on other failures, and still stamps the provider", async () => {
    generateTextMock.mockRejectedValueOnce(aiSdkError(503))
    await expect(
      callLLM({ userId: "u1", model: "gpt-4o", system: "s", prompt: "p", responseSchema: schema }),
    ).rejects.toMatchObject({ provider: "openai", statusCode: 503 })
    expect(generateTextMock).toHaveBeenCalledTimes(1)
  })

  it("returns the raw text when the schema-mode reply fails the SDK's own parse", async () => {
    generateTextMock.mockRejectedValueOnce(
      new NoObjectGeneratedError({
        message: "No object generated: response did not match schema.",
        text: "not json at all",
        response: { id: "r1", timestamp: new Date(0), modelId: "m" },
        usage: { inputTokens: 5, outputTokens: 4 } as never,
        finishReason: "stop",
      }),
    )
    const onFinish = vi.fn()
    const result = await callLLM({
      userId: "u1",
      model: "gpt-4o",
      system: "s",
      prompt: "p",
      responseSchema: schema,
      onFinish,
    })
    expect(result).toEqual({ text: "not json at all", usage: { promptTokens: 5, completionTokens: 4 } })
    expect(onFinish).toHaveBeenCalledWith({ promptTokens: 5, completionTokens: 4 })
  })

  it("passes the output spec on the streaming path too", async () => {
    streamTextMock.mockReturnValue({
      text: Promise.resolve('{"verdict":"pass"}'),
      usage: Promise.resolve({ inputTokens: 1, outputTokens: 1 }),
    })
    const result = await callLLM({
      userId: "u1",
      model: "gpt-4o",
      system: "s",
      prompt: "p",
      responseSchema: schema,
      onChunk: () => {},
    })
    expect(result.text).toBe('{"verdict":"pass"}')
    expect((streamTextMock.mock.calls[0]![0] as Record<string, unknown>).output).toBeDefined()
  })
})
