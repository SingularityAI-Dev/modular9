import "server-only"
import mammoth from "mammoth"
import { DocumentExtractionError } from "./errors"

const DOCX_MIME =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

/**
 * Extract plain text from a DOCX buffer using mammoth.
 * Returns "" for DOCXs with no text runs.
 * Throws DocumentExtractionError on corrupt / non-DOCX buffers.
 */
export async function extractDocx(buffer: Buffer): Promise<string> {
  try {
    const result = await mammoth.extractRawText({ buffer })
    return result.value ?? ""
  } catch (cause) {
    throw new DocumentExtractionError(DOCX_MIME, cause)
  }
}
