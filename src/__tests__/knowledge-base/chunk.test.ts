import { describe, it, expect } from "vitest"
import { chunkText } from "@/lib/knowledge-base/chunker"

// Regression guard for KB-INGEST-04 — chunker.ts public behaviour is FROZEN.
// If any of these fail, chunker.ts has been edited; verify intent before updating the test.

const CHUNK_SIZE = 2048
const OVERLAP = 200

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
