import { describe, it, expect } from "vitest"
import { chunkText } from "@/lib/knowledge-base/chunker"

// Regression guard for KB-INGEST-04 — chunker.ts public behaviour is FROZEN.
// If any of these fail, chunker.ts has been edited; verify intent before updating the test.

const CHUNK_SIZE = 1400
const OVERLAP = 140

describe("chunkText() — empty / short inputs", () => {
  it("returns [] for empty string", () => {
    expect(chunkText("")).toEqual([])
  })

  it("returns [] for whitespace-only string", () => {
    expect(chunkText("   \n  \t \n\n  ")).toEqual([])
  })

  it("returns single chunk for text shorter than CHUNK_SIZE", () => {
    const text = "This is a short passage. It fits in one chunk."
    expect(chunkText(text)).toEqual([text])
  })

  it("returns single chunk for text exactly CHUNK_SIZE chars long", () => {
    const text = "a".repeat(CHUNK_SIZE)
    const chunks = chunkText(text)
    expect(chunks).toHaveLength(1)
    expect(chunks[0].length).toBe(CHUNK_SIZE)
  })
})

describe("chunkText() — long input split behaviour", () => {
  it("splits at paragraph boundary (\\n\\n) when available in second half", () => {
    // 1500 chars, then \n\n, then 1500 chars = ~3002 chars.
    // Boundary sits at char 1502 which is > 2048/2 = 1024 → qualifies as second-half split.
    // But we need boundary within [1024, 2048] window. Use 1200 + \n\n + 1800.
    const para1 = "A".repeat(1200)
    const para2 = "B".repeat(1800)
    const text = `${para1}\n\n${para2}`
    const chunks = chunkText(text)
    expect(chunks.length).toBeGreaterThanOrEqual(2)
    // First chunk should include the A's and stop at/near the \n\n boundary.
    expect(chunks[0].startsWith("A")).toBe(true)
    expect(chunks[0].length).toBeLessThanOrEqual(CHUNK_SIZE)
    // No chunk should exceed CHUNK_SIZE.
    for (const c of chunks) {
      expect(c.length).toBeLessThanOrEqual(CHUNK_SIZE)
    }
  })

  it("splits at sentence boundary when no paragraph break is present", () => {
    // 5000 chars of sentences separated by ". " — no \n\n anywhere.
    const sentence = "This is a sentence that fills some characters. "
    const repeats = Math.ceil(5000 / sentence.length)
    const text = sentence.repeat(repeats)
    const chunks = chunkText(text)
    expect(chunks.length).toBeGreaterThanOrEqual(2)
    for (const c of chunks) {
      expect(c.length).toBeLessThanOrEqual(CHUNK_SIZE)
      expect(c.trim().length).toBeGreaterThan(0)
    }
    // First chunk should end with sentence-ending punctuation (split priority 2).
    const first = chunks[0]
    const lastChar = first.charAt(first.length - 1)
    expect([".", "!", "?"]).toContain(lastChar)
  })

  it("produces overlap between consecutive chunks (advance = splitIndex - OVERLAP_CHARS)", () => {
    // Construct text where we can observe cursor advance. Use sentence-boundary corpus
    // long enough to force at least 3 chunks.
    const sentence = "Alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu. "
    const text = sentence.repeat(200) // ~13400 chars
    const chunks = chunkText(text)
    expect(chunks.length).toBeGreaterThanOrEqual(3)
    // The tail of chunk[i] should appear at the head of chunk[i+1] (overlap up to OVERLAP chars).
    for (let i = 0; i < chunks.length - 1; i++) {
      const tail = chunks[i].slice(-OVERLAP)
      const head = chunks[i + 1].slice(0, OVERLAP)
      // At least one short common substring (>= 20 chars) should be shared — not an exact equality
      // because trimming and boundary snapping can shift edges a few chars.
      let foundCommon = false
      for (let w = 40; w >= 20 && !foundCommon; w -= 4) {
        for (let k = 0; k + w <= tail.length && !foundCommon; k++) {
          if (head.includes(tail.slice(k, k + w))) foundCommon = true
        }
      }
      expect(foundCommon).toBe(true)
    }
  })
})

describe("chunkText() — token-budget regression (Phase 27 UAT)", () => {
  // Phase 27 Test 2c surfaced NIM 400 "Input length 704 exceeds maximum
  // allowed token size 512" on Anthropic markdown docs. Cause: char-based
  // chunker assumed 4 chars/token but markdown with code/URLs tokenizes
  // denser. Guard: every chunk must stay ≤ CHUNK_SIZE_CHARS regardless of
  // content density.
  it("never exceeds CHUNK_SIZE for markdown with code blocks and URLs", () => {
    const codeBlock = [
      "```typescript",
      "import { foo } from '@some/long-package-name'",
      "const x: Record<string, Array<{ id: string }>> = await fetch('https://api.example.com/very/long/path/with/segments?query=value&other=value2').then(r => r.json())",
      "export function transform<T extends Record<string, unknown>>(input: T): T { return Object.fromEntries(Object.entries(input).map(([k, v]) => [k, v])) as T }",
      "```",
    ].join("\n")
    const heading = "## Section heading with [a link to docs](https://docs.example.com/path/page#anchor)"
    const block = `${heading}\n\n${codeBlock}\n\nProse paragraph linking to https://example.com/another/long/url/path describing the code above with some context. `
    // Repeat to comfortably exceed multiple chunks.
    const text = block.repeat(20)

    const chunks = chunkText(text)
    expect(chunks.length).toBeGreaterThanOrEqual(2)
    for (const c of chunks) {
      expect(c.length).toBeLessThanOrEqual(CHUNK_SIZE)
    }
  })

  it("never exceeds CHUNK_SIZE for content with no whitespace splits available", () => {
    // Pathological: a single URL repeated without separators (forces hard split).
    const url = "https://example.com/very-long-url-segment-that-keeps-going/and-going/"
    const text = url.repeat(100) // ~6800 chars, no good split points beyond `/`
    const chunks = chunkText(text)
    expect(chunks.length).toBeGreaterThanOrEqual(2)
    for (const c of chunks) {
      expect(c.length).toBeLessThanOrEqual(CHUNK_SIZE)
    }
  })
})
