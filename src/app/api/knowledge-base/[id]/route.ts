/**
 * Knowledge Base single-resource API
 *
 * DELETE /api/knowledge-base/[id]   — Delete a knowledge base (cascades chunks)
 * GET    /api/knowledge-base/[id]   — Get a single knowledge base with chunk count
 */

import { NextResponse } from "next/server"
import { eq, and } from "drizzle-orm"
import { db } from "@/lib/db"
import { knowledgeBases } from "@/lib/db/schema"
import { resolveSessionUserId } from "@/lib/api-key-auth"

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await resolveSessionUserId()
  if ('response' in auth) return auth.response
  const { userId } = auth
  try {
    const { id } = await params

    const kb = await db.query.knowledgeBases.findFirst({
      where: and(
        eq(knowledgeBases.id, id),
        eq(knowledgeBases.userId, userId),
      ),
    })

    if (!kb) {
      return NextResponse.json({ error: "Not found" }, { status: 404 })
    }

    return NextResponse.json({ knowledgeBase: kb })
  } catch (err: any) {
    console.error("[api/knowledge-base/[id]] GET error:", err)
    return NextResponse.json(
      { error: err?.message ?? "Failed to get knowledge base" },
      { status: 500 },
    )
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const authDel = await resolveSessionUserId()
  if ('response' in authDel) return authDel.response
  try {
    const { id } = await params

    const deleted = await db
      .delete(knowledgeBases)
      .where(
        and(
          eq(knowledgeBases.id, id),
          eq(knowledgeBases.userId, authDel.userId),
        ),
      )
      .returning()

    if (deleted.length === 0) {
      return NextResponse.json({ error: "Not found" }, { status: 404 })
    }

    return NextResponse.json({ ok: true })
  } catch (err: any) {
    console.error("[api/knowledge-base/[id]] DELETE error:", err)
    return NextResponse.json(
      { error: err?.message ?? "Failed to delete knowledge base" },
      { status: 500 },
    )
  }
}
