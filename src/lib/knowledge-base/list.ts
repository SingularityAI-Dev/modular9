/**
 * Server-side helper: list a user's knowledge bases with document + chunk counts.
 *
 * Used by /settings/knowledge-bases RSC per Phase 28 D-21 (RSC + direct DB read).
 * Mirrors the userId-scoping enforced by /api/knowledge-bases GET (Phase 27 D-08).
 * SERVER ONLY — never import from client components.
 */
import "server-only"
import { eq, desc } from "drizzle-orm"
import { withUserScope } from "@/lib/db/scoped"
import { knowledgeBases } from "@/lib/db/schema"

export interface KnowledgeBaseListRow {
  id: string
  name: string
  description: string | null
  documentCount: number
  chunkCount: number
  updatedAt: Date
  createdAt: Date
}

export async function listKnowledgeBasesForUser(userId: string): Promise<KnowledgeBaseListRow[]> {
  const rows = await withUserScope(userId, (tx) =>
    tx
      .select({
        id: knowledgeBases.id,
        name: knowledgeBases.name,
        description: knowledgeBases.description,
        documentCount: knowledgeBases.documentCount,
        chunkCount: knowledgeBases.chunkCount,
        updatedAt: knowledgeBases.updatedAt,
        createdAt: knowledgeBases.createdAt,
      })
      .from(knowledgeBases)
      .where(eq(knowledgeBases.userId, userId))
      .orderBy(desc(knowledgeBases.updatedAt))
  )
  return rows as KnowledgeBaseListRow[]
}
