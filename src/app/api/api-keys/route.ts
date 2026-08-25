/**
 * /api/api-keys — CRUD for user API keys (Phase 21).
 *
 * Auth: getSessionUserId only. API keys CANNOT manage other API keys —
 * this prevents key escalation (T-21-05). Only authenticated browser
 * sessions may create or revoke keys.
 *
 * Threat mitigations:
 * - T-21-01 (timing attack): handled in resolveApiKeyUserId, not here.
 * - T-21-02 (info disclosure): plaintext key returned ONCE in POST response;
 *   GET response never includes hashedKey.
 * - T-21-03 (IDOR on revoke): DELETE is scoped by `userId = getSessionUserId()`.
 * - T-21-04 (brute force): randomBytes(32) → 256-bit entropy, non-brute-forceable.
 * - T-21-05 (key escalation): route uses getSessionUserId only, never resolveApiKeyUserId.
 */

import { NextResponse } from "next/server"
import { createHash, randomBytes } from "node:crypto"
import { z } from "zod"
import { eq, and } from "drizzle-orm"
import { resolveSessionUserId } from "@/lib/api-key-auth"
import { withUserScope } from "@/lib/db/scoped"
import { apiKeys } from "@/lib/db/schema"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

// ---------------------------------------------------------------------------
// GET — list the authenticated user's API keys (never expose hashedKey)
// ---------------------------------------------------------------------------

export async function GET() {
  const auth = await resolveSessionUserId()
  if ('response' in auth) return auth.response
  const { userId } = auth
  const keys = await withUserScope(userId, (tx) =>
    tx
      .select({
        id: apiKeys.id,
        name: apiKeys.name,
        createdAt: apiKeys.createdAt,
        lastUsedAt: apiKeys.lastUsedAt,
      })
      .from(apiKeys)
      .where(eq(apiKeys.userId, userId))
  )
  return NextResponse.json(keys)
}

// ---------------------------------------------------------------------------
// POST — generate a new API key, return plaintext ONCE
// ---------------------------------------------------------------------------

const createSchema = z.object({
  name: z.string().min(1).max(100),
})

export async function POST(request: Request) {
  const auth = await resolveSessionUserId()
  if ('response' in auth) return auth.response
  const { userId } = auth

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 })
  }

  const parsed = createSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation error", issues: parsed.error.issues },
      { status: 400 }
    )
  }

  // Generate the key server-side — plaintext is NEVER stored.
  // 256-bit entropy (randomBytes(32)) → 64-char hex → non-brute-forceable.
  const plaintext = randomBytes(32).toString("hex")
  const hashedKey = createHash("sha256").update(plaintext).digest("hex")

  const [record] = await withUserScope(userId, (tx) =>
    tx
      .insert(apiKeys)
      .values({
        userId,
        name: parsed.data.name,
        hashedKey,
      })
      .returning({
        id: apiKeys.id,
        name: apiKeys.name,
        createdAt: apiKeys.createdAt,
      })
  )

  // Return plaintext key ONCE. The client must surface it to the user immediately;
  // the server has no way to retrieve it again after this response.
  // The `m9_` prefix is a display prefix — resolveApiKeyUserId strips it before hashing.
  return NextResponse.json(
    { ...record, key: `m9_${plaintext}` },
    { status: 201 }
  )
}

// ---------------------------------------------------------------------------
// DELETE — revoke an API key (IDOR-protected via userId scoping)
// ---------------------------------------------------------------------------

const deleteSchema = z.object({
  id: z.string().uuid(),
})

export async function DELETE(request: Request) {
  const auth = await resolveSessionUserId()
  if ('response' in auth) return auth.response
  const { userId } = auth

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 })
  }

  const parsed = deleteSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation error", issues: parsed.error.issues },
      { status: 400 }
    )
  }

  // IDOR protection — DELETE scoped to (id AND userId). A user cannot
  // revoke another user's key even by guessing the UUID.
  const deleted = await withUserScope(userId, (tx) =>
    tx
      .delete(apiKeys)
      .where(and(eq(apiKeys.id, parsed.data.id), eq(apiKeys.userId, userId)))
      .returning({ id: apiKeys.id })
  )

  if (deleted.length === 0) {
    return NextResponse.json({ error: "API key not found" }, { status: 404 })
  }

  return NextResponse.json({ deleted: true })
}
