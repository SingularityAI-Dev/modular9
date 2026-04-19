import { describe, it, expect } from "vitest"
import { readFixture } from "./_helpers"
import { extractDocx, DocumentExtractionError } from "@/lib/knowledge-base/extract"

const DOCX_MIME =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

describe("extractDocx", () => {
  it("extracts text from a plain DOCX", async () => {
    const text = await extractDocx(readFixture("plain.docx"))
    expect(text).toContain("Hello world")
  })

  it("preserves unicode characters", async () => {
    const text = await extractDocx(readFixture("unicode.docx"))
    const tokens = ["café", "résumé", "日本"]
    expect(tokens.some((t) => text.includes(t))).toBe(true)
  })

  it("returns empty string for DOCX with no text runs", async () => {
    const text = await extractDocx(readFixture("empty.docx"))
    expect(text.trim()).toBe("")
  })

  it("throws DocumentExtractionError on corrupt DOCX", async () => {
    await expect(extractDocx(readFixture("corrupt.docx"))).rejects.toBeInstanceOf(
      DocumentExtractionError,
    )
    await expect(extractDocx(readFixture("corrupt.docx"))).rejects.toMatchObject({
      mimeType: DOCX_MIME,
    })
  })
})
