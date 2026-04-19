import "server-only"

/**
 * Plain text passthrough — UTF-8 decode.
 */
export async function extractText(buffer: Buffer): Promise<string> {
  return buffer.toString("utf-8")
}
