/**
 * Thrown by extract/* modules on V10 library failure (corrupt buffer,
 * unsupported format) or V5 input validation (unknown mime type).
 * Phase 26's worker surfaces .message in kb_documents.errorMessage.
 */
export class DocumentExtractionError extends Error {
  public readonly mimeType: string
  public readonly cause: unknown

  constructor(mimeType: string, cause: unknown) {
    const causeMsg = cause instanceof Error ? cause.message : String(cause)
    super(`Failed to extract text from ${mimeType}: ${causeMsg}`)
    this.name = "DocumentExtractionError"
    this.mimeType = mimeType
    this.cause = cause
  }
}
