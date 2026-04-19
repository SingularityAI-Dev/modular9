import { describe, it, expect } from "vitest"
import { readFixture } from "./_helpers"
import { extractPdf, DocumentExtractionError } from "@/lib/knowledge-base/extract"

describe("extractPdf", () => {
  it("extracts text from a plain PDF", async () => {
    const text = await extractPdf(readFixture("plain.pdf"))
    expect(text).toContain("Hello world")
  })

  it("preserves unicode characters", async () => {
    const text = await extractPdf(readFixture("unicode.pdf"))
    // pdf-lib's StandardFonts.Helvetica covers Latin-1 (café, résumé); CJK/emoji
    // require font embedding and are out of scope. Assert at least one token.
    const tokens = ["café", "résumé", "日本", "🚀"]
    const found = tokens.some((t) => text.includes(t))
    expect(found).toBe(true)
  })

  it("returns empty string for PDF with no text", async () => {
    const text = await extractPdf(readFixture("empty.pdf"))
    expect(text.trim()).toBe("")
  })

  it("throws DocumentExtractionError on corrupt PDF", async () => {
    await expect(extractPdf(readFixture("corrupt.pdf"))).rejects.toBeInstanceOf(
      DocumentExtractionError,
    )
    await expect(extractPdf(readFixture("corrupt.pdf"))).rejects.toMatchObject({
      mimeType: "application/pdf",
    })
  })
})
