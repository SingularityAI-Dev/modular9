import { describe, it, expect } from "vitest"
import { extractJsonBlock, repairLlmJson, parseAgentJson } from "@/lib/composer/parse-response"

// The four JSON repairs were the highest-value untested logic in the old
// chatWithAgent (remediation plan Phase 3). Fixtures mirror real LLM output
// failure shapes observed in the composer path.

describe("extractJsonBlock", () => {
  it("takes the greedy first-{ to last-} block", () => {
    expect(extractJsonBlock('prose before {"a":1} prose after')).toBe('{"a":1}')
    expect(extractJsonBlock('x {"a":{"b":2}} y {"c":3} z')).toBe('{"a":{"b":2}} y {"c":3}')
  })

  it("returns null when no object is present", () => {
    expect(extractJsonBlock("no json here")).toBeNull()
  })
})

describe("repairLlmJson", () => {
  it("strips single-line comments", () => {
    const raw = '{\n"a": 1 // the a value\n}'
    expect(JSON.parse(repairLlmJson(raw))).toEqual({ a: 1 })
  })

  it("strips multi-line comments", () => {
    const raw = '{ /* header\ncomment */ "a": 1 }'
    expect(JSON.parse(repairLlmJson(raw))).toEqual({ a: 1 })
  })

  it("converts single-quoted values after :, [ and { to double-quoted", () => {
    const raw = "{\"list\": ['x', 'y'], \"k\": 'v'}"
    expect(JSON.parse(repairLlmJson(raw))).toEqual({ list: ["x", "y"], k: "v" })
  })

  it("does not touch apostrophes inside double-quoted strings", () => {
    const raw = '{"msg": "it\'s fine"}'
    expect(JSON.parse(repairLlmJson(raw))).toEqual({ msg: "it's fine" })
  })

  it("removes trailing commas before } and ]", () => {
    const raw = '{"a": [1, 2,], "b": {"c": 3,},}'
    expect(JSON.parse(repairLlmJson(raw))).toEqual({ a: [1, 2], b: { c: 3 } })
  })

  it("repairs all four defects stacked in one payload", () => {
    const raw = `{
      // node list
      "nodes": ['n1', 'n2',], /* done */
      "message": 'ok',
    }`
    expect(JSON.parse(repairLlmJson(raw))).toEqual({ nodes: ["n1", "n2"], message: "ok" })
  })
})

describe("parseAgentJson", () => {
  it("parses a repaired payload end to end", () => {
    const text = "Here is the workflow:\n{\"message\": 'built', \"summary\": \"ok\",}"
    const result = parseAgentJson(text)
    expect(result).toEqual({ status: "ok", parsed: { message: "built", summary: "ok" } })
  })

  it("reports invalid when repair cannot save the payload", () => {
    expect(parseAgentJson('{"a": <unclosed>}')).toEqual({ status: "invalid" })
  })

  it("reports none when there is no JSON object at all", () => {
    expect(parseAgentJson("plain prose answer")).toEqual({ status: "none" })
  })
})
