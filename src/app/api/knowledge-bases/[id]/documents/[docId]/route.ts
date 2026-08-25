/**
 * DELETE /api/knowledge-bases/[id]/documents/[docId] (KB-API-08)
 *
 * Cascade triggers via the FK from migration 0010 on knowledge_chunks.document_id.
 * No ?confirm gate per CONTEXT D-18 (less destructive than KB-level delete).
 */
export const runtime = "nodejs"
export const dynamic = "force-dynamic"

import { and, eq } from "drizzle-orm"
import { NextResponse } from "next/server"
import { resolveAuthenticatedUserId } from "@/lib/api-key-auth"
import { withUserScope } from "@/lib/db/scoped"
import { kbDocuments } from "@/lib/db/schema"
import { isKnowledgeBaseEnabled } from "@/lib/feature-flags"

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string; docId: string }> },
) {
  if (!isKnowledgeBaseEnabled()) {
    return new Response(null, { status: 404 })
  }
  const auth = await resolveAuthenticatedUserId(request)
  if ("response" in auth) return auth.response
  const { userId } = auth
  const { id, docId } = await params

  try {
    const deleted = await withUserScope(userId, (tx) =>
      tx
        .delete(kbDocuments)
        .where(
          and(
            eq(kbDocuments.id, docId),
            eq(kbDocuments.kbId, id),
            eq(kbDocuments.userId, userId),
          ),
        )
        .returning({ id: kbDocuments.id })
    )
    if (deleted.length === 0) {
      return NextResponse.json({ error: "Not found" }, { status: 404 })
    }
    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error("[api/knowledge-bases/[id]/documents/[docId]] DELETE error:", err)
    return NextResponse.json({ error: "Failed to delete document" }, { status: 500 })
  }
}
