/**
 * /api/knowledge-bases/[id] — GET (KB-API-03), PATCH (KB-API-04), DELETE (KB-API-05)
 *
 * IDOR: every operation guards by knowledgeBases.userId = $userId. 404 (not 403) on mismatch
 * per CONTEXT D-08. DELETE requires ?confirm=true literal per D-17.
 */
export const runtime = "nodejs"
export const dynamic = "force-dynamic"

import { and, desc, eq } from "drizzle-orm"
import { NextResponse } from "next/server"
import { resolveAuthenticatedUserId } from "@/lib/api-key-auth"
import { withUserScope } from "@/lib/db/scoped"
import { knowledgeBases, kbDocuments } from "@/lib/db/schema"
import { isKnowledgeBaseEnabled } from "@/lib/feature-flags"

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!isKnowledgeBaseEnabled()) {
    return new Response(null, { status: 404 })
  }
  const auth = await resolveAuthenticatedUserId(request)
  if ("response" in auth) return auth.response
  const { userId } = auth
  const { id } = await params

  try {
    const result = await withUserScope(userId, async (tx) => {
      const kb = await tx.query.knowledgeBases.findFirst({
        where: and(eq(knowledgeBases.id, id), eq(knowledgeBases.userId, userId)),
      })
      if (!kb) return null

      const documents = await tx
        .select()
        .from(kbDocuments)
        .where(eq(kbDocuments.kbId, id))
        .orderBy(desc(kbDocuments.createdAt))

      return { ...kb, documents }
    })
    if (!result) return NextResponse.json({ error: "Not found" }, { status: 404 })

    return NextResponse.json({ knowledgeBase: result })
  } catch (err) {
    console.error("[api/knowledge-bases/[id]] GET error:", err)
    return NextResponse.json({ error: "Failed to fetch knowledge base" }, { status: 500 })
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!isKnowledgeBaseEnabled()) {
    return new Response(null, { status: 404 })
  }
  const auth = await resolveAuthenticatedUserId(request)
  if ("response" in auth) return auth.response
  const { userId } = auth
  const { id } = await params

  let body: { name?: unknown; description?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 })
  }

  const updates: { name?: string; description?: string; updatedAt?: Date } = {}
  if (typeof body.name === "string") {
    const trimmed = body.name.trim()
    if (trimmed.length < 1 || trimmed.length > 100) {
      return NextResponse.json({ error: "name must be 1-100 chars" }, { status: 400 })
    }
    updates.name = trimmed
  }
  if (typeof body.description === "string") updates.description = body.description
  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "No fields to update" }, { status: 400 })
  }
  updates.updatedAt = new Date()

  try {
    const [updated] = await withUserScope(userId, (tx) =>
      tx
        .update(knowledgeBases)
        .set(updates)
        .where(and(eq(knowledgeBases.id, id), eq(knowledgeBases.userId, userId)))
        .returning()
    )
    if (!updated) return NextResponse.json({ error: "Not found" }, { status: 404 })
    return NextResponse.json({ knowledgeBase: updated })
  } catch (err) {
    console.error("[api/knowledge-bases/[id]] PATCH error:", err)
    return NextResponse.json({ error: "Failed to update knowledge base" }, { status: 500 })
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!isKnowledgeBaseEnabled()) {
    return new Response(null, { status: 404 })
  }
  const auth = await resolveAuthenticatedUserId(request)
  if ("response" in auth) return auth.response
  const { userId } = auth
  const { id } = await params

  const url = new URL(request.url)
  if (url.searchParams.get("confirm") !== "true") {
    return NextResponse.json(
      { error: "Pass ?confirm=true to confirm cascade delete" },
      { status: 400 },
    )
  }

  try {
    const deleted = await withUserScope(userId, (tx) =>
      tx
        .delete(knowledgeBases)
        .where(and(eq(knowledgeBases.id, id), eq(knowledgeBases.userId, userId)))
        .returning({ id: knowledgeBases.id })
    )
    if (deleted.length === 0) {
      return NextResponse.json({ error: "Not found" }, { status: 404 })
    }
    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error("[api/knowledge-bases/[id]] DELETE error:", err)
    return NextResponse.json({ error: "Failed to delete knowledge base" }, { status: 500 })
  }
}
