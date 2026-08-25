/**
 * Server-side helper: fetch chunks for a document, IDOR-checked by userId.
 * Returns empty array if the document is not found or not owned.
 * SERVER ONLY.
 */
import "server-only"
import { and, eq, asc, count as countFn } from "drizzle-orm"
import { withUserScope } from "@/lib/db/scoped"
import { kbDocuments, knowledgeChunks } from "@/lib/db/schema"

export interface ChunkRow {
  id: string
  text: string
  sourceRef: string
  position: number
  total: number
}

/**
 * getChunksForDocument — Returns up to `limit` chunks for a document.
 * Performs IDOR check by joining through kbDocuments.userId = userId.
 * `position` is 1-based (chunkIndex + 1 for display as "Chunk 1 of N").
 * `total` is the COUNT of all chunks for this document (for "Showing first N of M").
 */
export async function getChunksForDocument(
  userId: string,
  kbId: string,
  docId: string,
  limit = 200,
): Promise<ChunkRow[]> {
  return withUserScope(userId, async (tx) => {
    // IDOR: confirm the document belongs to the requesting user
    const docRow = await tx.query.kbDocuments.findFirst({
      where: and(
        eq(kbDocuments.id, docId),
        eq(kbDocuments.kbId, kbId),
        eq(kbDocuments.userId, userId),
      ),
    })
    if (!docRow) return []

    // Get total chunk count for this document
    const totalResult = await tx
      .select({ total: countFn() })
      .from(knowledgeChunks)
      .where(eq(knowledgeChunks.documentId, docId))

    const total = totalResult[0]?.total ?? 0

    if (total === 0) return []

    // Fetch up to `limit` chunks ordered by chunkIndex (metadata.chunkIndex)
    const rows = await tx
      .select({
        id: knowledgeChunks.id,
        content: knowledgeChunks.content,
        metadata: knowledgeChunks.metadata,
        documentId: knowledgeChunks.documentId,
      })
      .from(knowledgeChunks)
      .where(eq(knowledgeChunks.documentId, docId))
      .orderBy(asc(knowledgeChunks.createdAt))
      .limit(Math.min(limit, 200))

    return rows.map((row, idx) => ({
      id: row.id,
      text: row.content,
      sourceRef: docRow.sourceRef,
      position: idx + 1,
      total,
    }))
  })
}
