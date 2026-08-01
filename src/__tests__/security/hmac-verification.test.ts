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
import {
  verifyHmacSignature,
  verifyWebhookRequest,
  WEBHOOK_TIMESTAMP_SKEW_SECONDS,
  LEGACY_SIGNATURE_CUTOFF_SECONDS,
} from "@/lib/triggers/webhook"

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

describe("verifyWebhookRequest — timestamped scheme (replay protection)", () => {
  const secret = "test-secret"
  const body = '{"event":"deploy"}'
  const now = 1_784_000_000

  function signedAt(ts: number): string {
    return computeHmac(`${ts}.${body}`, secret)
  }

  it("accepts a valid timestamped signature within the skew window", () => {
    const result = verifyWebhookRequest(body, signedAt(now), String(now), secret, now)
    expect(result).toEqual({ ok: true, legacy: false })
  })

  it("rejects a timestamp outside the skew window (replay of a captured pair)", () => {
    const old = now - WEBHOOK_TIMESTAMP_SKEW_SECONDS - 1
    const result = verifyWebhookRequest(body, signedAt(old), String(old), secret, now)
    expect(result).toEqual({ ok: false, reason: "stale-timestamp" })
  })

  it("rejects a fresh timestamp swapped onto an old signature (timestamp is signed)", () => {
    const old = now - 10_000
    const result = verifyWebhookRequest(body, signedAt(old), String(now), secret, now)
    expect(result).toEqual({ ok: false, reason: "bad-signature" })
  })

  it("rejects a non-numeric timestamp header", () => {
    const result = verifyWebhookRequest(body, signedAt(now), "not-a-number", secret, now)
    expect(result).toEqual({ ok: false, reason: "bad-timestamp" })
  })

  it("still accepts a legacy body-only signature and flags it as legacy", () => {
    const result = verifyWebhookRequest(body, computeHmac(body, secret), null, secret, now)
    expect(result).toEqual({ ok: true, legacy: true })
  })

  it("rejects a legacy signature with a tampered body", () => {
    const result = verifyWebhookRequest(
      '{"event":"tampered"}',
      computeHmac(body, secret),
      null,
      secret,
      now
    )
    expect(result).toEqual({ ok: false, reason: "bad-signature" })
  })
})

// ---------------------------------------------------------------------------
// Legacy signature retirement (cutoff 2026-11-01T00:00:00Z)
// ---------------------------------------------------------------------------

describe("legacy body-only signature retirement", () => {
  const secret = "webhook-secret-key"
  const body = '{"event":"deploy"}'
  const beforeCutoff = LEGACY_SIGNATURE_CUTOFF_SECONDS - 1
  const afterCutoff = LEGACY_SIGNATURE_CUTOFF_SECONDS + 1

  afterEach(() => {
    delete process.env.ALLOW_LEGACY_WEBHOOK_SIGNATURES
  })

  it("accepts a legacy signature one second before the cutoff", () => {
    const result = verifyWebhookRequest(
      body,
      computeHmac(body, secret),
      null,
      secret,
      beforeCutoff
    )
    expect(result).toEqual({ ok: true, legacy: true })
  })

  it("rejects a legacy signature after the cutoff", () => {
    const result = verifyWebhookRequest(
      body,
      computeHmac(body, secret),
      null,
      secret,
      afterCutoff
    )
    expect(result).toEqual({ ok: false, reason: "legacy-retired" })
  })

  it("rejects on retirement before checking the signature, so a valid legacy HMAC is not a bypass", () => {
    const wrongSecret = verifyWebhookRequest(
      body,
      computeHmac(body, "some-other-secret"),
      null,
      secret,
      afterCutoff
    )
    expect(wrongSecret).toEqual({ ok: false, reason: "legacy-retired" })
  })

  it("re-accepts legacy signatures after the cutoff when the escape hatch is set", () => {
    process.env.ALLOW_LEGACY_WEBHOOK_SIGNATURES = "true"
    const result = verifyWebhookRequest(
      body,
      computeHmac(body, secret),
      null,
      secret,
      afterCutoff
    )
    expect(result).toEqual({ ok: true, legacy: true })
  })

  it("leaves the timestamped scheme working after the cutoff", () => {
    const ts = afterCutoff
    const result = verifyWebhookRequest(
      body,
      computeHmac(`${ts}.${body}`, secret),
      String(ts),
      secret,
      ts
    )
    expect(result).toEqual({ ok: true, legacy: false })
  })
})
