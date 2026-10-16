/**
 * OpenAI-compatible providers must use chat completions, not the Responses API.
 *
 * createOpenAI(...)(model) targets OpenAI's /responses endpoint. The compatible
 * providers (Gemini, OpenRouter, Groq, Mistral, Cerebras, Together, DeepInfra,
 * Hugging Face) implement /chat/completions; Gemini answers /responses with a
 * bare 404, so every agent node on a compatible provider failed. OpenAI itself
 * keeps the default model factory.
 */

import { describe, it, expect, vi, beforeEach } from "vitest"

const { generateTextMock, findFirstMock, createOpenAIMock, defaultFactory, chatFactory } = vi.hoisted(() => {
  const defaultFactory = vi.fn((model: string) => ({ route: "responses", model }))
  const chatFactory = vi.fn((model: string) => ({ route: "chat", model }))
  const createOpenAIMock = vi.fn((_opts: { apiKey: string; baseURL?: string }) => Object.assign(defaultFactory, { chat: chatFactory }))
  return { generateTextMock: vi.fn(), findFirstMock: vi.fn(), createOpenAIMock, defaultFactory, chatFactory }
})

vi.mock("ai", () => ({ generateText: generateTextMock, streamText: vi.fn() }))
vi.mock("@ai-sdk/openai", () => ({ createOpenAI: createOpenAIMock }))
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

beforeEach(() => {
  generateTextMock.mockReset()
  generateTextMock.mockResolvedValue({ text: "ok", usage: { inputTokens: 1, outputTokens: 1 } })
  findFirstMock.mockReset()
  findFirstMock.mockResolvedValue({ encryptedKey: "enc", provider: "stub" })
  createOpenAIMock.mockClear()
  defaultFactory.mockClear()
  chatFactory.mockClear()
})

function modelPassedToSdk() {
  return (generateTextMock.mock.calls[0]![0] as { model: { route: string; model: string } }).model
}

describe("callLLM routes OpenAI-compatible providers to chat completions", () => {
  it.each([
    ["gemini:gemini-3.5-flash", "gemini-3.5-flash", "generativelanguage.googleapis.com"],
    ["openrouter:anthropic/claude-sonnet-4.6", "anthropic/claude-sonnet-4.6", "openrouter.ai"],
    ["groq:llama-3.3-70b-versatile", "llama-3.3-70b-versatile", "api.groq.com"],
  ])("%s uses .chat() against its compatible base URL", async (ref, wire, host) => {
    await callLLM({ userId: "u1", model: ref, system: "s", prompt: "p" })
    expect(modelPassedToSdk()).toEqual({ route: "chat", model: wire })
    expect(chatFactory).toHaveBeenCalledWith(wire)
    expect(defaultFactory).not.toHaveBeenCalled()
    const opts = createOpenAIMock.mock.calls[0]![0]
    expect(opts.baseURL).toContain(host)
  })

  it("leaves OpenAI itself on the default model factory", async () => {
    await callLLM({ userId: "u1", model: "gpt-4o", system: "s", prompt: "p" })
    expect(modelPassedToSdk()).toEqual({ route: "responses", model: "gpt-4o" })
    expect(chatFactory).not.toHaveBeenCalled()
    const opts = createOpenAIMock.mock.calls[0]![0]
    expect(opts.baseURL).toBeUndefined()
  })
})
