/**
 * Webhook trigger utilities — HMAC-SHA256 signature verification and secret generation.
 *
 * The contract for external webhook callers (preferred, replay-protected):
 *   - Include `x-modular9-timestamp`: unix seconds at send time
 *   - Include `x-modular9-signature`: HMAC-SHA256(`${timestamp}.${requestBody}`, webhookSecret).hexdigest()
 *   - Requests older than the skew window are rejected, so a captured pair
 *     cannot be replayed indefinitely.
 *
 * Legacy contract (no timestamp header): HMAC-SHA256(requestBody, secret).
 * Still accepted for existing integrations; carries no replay protection and
 * is deprecated. New senders must use the timestamped scheme.
 *
 * Uses timingSafeEqual to prevent timing attacks when comparing signatures.
 *
 * SERVER-SIDE ONLY — never import from client components.
 */

import { createHmac, timingSafeEqual, randomBytes } from "node:crypto"

// ---------------------------------------------------------------------------
// Secret + URL generation
// ---------------------------------------------------------------------------

/**
 * Generate a cryptographically secure webhook secret.
 * Returns a 64-character hex string (32 bytes of randomness).
 */
export function generateWebhookSecret(): string {
  return randomBytes(32).toString("hex")
}

/**
 * Compute the public webhook URL for a given webhook trigger ID.
 * Uses NEXTAUTH_URL (prod) or NEXT_PUBLIC_APP_URL (staging) or defaults to localhost.
 */
export function generateWebhookUrl(webhookId: string): string {
  const baseUrl =
    process.env.NEXTAUTH_URL ??
    process.env.NEXT_PUBLIC_APP_URL ??
    "http://localhost:3000"
  return `${baseUrl}/api/triggers/webhook/${webhookId}`
}

// ---------------------------------------------------------------------------
// Signature verification
// ---------------------------------------------------------------------------

/**
 * Verify an HMAC-SHA256 signature against the request body and webhook secret.
 *
 * Uses timingSafeEqual (constant-time comparison) to prevent timing attacks.
 * Returns false if signature is missing, malformed, or doesn't match.
 *
 * @param body - Raw request body string (read before JSON.parse to preserve bytes)
 * @param signature - Value from `x-modular9-signature` header
 * @param secret - Stored webhookSecret from trigger config
 */
export function verifyHmacSignature(
  body: string,
  signature: string,
  secret: string
): boolean {
  if (!signature) return false

  const expected = createHmac("sha256", secret).update(body).digest("hex")
  const sigBuffer = Buffer.from(signature)
  const expBuffer = Buffer.from(expected)

  // timingSafeEqual requires equal-length buffers — mismatched lengths = invalid
  if (sigBuffer.length !== expBuffer.length) return false

  return timingSafeEqual(sigBuffer, expBuffer)
}

/** Max allowed clock skew for the timestamped scheme, in seconds. */
export const WEBHOOK_TIMESTAMP_SKEW_SECONDS = 300

/**
 * End of life for legacy body-only webhook signatures: 2026-11-01T00:00:00Z.
 *
 * Body-only signatures replay forever, which is why the timestamped scheme
 * (x-modular9-timestamp, shipped 613cc99 on 2026-07-23) exists. Senders got a
 * deprecation warning from that date; from the cutoff a legacy signature is
 * rejected with 403 like any other bad signature.
 *
 * Escape hatch for a sender that cannot migrate in time:
 * ALLOW_LEGACY_WEBHOOK_SIGNATURES=true, which re-enables acceptance and logs on
 * every use. It is a stopgap, not a supported configuration.
 */
export const LEGACY_SIGNATURE_CUTOFF_ISO = "2026-11-01T00:00:00Z"
export const LEGACY_SIGNATURE_CUTOFF_SECONDS = Math.floor(
  Date.parse(LEGACY_SIGNATURE_CUTOFF_ISO) / 1000
)

function legacySignaturesAllowed(nowSeconds: number): boolean {
  if (process.env.ALLOW_LEGACY_WEBHOOK_SIGNATURES === "true") return true
  return nowSeconds < LEGACY_SIGNATURE_CUTOFF_SECONDS
}

export type WebhookVerification =
  | { ok: true; legacy: boolean }
  | {
      ok: false
      reason:
        | "missing-signature"
        | "bad-timestamp"
        | "stale-timestamp"
        | "bad-signature"
        | "legacy-retired"
    }

/**
 * Verify a webhook request under either scheme.
 *
 * With `timestamp` (from x-modular9-timestamp): signature must cover
 * `${timestamp}.${body}` and the timestamp must be within the skew window.
 * A replayed capture fails once the window passes, and the timestamp cannot
 * be swapped without breaking the signature.
 *
 * Without `timestamp`: falls back to the legacy body-only signature until
 * LEGACY_SIGNATURE_CUTOFF_ISO, after which it is rejected as "legacy-retired".
 * Callers should log a deprecation warning while `legacy` is still true.
 */
export function verifyWebhookRequest(
  body: string,
  signature: string,
  timestamp: string | null,
  secret: string,
  nowSeconds: number = Math.floor(Date.now() / 1000)
): WebhookVerification {
  if (!signature) return { ok: false, reason: "missing-signature" }

  if (timestamp !== null && timestamp !== "") {
    if (!/^\d{1,12}$/.test(timestamp)) return { ok: false, reason: "bad-timestamp" }
    const ts = parseInt(timestamp, 10)
    if (Math.abs(nowSeconds - ts) > WEBHOOK_TIMESTAMP_SKEW_SECONDS) {
      return { ok: false, reason: "stale-timestamp" }
    }
    return verifyHmacSignature(`${timestamp}.${body}`, signature, secret)
      ? { ok: true, legacy: false }
      : { ok: false, reason: "bad-signature" }
  }

  if (!legacySignaturesAllowed(nowSeconds)) {
    return { ok: false, reason: "legacy-retired" }
  }

  return verifyHmacSignature(body, signature, secret)
    ? { ok: true, legacy: true }
    : { ok: false, reason: "bad-signature" }
}
