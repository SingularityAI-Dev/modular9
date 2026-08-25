/**
 * KB document ingestion — single transactional entry point.
 *
 * Pipeline:
 *   1. extractByMime(mimeType, buffer) → string                (outside tx)
 *   2. chunkText(text) → string[]                               (outside tx)
 *   3. embed(chunks, userId) → number[][]  (1024-dim, throws)   (outside tx — NIM call)
 *   4. db.transaction:
 *        a) verify kbId belongs to userId (IDOR guard, T-25-03)
 *        b) insert N knowledge_chunks rows
 *        c) increment knowledge_bases.chunkCount, documentCount, lastIngestedAt
 *
 * If any step throws, the tx auto-rolls back and no partial state persists.
 * First transactional write site in the codebase — see RESEARCH §Pattern 2 / §Pitfall 4.
 */
import { and, eq, sql } from "drizzle-orm"
import { withUserScope } from "@/lib/db/scoped"
import { knowledgeBases, knowledgeChunks } from "@/lib/db/schema"
import { extractByMime } from "./extract"
import { chunkText } from "./chunker"
import { embed } from "./embeddings"

export interface IngestParams {
  kbId: string
  userId: string
  sourceRef: string
  buffer: Buffer
  mimeType: string
  documentId?: string  // optional for backwards compatibility
}

export interface IngestResult {
  chunksAdded: number
}

export async function ingestDocument(params: IngestParams): Promise<IngestResult> {
  const { kbId, userId, sourceRef, buffer, mimeType, documentId } = params

  // ---- OUTSIDE tx: extract + chunk + embed ----
  // NIM latency with 429 retry can be up to 7s. Holding a DB connection open
  // through that is Pitfall 4. Do all network/CPU work first.
  const text = await extractByMime(mimeType, buffer)
  if (!text || text.trim().length === 0) {
    return { chunksAdded: 0 }
  }

  const chunks = chunkText(text)
  if (chunks.length === 0) {
    return { chunksAdded: 0 }
  }

  // embed() throws on missing credential, 429 exhaustion, or any non-2xx.
  // Any throw here propagates to the caller — NO chunks have been written.
  const embeddings = await embed(chunks, userId)

  // ---- INSIDE tx: ownership check + writes ----
  // withUserScope, not a bare db.transaction: this INSERT/UPDATE hits RLS's
  // WITH CHECK clause and throws outright without app.user_id set (unlike a
  // SELECT, which would just filter to zero rows).
  return withUserScope(userId, async (tx) => {
    // T-25-03 IDOR mitigation: verify kbId belongs to userId INSIDE the tx
    // (race-safe against concurrent KB delete).
    const kb = await tx.query.knowledgeBases.findFirst({
      where: and(eq(knowledgeBases.id, kbId), eq(knowledgeBases.userId, userId)),
    })
    if (!kb) {
      throw new Error("Knowledge base not found or not owned by user")
    }

    await tx.insert(knowledgeChunks).values(
      chunks.map((content, i) => ({
        knowledgeBaseId: kbId,
        documentId: documentId ?? null,
        content,
         
        embedding: embeddings[i],
        metadata: { source: sourceRef, chunkIndex: i },
      })),
    )

    await tx
      .update(knowledgeBases)
      .set({
        chunkCount: sql`${knowledgeBases.chunkCount} + ${chunks.length}`,
        documentCount: sql`${knowledgeBases.documentCount} + 1`,
        lastIngestedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(knowledgeBases.id, kbId))

    return { chunksAdded: chunks.length }
  })
}
