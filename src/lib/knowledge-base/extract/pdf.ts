import "server-only"
import { PDFParse } from "pdf-parse"
import { DocumentExtractionError } from "./errors"

/**
 * Extract plain text from a PDF buffer using pdf-parse v2 (class-based API).
 * Returns "" for PDFs with no extractable text (e.g., empty documents or
 * image-only scans — OCR is out of scope for v1.5, see KB-V2-01).
 * Throws DocumentExtractionError on corrupt / non-PDF buffers.
 */
export async function extractPdf(buffer: Buffer): Promise<string> {
  let parser: PDFParse | null = null
  try {
    parser = new PDFParse({ data: buffer })
    // pageJoiner: "" suppresses pdf-parse's default `-- N of M --` page marker
    // which would otherwise leak library metadata into the extracted text
    // (and cause empty PDFs to return that marker instead of "").
    const result = await parser.getText({ pageJoiner: "" })
    return result.text ?? ""
  } catch (cause) {
    throw new DocumentExtractionError("application/pdf", cause)
  } finally {
    // Free pdfjs-dist worker threads — prevents worker starvation on Render free-tier.
    if (parser) {
      try {
        await parser.destroy()
      } catch {
        /* swallow destroy errors — primary error (if any) already thrown */
      }
    }
  }
}
