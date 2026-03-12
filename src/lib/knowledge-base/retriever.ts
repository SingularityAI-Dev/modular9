/**
 * Knowledge Base retriever — pgvector cosine similarity search.
 *
 * Given a query string, embeds it via NVIDIA NIM, then runs a cosine
 * similarity search against the `knowledge_chunks` table using
 * pgvector's `<=>` operator. Returns the top-K most relevant chunks.
 *
 * SERVER-SIDE ONLY.
 */

import { eq, and } from "drizzle-orm"
import { sql } from "drizzle-orm"
import { db } from "@/lib/db"
import { encryptedCredentials, knowledgeChunks } from "@/lib/db/schema"
import { decryptApiKey } from "@/lib/crypto"
import { embedQuery } from "./embeddings"

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface KBRetrievalConfig {
  knowledgeBaseId: string
  topK: number
  similarityThreshold: number
  contextPosition: "before" | "after" | "replace"
}

export interface RetrievalResult {
  chunks: Array<{
    content: string
    score: number
    metadata: Record<string, unknown> | null
  }>
  contextBlock: string
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Retrieve relevant chunks from a knowledge base for the given query.
 *
 * 1. Gets the user's NVIDIA API key from encrypted_credentials.
 * 2. Embeds the query string.
 * 3. Runs pgvector cosine similarity search.
 * 4. Returns chunks + assembled context block.
 */
export async function retrieveKnowledgeContext(
  userId: string,
  query: string,
  config: KBRetrievalConfig,
): Promise<RetrievalResult> {
  // 1. Get NVIDIA API key
  const credential = await db.query.encryptedCredentials.findFirst({
    where: and(
      eq(encryptedCredentials.userId, userId),
      eq(encryptedCredentials.provider, "nvidia"),
    ),
  })

  if (!credential) {
    console.warn("[kb-retriever] No NVIDIA API key found for user", userId)
    return { chunks: [], contextBlock: "" }
  }

  const apiKey = decryptApiKey(credential.encryptedKey)

  // 2. Embed the query
  const queryEmbedding = await embedQuery(query, apiKey)
  if (queryEmbedding.length === 0) {
    console.warn("[kb-retriever] Query embedding failed")
    return { chunks: [], contextBlock: "" }
  }

  // 3. pgvector cosine similarity search using raw SQL
  // The <=> operator computes cosine distance (lower = more similar).
  // We convert to similarity score: 1 - distance.
  const embeddingStr = `[${queryEmbedding.join(",")}]`

  const results = await db.execute(sql`
    SELECT
      content,
      metadata,
      1 - (embedding <=> ${embeddingStr}::vector) AS score
    FROM knowledge_chunks
    WHERE knowledge_base_id = ${config.knowledgeBaseId}
      AND 1 - (embedding <=> ${embeddingStr}::vector) >= ${config.similarityThreshold}
    ORDER BY embedding <=> ${embeddingStr}::vector
    LIMIT ${config.topK}
  `)

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows = (results as any).rows ?? results ?? []
  const chunks = (rows as Array<Record<string, unknown>>).map((row) => ({
    content: row.content as string,
    score: Number(row.score),
    metadata: (row.metadata as Record<string, unknown>) ?? null,
  }))

  // 4. Assemble context block
  const contextBlock =
    chunks.length > 0
      ? [
          "---KNOWLEDGE CONTEXT---",
          ...chunks.map(
            (c: { content: string; score: number }, i: number) =>
              `[Source ${i + 1} (score: ${c.score.toFixed(3)})]:\n${c.content}`,
          ),
          "---END KNOWLEDGE CONTEXT---",
        ].join("\n\n")
      : ""

  return { chunks, contextBlock }
}
