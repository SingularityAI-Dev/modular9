/**
 * Text chunking utility for knowledge base ingestion.
 *
 * Splits text into ~350-token chunks with 35-token overlap (char-based, with
 * margin for dense content like markdown/code).
 *
 * Token approximation: 1 token ~ 4 characters is an English-prose average.
 * Markdown with code blocks, URLs, table syntax, and CJK can tokenize denser
 * (closer to 1 token / 2 chars) — so we cap CHUNK_SIZE_CHARS well under the
 * 2048 char ≈ 512 token ceiling of nv-embedqa-e5-v5 to leave headroom.
 * The proper fix (load model's actual sentencepiece tokenizer) is deferred —
 * see Phase 27 UAT seed for "Token-aware chunker with HF tokenizer".
 *
 * Splitting priority:
 *   1. Paragraph boundaries (double newline)
 *   2. Sentence boundaries (. ! ? followed by whitespace)
 *   3. Hard character split (last resort)
 */

import { extractByMime, DocumentExtractionError } from "./extract"

const CHUNK_SIZE_CHARS = 1400; // ~350 tokens at 4 chars/token (with margin for dense content)
const OVERLAP_CHARS = 140; // ~35 tokens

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
 * SHIM — wired to `extract/index.ts::extractByMime`. Kept for backwards compat
 * with `src/app/api/knowledge-base/ingest/route.ts` which imports this symbol.
 * Phase 27 rewrites that route to call `ingestDocument()` directly and this
 * shim is removed.
 *
 * Supported formats (mapped to canonical mime types):
 *   - `.pdf`                               → application/pdf
 *   - `.docx`                              → application/vnd.openxmlformats-officedocument.wordprocessingml.document
 *   - `.md`, `.mdx`                        → text/markdown
 *   - `.txt`, `.log`                       → text/plain
 *   - anything else                        → UTF-8 passthrough (legacy behaviour)
 *
 * On extractor failure, logs a warning and returns "" (the existing route
 * translates empty string into a 400 "Could not extract text from file").
 */
export async function extractTextFromFile(
  buffer: Buffer,
  filename: string,
): Promise<string> {
  const ext = extname(filename);

  const mime =
    ext === ".pdf"
      ? "application/pdf"
      : ext === ".docx"
        ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        : ext === ".md" || ext === ".mdx"
          ? "text/markdown"
          : ext === ".txt" || ext === ".log"
            ? "text/plain"
            : null;

  if (mime === null) {
    // Legacy behaviour: treat unknown as utf-8 text (.csv, .json, .html, source files, etc.)
    return buffer.toString("utf-8");
  }

  try {
    return await extractByMime(mime, buffer);
  } catch (err) {
    if (err instanceof DocumentExtractionError) {
      // Preserve pre-Phase-25 behaviour: return "" so the existing
      // /api/knowledge-base/ingest/route.ts surfaces "Could not extract text
      // from file" (HTTP 400) instead of 500. Phase 27 removes this fallback
      // when it rewrites the route to use ingestDocument().
      console.warn("[chunker/shim] extraction failed:", err.message);
      return "";
    }
    throw err;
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
  const sentenceSplit = findSentenceSplit(window, halfStart);
  if (sentenceSplit !== -1) return sentenceSplit;

  // 3. Last whitespace.
  for (let i = len - 1; i >= halfStart; i--) {
    if (isWhitespaceChar(window[i]!)) {
      return i + 1;
    }
  }

  // 4. Hard split at full window length.
  return len;
}

function isWhitespaceChar(ch: string): boolean {
  return ch === " " || ch === "\n" || ch === "\r" || ch === "\t";
}

/** Backwards scan for `.` `!` `?` followed by whitespace (or end); -1 if none in range. */
function findSentenceSplit(window: string, halfStart: number): number {
  const len = window.length;
  for (let i = len - 1; i >= halfStart; i--) {
    const ch = window[i];
    if (ch === "." || ch === "!" || ch === "?") {
      const next = i + 1 < len ? window[i + 1]! : " ";
      if (isWhitespaceChar(next)) {
        return i + 1; // include the punctuation
      }
    }
  }
  return -1;
}
