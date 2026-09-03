/**
 * Regression cover for the output-contract bug found 2026-09-03.
 *
 * A LogicSpec declares its contract at `contracts.outputs`, and that is what
 * validateOutputContract enforces. But @logic-md/core only renders the
 * "respond with valid JSON matching this schema" prompt section from
 * `steps.<name>.output_schema`. Nothing connected the two, so a contract-bearing
 * node asked the model for prose and then failed it with
 * "Output contract violation: _root: Output is not valid JSON" — every model,
 * every run. 22 of the 25 shipped templates declare such a contract.
 */
import { describe, it, expect } from "vitest"
import { LogicMiddleware } from "@/lib/execution/logic-middleware"
import {
  validateOutputContract,
  buildJsonSchemaFromContractFields,
} from "@/lib/execution/contract-validator"
import type { LogicSpec } from "@logic-md/core"

// Mirrors what src/lib/templates/index.ts builds via logic('cot', { outputs }).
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

describe("LogicMiddleware: contracts.outputs reaches the prompt", () => {
  it("renders the JSON schema instruction for a spec that declares only contracts.outputs", async () => {
    const compiled = await new LogicMiddleware(specWithContract()).compile("article-writer")
    expect(compiled).not.toBeNull()
    const segment = compiled!.systemPromptSegment
    expect(segment).toContain("Required Output Format")
    expect(segment).toContain("valid JSON")
    // The declared fields must actually appear, not just a generic instruction.
    expect(segment).toContain("draft")
    expect(segment).toContain("notes")
  })

  it("puts the exact schema the validator uses in front of the model", async () => {
    const spec = specWithContract()
    const compiled = await new LogicMiddleware(spec).compile("article-writer")
    const expected = buildJsonSchemaFromContractFields(spec.contracts!.outputs!)
    expect(compiled!.outputSchema).toEqual(expected)
  })

  it("leaves an explicit step output_schema alone", async () => {
    const spec = specWithContract() as unknown as Record<string, unknown>
    spec.steps = {
      only: { description: "d", output_schema: { type: "object", properties: { custom: { type: "number" } } } },
    }
    const compiled = await new LogicMiddleware(spec as unknown as LogicSpec).compile("article-writer")
    expect(compiled!.outputSchema).toEqual({
      type: "object",
      properties: { custom: { type: "number" } },
    })
  })

  it("adds no output-format section when no contract is declared", async () => {
    const spec = {
      spec_version: "1.0",
      name: "template-cot",
      reasoning: { strategy: "cot", max_iterations: 5 },
    } as unknown as LogicSpec
    const compiled = await new LogicMiddleware(spec).compile("article-writer")
    expect(compiled!.systemPromptSegment).not.toContain("Required Output Format")
    expect(compiled!.outputSchema).toBeNull()
  })

  it("is idempotent across repeated compiles (merged specs are cached per plugin)", async () => {
    const middleware = new LogicMiddleware(specWithContract())
    const a = await middleware.compile("article-writer")
    const b = await middleware.compile("article-writer")
    expect(b!.outputSchema).toEqual(a!.outputSchema)
    expect(b!.systemPromptSegment).toBe(a!.systemPromptSegment)
  })

  it("accepts output that satisfies the schema it advertised", async () => {
    const spec = specWithContract()
    const result = validateOutputContract(
      JSON.stringify({ draft: "Durban is warm.", notes: "ok" }),
      spec
    )
    expect(result).toEqual({ valid: true, errors: [] })
  })
})

describe("validateOutputContract: fenced JSON", () => {
  const spec = specWithContract()

  it("accepts a ```json fenced object", () => {
    const out = '```json\n{"draft":"Durban is warm.","notes":"ok"}\n```'
    expect(validateOutputContract(out, spec).valid).toBe(true)
  })

  it("accepts a bare ``` fenced object", () => {
    expect(validateOutputContract('```\n{"draft":"x"}\n```', spec).valid).toBe(true)
  })

  it("still rejects prose", () => {
    const result = validateOutputContract("Durban is a warm coastal city.", spec)
    expect(result.valid).toBe(false)
    expect(result.errors[0]).toEqual({ field: "_root", message: "Output is not valid JSON" })
  })

  it("still rejects a missing required field", () => {
    const result = validateOutputContract('```json\n{"notes":"ok"}\n```', spec)
    expect(result.valid).toBe(false)
    expect(result.errors.some((e) => /draft/.test(e.message))).toBe(true)
  })
})
