/**
 * Knowledge Base retriever — pgvector cosine similarity search.
 *
 * Given a query string, embeds it via NVIDIA NIM, then runs a cosine
 * similarity search against the `knowledge_chunks` table using
 * pgvector's `<=>` operator. Returns the top-K most relevant chunks.
 *
 * SERVER-SIDE ONLY.
 */

import { sql } from "drizzle-orm"
import { withUserScope } from "@/lib/db/scoped"
import { embedQuery } from "./embeddings"

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type { NodeFailurePolicy } from "@/lib/execution/node-failure-policy"

export interface KBRetrievalConfig {
  knowledgeBaseId: string
  topK: number
  similarityThreshold: number
  contextPosition: "before" | "after" | "replace"
  /** Phase 28 D-06: optional free-text override for retrieval query; falls back to nodeInput when empty/undefined. No templating. */
  queryOverride?: string
  /** Failure policy for this node; defaults to DEFAULT_NODE_FAILURE_POLICY ("halt"). */
  onFailure?: import("@/lib/execution/node-failure-policy").NodeFailurePolicy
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
 * 1. Embeds the query string via embedQuery(query, userId) — resolves NVIDIA
 *    credential internally and throws MissingCredentialError if none stored.
 *    That error propagates to the caller (worker/route) — no silent empty.
 * 2. Runs pgvector cosine similarity search.
 * 3. Returns chunks + assembled context block.
 */
export async function retrieveKnowledgeContext(
  userId: string,
  query: string,
  config: KBRetrievalConfig,
): Promise<RetrievalResult> {
  const kbStart = Date.now()
  let result: RetrievalResult | undefined
  let caught: unknown
  try {
    // Throws MissingCredentialError if user has no NVIDIA key — propagates to worker/route caller.
    const queryEmbedding = await embedQuery(query, userId)
    if (queryEmbedding.length === 0) {
      // Only reachable if NIM returned an empty vector; treat as no-match.
      result = { chunks: [], contextBlock: "" }
      return result
    }

    // pgvector cosine similarity search using raw SQL.
    // The <=> operator computes cosine distance (lower = more similar).
    // We convert to similarity score: 1 - distance.
    const embeddingStr = `[${queryEmbedding.join(",")}]`

    // knowledge_chunks has no user_id column of its own — this query filters
    // only by knowledge_base_id, so RLS's subquery policy (knowledge_base_id
    // IN (SELECT id FROM knowledge_bases WHERE user_id = ...)) is the ONLY
    // tenant boundary here. Get this scope right.
    const results = await withUserScope(userId, (tx) =>
      tx.execute(sql`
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
    )

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rows = (results as any).rows ?? results ?? []
    const chunks = (rows as Array<Record<string, unknown>>).map((row) => ({
      content: row.content as string,
      score: Number(row.score),
      metadata: (row.metadata as Record<string, unknown>) ?? null,
    }))

    // Assemble context block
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

    result = { chunks, contextBlock }
    return result
  } catch (err) {
    caught = err
    throw err
  } finally {
    const durationMs = Date.now() - kbStart
    if (caught) {
      const errorClass = caught instanceof Error ? caught.constructor.name : "UnknownError"
      const errorMessage = String(caught instanceof Error ? caught.message : caught).slice(0, 200)
       
      console.log(JSON.stringify({ "event": "kb.retrieve", ts: new Date().toISOString(), userId, kbId: config.knowledgeBaseId, topK: config.topK, similarityThreshold: config.similarityThreshold, chunksReturned: 0, durationMs, errorClass, errorMessage }))
    } else {
       
      console.log(JSON.stringify({ "event": "kb.retrieve", ts: new Date().toISOString(), userId, kbId: config.knowledgeBaseId, topK: config.topK, similarityThreshold: config.similarityThreshold, chunksReturned: result?.chunks.length ?? 0, durationMs }))
    }
  }
}
