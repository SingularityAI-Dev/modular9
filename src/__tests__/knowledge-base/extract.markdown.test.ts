import { describe, it, expect } from "vitest"
import { readFixture } from "./_helpers"
import { extractMarkdown, extractByMime } from "@/lib/knowledge-base/extract"

describe("extractMarkdown", () => {
  it("decodes UTF-8 passthrough including unicode", async () => {
    const text = await extractMarkdown(readFixture("plain.md"))
    expect(text).toContain("# Plan")
    expect(text).toContain("café")
  })

  it("routes via extractByMime dispatch", async () => {
    const text = await extractByMime("text/markdown", readFixture("plain.md"))
    expect(text).toContain("# Plan")
  })
})
