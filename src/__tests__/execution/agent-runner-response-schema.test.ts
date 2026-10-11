/**
 * agent-runner passes a node's declared output contract to the gateway as
 * `responseSchema`, built from the same merged spec and the same builder the
 * contract validator uses, so the schema the model generates against is the
 * schema it is judged against. No contract, no schema: plain text as before.
 */

import { describe, it, expect, vi, beforeEach } from "vitest"
import type { Node } from "@xyflow/react"
import type { LogicSpec } from "@logic-md/core"

const { callLLMMock } = vi.hoisted(() => ({ callLLMMock: vi.fn() }))

vi.mock("@/lib/execution/llm-gateway", () => ({ callLLM: callLLMMock }))
vi.mock("@/lib/plugins/registry", () => ({
  loadPluginSystemPrompt: vi.fn(async () => "You are a writer."),
  loadSkillContent: vi.fn(async () => ({ content: "" })),
  loadAllSkillsContent: vi.fn(async () => ({ content: "" })),
  loadPluginLogicSpec: vi.fn(async () => null),
}))
vi.mock("@/lib/custom-skills.server", () => ({ assembleSkillModifiers: () => "" }))
vi.mock("@/lib/models/catalog", () => ({ getUserModelCatalog: vi.fn(async () => []) }))
vi.mock("@/lib/db", () => ({ db: {} }))

import { runAgentNode } from "@/lib/execution/agent-runner"
import { LogicMiddleware } from "@/lib/execution/logic-middleware"
import { buildJsonSchemaFromContractFields } from "@/lib/execution/contract-validator"

function specWithContract(): LogicSpec {
  return {
    spec_version: "1.0",
    name: "template-cot",
    reasoning: { strategy: "cot", max_iterations: 5 },
    contracts: {
      outputs: [
        { name: "draft", type: "string", required: true },
        { name: "notes", type: "string" },
      ],
    },
  } as unknown as LogicSpec
}

function node(): Node {
  return {
    id: "n1",
    type: "specialist",
    position: { x: 0, y: 0 },
    data: { pluginId: "article-writer", pluginName: "Writer", selectedModel: "gpt-4o" },
  }
}

function run(logicMiddleware?: LogicMiddleware) {
  return runAgentNode({
    node: node(),
    previousOutput: null,
    userId: "u1",
    signal: new AbortController().signal,
    onEvent: async () => {},
    logicMiddleware,
  })
}

beforeEach(() => {
  callLLMMock.mockReset()
  callLLMMock.mockResolvedValue({ text: '{"draft":"hello"}', usage: { promptTokens: 1, completionTokens: 1 } })
})

describe("runAgentNode responseSchema", () => {
  it("passes the contract's JSON Schema when an output contract is declared", async () => {
    const spec = specWithContract()
    await run(new LogicMiddleware(spec))
    const args = callLLMMock.mock.calls[0]![0] as { responseSchema?: unknown }
    expect(args.responseSchema).toEqual(buildJsonSchemaFromContractFields(spec.contracts!.outputs!))
  })

  it("passes no schema when there is no logic middleware", async () => {
    await run(undefined)
    const args = callLLMMock.mock.calls[0]![0] as { responseSchema?: unknown }
    expect(args.responseSchema).toBeUndefined()
  })

  it("passes no schema when the merged spec declares no output contract", async () => {
    const spec = { spec_version: "1.0", name: "no-contract", reasoning: { strategy: "cot" } } as unknown as LogicSpec
    await run(new LogicMiddleware(spec))
    const args = callLLMMock.mock.calls[0]![0] as { responseSchema?: unknown }
    expect(args.responseSchema).toBeUndefined()
  })
})
