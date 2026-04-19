import "server-only"

/**
 * Markdown passthrough — UTF-8 decode. No parsing; downstream chunker handles
 * paragraph boundaries via \n\n (which Markdown uses for paragraph breaks).
 */
export async function extractMarkdown(buffer: Buffer): Promise<string> {
  return buffer.toString("utf-8")
}
