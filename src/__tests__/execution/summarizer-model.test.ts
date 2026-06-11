/**
 * Summarizer model passthrough.
 *
 * summarizeRun is documented pure (no DB), so credential-aware model
 * resolution happens at the call site (execution.worker.ts resolves via
 * resolveUtilityModel and passes it in). These tests pin the contract:
 * an explicit args.model is used verbatim; when omitted, the call falls
 * back to DEFAULT_SUMMARIZER_MODEL exactly as before.
 */

import { describe, it, expect, vi, beforeEach } from "vitest"
import { DEFAULT_SUMMARIZER_MODEL } from "@/lib/execution/default-model"

const { callLLMMock } = vi.hoisted(() => ({
  callLLMMock: vi.fn(async () => ({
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

describe("summarizeRun model passthrough", () => {
  beforeEach(() => {
    callLLMMock.mockClear()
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
})
