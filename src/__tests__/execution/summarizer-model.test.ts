/**
 * Summarizer model passthrough.
 *
 * summarizeRun is documented pure (no DB), so credential-aware model
 * resolution happens at the call site (the worker/inline executor resolve via
 * resolveUtilityModelChain and pass the chain in). These tests pin the
 * contract: an explicit args.models chain is walked with provider fallback; a
 * single args.model still works as a one-element chain; when neither is set the
 * call falls back to DEFAULT_SUMMARIZER_MODEL exactly as before.
 */

import { describe, it, expect, vi, beforeEach } from "vitest"
import { DEFAULT_SUMMARIZER_MODEL } from "@/lib/execution/default-model"

const { callLLMMock } = vi.hoisted(() => ({
  // Typed parameter, not a bare `async () => ...`: without it the mock infers
  // a zero-arg signature and `mock.calls[0][0]` is a type error under tsc.
  callLLMMock: vi.fn(async (_opts: { model?: string }) => ({
    text: "A summary of the run.",
    usage: { promptTokens: 10, completionTokens: 5 },
  })),
}))

vi.mock("@/lib/execution/llm-gateway", () => ({
  callLLM: callLLMMock,
}))

import { summarizeRun } from "@/lib/execution/summarizer"
import type { NodeLog } from "@/types/execution"

const nodeLogs = [
  { nodeId: "n1", nodeName: "Writer", output: "Wrote a blog post." },
] as unknown as NodeLog[]

function httpError(status: number): Error & { status: number } {
  const e = new Error(`HTTP ${status}`) as Error & { status: number }
  e.status = status
  return e
}

describe("summarizeRun model passthrough", () => {
  beforeEach(() => {
    callLLMMock.mockReset()
    callLLMMock.mockResolvedValue({
      text: "A summary of the run.",
      usage: { promptTokens: 10, completionTokens: 5 },
    })
  })

  it("uses the explicit model when provided", async () => {
    const result = await summarizeRun({
      runId: "run-1",
      userId: "user-1",
      nodeLogs,
      model: "resolved/utility-model",
    })
    expect(result).not.toBeNull()
    expect(callLLMMock).toHaveBeenCalledTimes(1)
    expect(callLLMMock.mock.calls[0]![0]).toMatchObject({ model: "resolved/utility-model" })
  })

  it("falls back to DEFAULT_SUMMARIZER_MODEL when no model is provided", async () => {
    const result = await summarizeRun({
      runId: "run-2",
      userId: "user-1",
      nodeLogs,
    })
    expect(result).not.toBeNull()
    expect(callLLMMock).toHaveBeenCalledTimes(1)
    expect(callLLMMock.mock.calls[0]![0]).toMatchObject({ model: DEFAULT_SUMMARIZER_MODEL })
  })

  it("walks the models chain: a NIM 503 falls back to the next provider and the summary populates", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    callLLMMock
      .mockRejectedValueOnce(httpError(503))
      .mockResolvedValueOnce({ text: "Recovered summary.", usage: { promptTokens: 8, completionTokens: 4 } })
    const result = await summarizeRun({
      runId: "run-3",
      userId: "user-1",
      nodeLogs,
      models: ["nvidia/model", "anthropic/model"],
    })
    expect(result).toEqual({ summary: "Recovered summary.", tokens: 12 })
    expect(callLLMMock).toHaveBeenCalledTimes(2)
    expect(callLLMMock.mock.calls[1]![0]).toMatchObject({ model: "anthropic/model" })
    // No skip line on a recovered run; only the fallback warning from the chain.
    expect(warnSpy).not.toHaveBeenCalledWith(expect.stringContaining("[summarizer] runId=run-3 skipped"))
    warnSpy.mockRestore()
  })

  it("returns null and logs the skip line only after every provider in the chain has failed", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    callLLMMock.mockRejectedValue(httpError(503))
    const result = await summarizeRun({
      runId: "run-4",
      userId: "user-1",
      nodeLogs,
      models: ["nvidia/model", "anthropic/model"],
    })
    expect(result).toBeNull()
    expect(callLLMMock).toHaveBeenCalledTimes(2)
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("[summarizer] runId=run-4 skipped:"))
    warnSpy.mockRestore()
  })
})
