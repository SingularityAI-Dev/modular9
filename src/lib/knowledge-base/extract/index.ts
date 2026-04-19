import "server-only"
import { extractPdf } from "./pdf"
import { extractDocx } from "./docx"
import { extractMarkdown } from "./markdown"
import { extractText } from "./text"
import { DocumentExtractionError } from "./errors"

export { extractPdf, extractDocx, extractMarkdown, extractText, DocumentExtractionError }

/**
 * Mime-type-whitelisted extractor dispatch (V5 input validation).
 * Unknown mime types throw DocumentExtractionError — ingestDocument() will
 * roll back the transaction and surface the error message upstream.
 */
export async function extractByMime(
  mimeType: string,
  buffer: Buffer,
): Promise<string> {
  switch (mimeType) {
    case "application/pdf":
      return extractPdf(buffer)
    case "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
      return extractDocx(buffer)
    case "text/markdown":
      return extractMarkdown(buffer)
    case "text/plain":
      return extractText(buffer)
    default:
      throw new DocumentExtractionError(
        mimeType,
        new Error(`Unsupported mime type: ${mimeType}`),
      )
  }
}
