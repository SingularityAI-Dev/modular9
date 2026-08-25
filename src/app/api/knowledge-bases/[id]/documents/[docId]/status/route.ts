/**
 * GET /api/knowledge-bases/[id]/documents/[docId]/status (KB-API-10)
 *
 * Per CONTEXT D-23 — returns {documentId, status, chunkCount, errorMessage, indexedAt, createdAt}.
 */
export const runtime = "nodejs"
export const dynamic = "force-dynamic"

import { and, eq } from "drizzle-orm"
import { NextResponse } from "next/server"
import { resolveAuthenticatedUserId } from "@/lib/api-key-auth"
import { withUserScope } from "@/lib/db/scoped"
import { kbDocuments } from "@/lib/db/schema"
import { isKnowledgeBaseEnabled } from "@/lib/feature-flags"

export async function GET(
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
    const doc = await withUserScope(userId, (tx) =>
      tx.query.kbDocuments.findFirst({
        where: and(
          eq(kbDocuments.id, docId),
          eq(kbDocuments.kbId, id),
          eq(kbDocuments.userId, userId),
        ),
      })
    )
    if (!doc) return NextResponse.json({ error: "Not found" }, { status: 404 })

    return NextResponse.json({
      documentId: doc.id,
      status: doc.status,
      chunkCount: doc.chunkCount,
      errorMessage: doc.errorMessage,
      indexedAt: doc.indexedAt,
      createdAt: doc.createdAt,
    })
  } catch (err) {
    console.error("[api/knowledge-bases/[id]/documents/[docId]/status] GET error:", err)
    return NextResponse.json({ error: "Failed to fetch status" }, { status: 500 })
  }
}
