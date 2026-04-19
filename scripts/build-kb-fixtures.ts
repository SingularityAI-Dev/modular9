/* eslint-disable no-console */
/**
 * Regenerate knowledge-base extractor fixtures under tests/fixtures/kb/.
 *
 * Run with:
 *   pnpm add -D pdf-lib docx && pnpm tsx scripts/build-kb-fixtures.ts && pnpm remove pdf-lib docx
 *
 * Fixtures produced (D-12 from 25-CONTEXT.md):
 *   - plain.pdf, unicode.pdf, empty.pdf, corrupt.pdf
 *   - plain.docx, unicode.docx, empty.docx, corrupt.docx
 *   - plain.md, plain.txt
 *
 * Total size budget: < 200KB per D-12. Generator typically produces ~15-25KB.
 */

import fs from "node:fs"
import path from "node:path"
import crypto from "node:crypto"
import { PDFDocument, StandardFonts } from "pdf-lib"
import { Document, Packer, Paragraph, TextRun } from "docx"

const OUT_DIR = path.resolve(__dirname, "..", "tests", "fixtures", "kb")

function writeFile(name: string, data: Buffer | string) {
  const p = path.join(OUT_DIR, name)
  fs.writeFileSync(p, data)
  const size = Buffer.isBuffer(data) ? data.length : Buffer.byteLength(data)
  console.log(`  wrote ${name} (${size} bytes)`)
}

async function buildPdf({
  text,
  draw,
}: {
  text: string
  draw: boolean
}): Promise<Buffer> {
  const doc = await PDFDocument.create()
  const page = doc.addPage([300, 200])
  if (draw) {
    const font = await doc.embedFont(StandardFonts.Helvetica)
    page.drawText(text, { x: 20, y: 150, size: 14, font })
  }
  const bytes = await doc.save()
  return Buffer.from(bytes)
}

async function buildDocx(text: string): Promise<Buffer> {
  const doc = new Document({
    sections: [
      {
        properties: {},
        children: [
          text.length === 0
            ? new Paragraph({ children: [] })
            : new Paragraph({ children: [new TextRun(text)] }),
        ],
      },
    ],
  })
  return Packer.toBuffer(doc)
}

async function main() {
  if (!fs.existsSync(OUT_DIR)) fs.mkdirSync(OUT_DIR, { recursive: true })
  console.log(`Writing fixtures to ${OUT_DIR}`)

  // Markdown + text — trivial UTF-8 files
  const plainMd = [
    "# Plan",
    "",
    "This is a markdown fixture. It has two paragraphs.",
    "",
    "It ends with a unicode check: café, résumé, 日本語, 🚀.",
    "",
  ].join("\n")
  writeFile("plain.md", plainMd)

  const plainTxt = ["Plain text fixture.", "Line two with ASCII only.", ""].join(
    "\n",
  )
  writeFile("plain.txt", plainTxt)

  // PDFs — pdf-lib StandardFonts.Helvetica supports Latin-1 only, so unicode
  // beyond WinAnsi falls back to a Latin-1 subset ("café résumé"). Emoji/CJK
  // require font embedding which inflates fixture size; out of scope for v1.5.
  writeFile(
    "plain.pdf",
    await buildPdf({
      text: "Hello world. This is a PDF fixture with two sentences.",
      draw: true,
    }),
  )
  writeFile(
    "unicode.pdf",
    await buildPdf({
      // Helvetica supports café/résumé (Latin-1); CJK/emoji would need font embedding.
      text: "café résumé",
      draw: true,
    }),
  )
  writeFile(
    "empty.pdf",
    await buildPdf({ text: "", draw: false }),
  )
  writeFile("corrupt.pdf", crypto.randomBytes(512))

  // DOCXs — docx.js handles full UTF-8 natively (no font embedding concern)
  writeFile("plain.docx", await buildDocx("Hello world. This is a DOCX fixture."))
  writeFile("unicode.docx", await buildDocx("café résumé 日本語"))
  writeFile("empty.docx", await buildDocx(""))
  writeFile("corrupt.docx", crypto.randomBytes(512))

  // Size budget check
  const total = fs
    .readdirSync(OUT_DIR)
    .reduce((acc, f) => acc + fs.statSync(path.join(OUT_DIR, f)).size, 0)
  console.log(`\nTotal fixture size: ${total} bytes (${Math.round(total / 1024)}KB)`)
  if (total > 200 * 1024) {
    throw new Error(`Fixture budget exceeded: ${total} > 200KB`)
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
