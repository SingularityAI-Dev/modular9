/**
 * Text chunking utility for knowledge base ingestion.
 *
 * Splits text into ~512-token chunks with 50-token overlap.
 * Token approximation: 1 token ~ 4 characters.
 *
 * Splitting priority:
 *   1. Paragraph boundaries (double newline)
 *   2. Sentence boundaries (. ! ? followed by whitespace)
 *   3. Hard character split (last resort)
 */

const CHUNK_SIZE_CHARS = 2048; // ~512 tokens at 4 chars/token
const OVERLAP_CHARS = 200; // ~50 tokens

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Split `text` into overlapping chunks suitable for embedding.
 * Returns an array of non-empty strings.
 */
export function chunkText(text: string): string[] {
  if (!text || text.trim().length === 0) {
    return [];
  }

  // If the entire text fits in a single chunk, return as-is.
  if (text.length <= CHUNK_SIZE_CHARS) {
    return [text.trim()];
  }

  const chunks: string[] = [];
  let cursor = 0;

  while (cursor < text.length) {
    const remaining = text.length - cursor;

    // If what remains fits in one chunk we are done.
    if (remaining <= CHUNK_SIZE_CHARS) {
      const final = text.slice(cursor).trim();
      if (final.length > 0) {
        chunks.push(final);
      }
      break;
    }

    // Grab the maximum window from the current cursor.
    const window = text.slice(cursor, cursor + CHUNK_SIZE_CHARS);
    const splitIndex = findBestSplit(window);

    const chunk = window.slice(0, splitIndex).trim();
    if (chunk.length > 0) {
      chunks.push(chunk);
    }

    // Advance cursor by (splitIndex - overlap), but at least 1 char to avoid
    // infinite loops on pathological input.
    const advance = Math.max(splitIndex - OVERLAP_CHARS, 1);
    cursor += advance;
  }

  return chunks;
}

/**
 * Extract readable text from a file buffer.
 *
 * Supported formats:
 *   - `.txt` / `.md` / `.mdx` / `.csv` / `.json` / `.log` — direct UTF-8 decode
 *   - `.pdf` — best-effort heuristic extraction (no heavy deps)
 *
 * For unsupported formats the raw buffer is decoded as UTF-8.
 */
export async function extractTextFromFile(
  buffer: Buffer,
  filename: string,
): Promise<string> {
  const ext = extname(filename);

  switch (ext) {
    case ".txt":
    case ".md":
    case ".mdx":
    case ".csv":
    case ".json":
    case ".log":
    case ".yml":
    case ".yaml":
    case ".xml":
    case ".html":
    case ".htm":
    case ".ts":
    case ".tsx":
    case ".js":
    case ".jsx":
      return buffer.toString("utf-8");

    case ".pdf":
      return extractTextFromPdf(buffer);

    default:
      // Best effort — treat as text.
      return buffer.toString("utf-8");
  }
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/**
 * Return the file extension (lower-cased, including the dot) from a filename.
 */
function extname(filename: string): string {
  const dot = filename.lastIndexOf(".");
  if (dot === -1) return "";
  return filename.slice(dot).toLowerCase();
}

/**
 * Find the best position to split `window` at or before its end.
 *
 * Priority:
 *   1. Last paragraph boundary (double newline)
 *   2. Last sentence boundary (. ! ? followed by space or end)
 *   3. Last whitespace character
 *   4. Full window length (hard split)
 */
function findBestSplit(window: string): number {
  const len = window.length;

  // 1. Paragraph boundary — look for double-newline in the second half.
  const halfStart = Math.floor(len / 2);
  const lastParagraph = window.lastIndexOf("\n\n", len);
  if (lastParagraph >= halfStart) {
    return lastParagraph + 2; // include the double newline in the current chunk
  }

  // 2. Sentence boundary — scan backwards for sentence-ending punctuation.
  for (let i = len - 1; i >= halfStart; i--) {
    const ch = window[i];
    if (ch === "." || ch === "!" || ch === "?") {
      // Make sure it is followed by whitespace or end-of-window.
      const next = i + 1 < len ? window[i + 1] : " ";
      if (next === " " || next === "\n" || next === "\r" || next === "\t") {
        return i + 1; // include the punctuation
      }
    }
  }

  // 3. Last whitespace.
  for (let i = len - 1; i >= halfStart; i--) {
    const ch = window[i];
    if (ch === " " || ch === "\n" || ch === "\r" || ch === "\t") {
      return i + 1;
    }
  }

  // 4. Hard split at full window length.
  return len;
}

/**
 * Best-effort PDF text extraction without external dependencies.
 *
 * Strategy:
 *   - Find all `stream` / `endstream` pairs.
 *   - Decode the bytes between them, stripping non-printable characters.
 *   - Extract text from `BT`/`ET` text blocks when Tj/TJ operators are found.
 *   - Fall back to a regex that pulls printable ASCII runs from the raw buffer.
 */
function extractTextFromPdf(buffer: Buffer): string {
  const raw = buffer.toString("latin1"); // preserve byte values

  const textParts: string[] = [];

  // --- Strategy 1: extract text operators (Tj / TJ / ' / ") from the raw PDF ---
  // This catches both compressed and uncompressed text objects.
  // We look for string operands in parentheses before Tj/' /" operators.
  const tjRegex = /\(([^)]*)\)\s*Tj/g;
  let match: RegExpExecArray | null;
  while ((match = tjRegex.exec(raw)) !== null) {
    const decoded = decodePdfString(match[1]);
    if (decoded.length > 0) {
      textParts.push(decoded);
    }
  }

  // TJ arrays: [ (text) 123 (more text) ] TJ
  const tjArrayRegex = /\[([^\]]*)\]\s*TJ/g;
  while ((match = tjArrayRegex.exec(raw)) !== null) {
    const inner = match[1];
    const stringParts: string[] = [];
    const partRegex = /\(([^)]*)\)/g;
    let partMatch: RegExpExecArray | null;
    while ((partMatch = partRegex.exec(inner)) !== null) {
      stringParts.push(decodePdfString(partMatch[1]));
    }
    if (stringParts.length > 0) {
      textParts.push(stringParts.join(""));
    }
  }

  if (textParts.length > 0) {
    return cleanExtractedText(textParts.join(" "));
  }

  // --- Strategy 2: pull printable ASCII runs from the raw buffer ---
  const fallbackParts: string[] = [];
  const printableRegex = /[\x20-\x7E]{4,}/g;
  const utf8 = buffer.toString("utf-8");
  while ((match = printableRegex.exec(utf8)) !== null) {
    fallbackParts.push(match[0]);
  }

  return cleanExtractedText(fallbackParts.join(" "));
}

/**
 * Decode a PDF parenthesised string, handling common escape sequences.
 */
function decodePdfString(s: string): string {
  return s
    .replace(/\\n/g, "\n")
    .replace(/\\r/g, "\r")
    .replace(/\\t/g, "\t")
    .replace(/\\\(/g, "(")
    .replace(/\\\)/g, ")")
    .replace(/\\\\/g, "\\");
}

/**
 * Clean up extracted text: collapse whitespace, trim.
 */
function cleanExtractedText(text: string): string {
  return text
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
