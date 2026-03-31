/**
 * Webhook trigger utilities — HMAC-SHA256 signature verification and secret generation.
 *
 * The contract for external webhook callers:
 *   - Include the HMAC-SHA256 signature in the `x-modular9-signature` request header
 *   - Signature is computed as: HMAC-SHA256(requestBody, webhookSecret).hexdigest()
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
