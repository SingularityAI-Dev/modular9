import { describe, it, expect } from "vitest"
import { readFixture } from "./_helpers"
import {
  extractText,
  extractByMime,
  DocumentExtractionError,
} from "@/lib/knowledge-base/extract"

describe("extractText", () => {
  it("decodes UTF-8 passthrough", async () => {
    const text = await extractText(readFixture("plain.txt"))
    expect(text).toContain("Plain text fixture.")
  })

  it("routes via extractByMime dispatch", async () => {
    const text = await extractByMime("text/plain", readFixture("plain.txt"))
    expect(text).toContain("Plain text fixture.")
  })
})

describe("extractByMime — V5 input validation", () => {
  it("throws DocumentExtractionError on unsupported mime type", async () => {
    await expect(
      extractByMime("application/json", Buffer.from("{}")),
    ).rejects.toBeInstanceOf(DocumentExtractionError)
  })
})
