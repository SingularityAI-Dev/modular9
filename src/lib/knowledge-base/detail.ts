/**
 * Server-side helper: fetch a single KB with documents, IDOR-checked by userId.
 * Returns null if KB is not found OR not owned (no 403 vs 404 distinction —
 * matches Phase 27 D-08 IDOR pattern).
 * SERVER ONLY.
 */
import "server-only"
import { and, eq, desc } from "drizzle-orm"
import { withUserScope } from "@/lib/db/scoped"
import { knowledgeBases, kbDocuments } from "@/lib/db/schema"

export interface KbDocumentRow {
  id: string
  sourceRef: string
  sourceType: string
  status: "queued" | "processing" | "indexed" | "failed"
  chunkCount: number | null
  errorMessage: string | null
  createdAt: Date
  indexedAt: Date | null
}

export interface KbDetail {
  id: string
  name: string
  description: string | null
  documentCount: number
  chunkCount: number
  createdAt: Date
  updatedAt: Date
  documents: KbDocumentRow[]
}

export async function getKnowledgeBaseDetail(
  userId: string,
  kbId: string,
): Promise<KbDetail | null> {
  const result = await withUserScope(userId, async (tx) => {
    const kbRow = await tx
      .select()
      .from(knowledgeBases)
      .where(and(eq(knowledgeBases.id, kbId), eq(knowledgeBases.userId, userId)))
      .limit(1)

    if (kbRow.length === 0) return null

    const kb = kbRow[0]
    const docs = await tx
      .select({
        id: kbDocuments.id,
        sourceRef: kbDocuments.sourceRef,
        sourceType: kbDocuments.sourceType,
        status: kbDocuments.status,
        chunkCount: kbDocuments.chunkCount,
        errorMessage: kbDocuments.errorMessage,
        createdAt: kbDocuments.createdAt,
        indexedAt: kbDocuments.indexedAt,
      })
      .from(kbDocuments)
      .where(eq(kbDocuments.kbId, kbId))
      .orderBy(desc(kbDocuments.createdAt))

    return { kb, docs }
  })

  if (!result) return null
  const { kb, docs } = result

  return {
    id: kb.id,
    name: kb.name,
    description: kb.description ?? null,
    documentCount: kb.documentCount,
    chunkCount: kb.chunkCount,
    createdAt: kb.createdAt,
    updatedAt: kb.updatedAt,
    documents: docs as KbDocumentRow[],
  }
}
