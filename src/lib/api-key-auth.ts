/**
 * API Key Authentication — Bearer token validation for headless API access (Phase 21).
 *
 * Used by /api/* route handlers that support dual auth (Bearer token OR NextAuth session).
 * Middleware (src/middleware.ts) excludes /api from its matcher, so Bearer validation
 * must happen inside individual route handlers, not in middleware.
 *
 * Threat mitigations:
 * - M9-AUTH (T-21-01): Uses crypto.timingSafeEqual for hash comparison (defense-in-depth).
 * - M9-AUTH (T-21-04): Keys are 256-bit (randomBytes(32)) — non-brute-forceable.
 */

import { createHash, timingSafeEqual } from "node:crypto"
import { NextResponse } from "next/server"
import { eq } from "drizzle-orm"
import { db } from "@/lib/db"
import { apiKeys } from "@/lib/db/schema"
import {
  getSessionUserId,
  UnauthenticatedError,
  assertNonSentinelUserId,
} from "@/lib/auth"

/**
 * Resolve userId from a Bearer API key in the Authorization header.
 *
 * @param request - Incoming Request (route handler signature)
 * @returns the owning userId if the key is valid, otherwise null
 *
 * Behavior:
 * - Returns null when no Authorization header or non-Bearer scheme.
 * - Strips optional `m9_` display prefix before hashing.
 * - SHA-256 hashes the raw key and looks up apiKeys by hashed_key index.
 * - Uses timingSafeEqual as defense-in-depth even though the DB already matched by value.
 * - Fire-and-forget updates lastUsedAt for observability (never awaited).
 */
export async function resolveApiKeyUserId(request: Request): Promise<string | null> {
  const authHeader = request.headers.get("Authorization")
  if (!authHeader?.startsWith("Bearer ")) return null

  const rawKey = authHeader.slice(7)
  if (!rawKey) return null

  // Strip optional m9_ prefix (keys are returned to users prefixed for identification)
  const keyValue = rawKey.startsWith("m9_") ? rawKey.slice(3) : rawKey
  if (!keyValue) return null

  const incomingHash = createHash("sha256").update(keyValue).digest("hex")

  // Look up by hash — index on hashed_key makes this a single-row indexed scan
  const record = await db.query.apiKeys.findFirst({
    where: eq(apiKeys.hashedKey, incomingHash),
  })

  if (!record) return null

  // Timing-safe comparison as defense-in-depth (DB already matched by value).
  // timingSafeEqual throws if buffers differ in length — hex strings from sha256
  // are always 64 chars, but we defensively guard anyway.
  const storedBuf = Buffer.from(record.hashedKey, "hex")
  const incomingBuf = Buffer.from(incomingHash, "hex")
  if (
    storedBuf.length !== incomingBuf.length ||
    !timingSafeEqual(storedBuf, incomingBuf)
  ) {
    return null
  }

  // Update lastUsedAt async — fire and forget, do not block auth on this write.
  void db
    .update(apiKeys)
    .set({ lastUsedAt: new Date() })
    .where(eq(apiKeys.id, record.id))

  return record.userId
}

/**
 * Resolve userId from Bearer API key OR session cookie, returning HTTP 401 on failure.
 *
 * Encapsulates the dual-auth pattern (resolveApiKeyUserId ?? getSessionUserId) with
 * proper UnauthenticatedError handling AND assertNonSentinelUserId defense-in-depth.
 * Callers get either a valid userId string or a ready-to-return 401 NextResponse.
 *
 * Use this for ALL routes that accept both Bearer and session auth.
 * Do NOT use for /api/plugins (optional auth) or /api/api-keys (session-only by policy).
 *
 * @returns { userId: string } on success, { response: NextResponse } on auth failure
 */
export async function resolveAuthenticatedUserId(
  request: Request
): Promise<{ userId: string } | { response: NextResponse }> {
  let userId: string
  try {
    userId =
      (await resolveApiKeyUserId(request)) ?? (await getSessionUserId())
  } catch (err) {
    if (err instanceof UnauthenticatedError) {
      return { response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) }
    }
    throw err
  }
  // Defense-in-depth: reject sentinel userId in production (OPS-03 / D-10)
  try {
    assertNonSentinelUserId(userId)
  } catch (err) {
    if (err instanceof UnauthenticatedError) {
      return { response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) }
    }
    throw err
  }
  return { userId }
}

/**
 * Resolve userId from session cookie ONLY, returning HTTP 401 on failure.
 *
 * For routes that MUST NOT accept Bearer tokens (e.g., /api/api-keys where
 * key escalation prevention requires session-only access per T-21-05).
 *
 * @returns { userId: string } on success, { response: NextResponse } on auth failure
 */
export async function resolveSessionUserId(): Promise<
  { userId: string } | { response: NextResponse }
> {
  let userId: string
  try {
    userId = await getSessionUserId()
  } catch (err) {
    if (err instanceof UnauthenticatedError) {
      return { response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) }
    }
    throw err
  }
  try {
    assertNonSentinelUserId(userId)
  } catch (err) {
    if (err instanceof UnauthenticatedError) {
      return { response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) }
    }
    throw err
  }
  return { userId }
}
