/**
 * /api/knowledge-bases — GET list (KB-API-01) + POST create (KB-API-02)
 *
 * Per Phase 27 CONTEXT D-01..D-02: canonical plural path. Singular /api/knowledge-base
 * stubs are deleted in this same plan.
 *
 * Counts (documentCount, chunkCount) come from SQL aggregate subqueries — the
 * knowledge_bases.document_count column is incremented by ingestDocument but
 * never decremented (verified RESEARCH Pitfall 2). Treating columns as advisory.
 */
export const runtime = "nodejs"
export const dynamic = "force-dynamic"

import { sql, eq } from "drizzle-orm"
import { NextResponse } from "next/server"
import { resolveAuthenticatedUserId } from "@/lib/api-key-auth"
import { withUserScope } from "@/lib/db/scoped"
import { knowledgeBases, kbDocuments, knowledgeChunks } from "@/lib/db/schema"
import { isKnowledgeBaseEnabled } from "@/lib/feature-flags"

export async function GET(request: Request) {
  if (!isKnowledgeBaseEnabled()) {
    return new Response(null, { status: 404 })
  }
  const auth = await resolveAuthenticatedUserId(request)
  if ("response" in auth) return auth.response
  const { userId } = auth

  try {
    const bases = await withUserScope(userId, (tx) =>
      tx
        .select({
          id: knowledgeBases.id,
          name: knowledgeBases.name,
          description: knowledgeBases.description,
          createdAt: knowledgeBases.createdAt,
          updatedAt: knowledgeBases.updatedAt,
          documentCount: sql<number>`(SELECT COUNT(*)::int FROM ${kbDocuments} WHERE ${kbDocuments.kbId} = ${knowledgeBases.id})`.as("document_count"),
          chunkCount: sql<number>`(SELECT COUNT(*)::int FROM ${knowledgeChunks} WHERE ${knowledgeChunks.knowledgeBaseId} = ${knowledgeBases.id})`.as("chunk_count"),
        })
        .from(knowledgeBases)
        .where(eq(knowledgeBases.userId, userId))
        .orderBy(knowledgeBases.createdAt)
    )
    return NextResponse.json({ bases })
  } catch (err) {
    console.error("[api/knowledge-bases] GET error:", err)
    return NextResponse.json({ error: "Failed to list knowledge bases" }, { status: 500 })
  }
}

export async function POST(request: Request) {
  if (!isKnowledgeBaseEnabled()) {
    return new Response(null, { status: 404 })
  }
  const auth = await resolveAuthenticatedUserId(request)
  if ("response" in auth) return auth.response
  const { userId } = auth

  let body: { name?: unknown; description?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 })
  }

  const name = typeof body.name === "string" ? body.name.trim() : ""
  if (name.length < 1 || name.length > 100) {
    return NextResponse.json({ error: "name is required (1-100 chars)" }, { status: 400 })
  }
  const description = typeof body.description === "string" ? body.description : ""

  try {
    const [created] = await withUserScope(userId, (tx) =>
      tx.insert(knowledgeBases).values({ userId, name, description }).returning()
    )
    return NextResponse.json({ knowledgeBase: created }, { status: 201 })
  } catch (err) {
    console.error("[api/knowledge-bases] POST error:", err)
    return NextResponse.json({ error: "Failed to create knowledge base" }, { status: 500 })
  }
}
