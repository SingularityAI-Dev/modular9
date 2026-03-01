/**
 * SC-04: HMAC-SHA256 signature verification tests
 *
 * Verifies that verifyHmacSignature() correctly:
 * 1. Accepts valid signatures
 * 2. Rejects missing signatures (empty string)
 * 3. Rejects tampered body (signature mismatch)
 * 4. Rejects wrong secret (signature mismatch)
 * 5. Rejects truncated signatures (length mismatch before timingSafeEqual)
 *
 * Uses node:crypto to produce known-good HMAC values for comparison.
 */

import { createHmac } from "node:crypto"
import { verifyHmacSignature } from "@/lib/triggers/webhook"

// ---------------------------------------------------------------------------
// Helper: produce a valid HMAC-SHA256 signature
// ---------------------------------------------------------------------------

function computeHmac(body: string, secret: string): string {
  return createHmac("sha256", secret).update(body).digest("hex")
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("SC-04: HMAC signature verification", () => {
  const secret = "test-webhook-secret-abc123"
  const body = '{"event":"test","data":{"id":42}}'

  it("returns true for a valid signature (correct secret + body)", () => {
    const signature = computeHmac(body, secret)
    expect(verifyHmacSignature(body, signature, secret)).toBe(true)
  })

  it("returns false for an empty signature (missing header)", () => {
    expect(verifyHmacSignature(body, "", secret)).toBe(false)
  })

  it("returns false when the body is tampered (original signature, modified body)", () => {
    const signature = computeHmac("original body", secret)
    const tamperedBody = "tampered body — different content"
    expect(verifyHmacSignature(tamperedBody, signature, secret)).toBe(false)
  })

  it("returns false when the wrong secret is used (signature from secret A, verified with secret B)", () => {
    const secretA = "correct-secret"
    const secretB = "wrong-secret"
    const signature = computeHmac(body, secretA)
    expect(verifyHmacSignature(body, signature, secretB)).toBe(false)
  })

  it("returns false for a truncated signature (tests timingSafeEqual length check)", () => {
    const validSignature = computeHmac(body, secret)
    // Truncate to half length — length mismatch must be caught before timingSafeEqual
    const truncated = validSignature.slice(0, validSignature.length / 2)
    expect(verifyHmacSignature(body, truncated, secret)).toBe(false)
  })

  it("returns false for a signature with one character modified (tampered hex)", () => {
    const validSignature = computeHmac(body, secret)
    // Flip the first hex character (0-9a-f) to detect single-char tampering
    const firstChar = validSignature[0]
    const flippedChar = firstChar === "a" ? "b" : "a"
    const tampered = flippedChar + validSignature.slice(1)
    expect(verifyHmacSignature(body, tampered, secret)).toBe(false)
  })

  it("returns false for an all-zeros signature of correct length (not a valid HMAC)", () => {
    // Correct length but all zeros — should fail HMAC comparison
    const validSignature = computeHmac(body, secret)
    const zeroSignature = "0".repeat(validSignature.length)
    expect(verifyHmacSignature(body, zeroSignature, secret)).toBe(false)
  })
})
