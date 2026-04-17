/**
 * Knowledge Base Ingestion API
 *
 * POST /api/knowledge-base/ingest
 *
 * Accepts multipart form data with:
 *   - knowledgeBaseId: string (required)
 *   - file: File (the document to ingest)
 *
 * Pipeline: extract text → chunk → embed via NVIDIA NIM → store in pgvector
 */

import { NextResponse } from "next/server"
import { eq, and, sql } from "drizzle-orm"
import { db } from "@/lib/db"
import { knowledgeBases, knowledgeChunks, encryptedCredentials } from "@/lib/db/schema"
import { resolveSessionUserId } from "@/lib/api-key-auth"
import { decryptApiKey } from "@/lib/crypto"
import { chunkText, extractTextFromFile } from "@/lib/knowledge-base/chunker"
import { embedTexts } from "@/lib/knowledge-base/embeddings"

export async function POST(request: Request) {
  const auth = await resolveSessionUserId()
  if ('response' in auth) return auth.response
  const { userId } = auth
  try {
    // Parse multipart form
    const formData = await request.formData()
    const knowledgeBaseId = formData.get("knowledgeBaseId") as string | null
    const file = formData.get("file") as File | null

    if (!knowledgeBaseId) {
      return NextResponse.json({ error: "knowledgeBaseId is required" }, { status: 400 })
    }

    if (!file) {
      return NextResponse.json({ error: "file is required" }, { status: 400 })
    }

    // Verify KB belongs to user
    const kb = await db.query.knowledgeBases.findFirst({
      where: and(
        eq(knowledgeBases.id, knowledgeBaseId),
        eq(knowledgeBases.userId, userId),
      ),
    })

    if (!kb) {
      return NextResponse.json({ error: "Knowledge base not found" }, { status: 404 })
    }

    // Get NVIDIA API key for embeddings
    const credential = await db.query.encryptedCredentials.findFirst({
      where: and(
        eq(encryptedCredentials.userId, userId),
        eq(encryptedCredentials.provider, "nvidia"),
      ),
    })

    if (!credential) {
      return NextResponse.json(
        { error: "NVIDIA API key not configured. Add it in Settings → API Keys." },
        { status: 400 },
      )
    }

    const apiKey = decryptApiKey(credential.encryptedKey)

    // Extract text from file
    const buffer = Buffer.from(await file.arrayBuffer())
    const text = await extractTextFromFile(buffer, file.name)

    if (!text || text.trim().length === 0) {
      return NextResponse.json(
        { error: "Could not extract text from file" },
        { status: 400 },
      )
    }

    // Chunk text
    const chunks = chunkText(text)

    if (chunks.length === 0) {
      return NextResponse.json(
        { error: "No chunks produced from file" },
        { status: 400 },
      )
    }

    // Embed all chunks
    const embeddings = await embedTexts(chunks, apiKey)

    // Store chunks with embeddings in DB
    const chunkRecords = chunks
      .map((content, i) => {
        const embedding = embeddings[i]
        // Skip chunks with failed embeddings (empty arrays)
        if (!embedding || embedding.length === 0) return null
        return {
          knowledgeBaseId,
          content,
          embedding,
          metadata: {
            source: file.name,
            chunkIndex: i,
          },
        }
      })
      .filter(Boolean) as Array<{
        knowledgeBaseId: string
        content: string
        embedding: number[]
        metadata: { source: string; chunkIndex: number }
      }>

    if (chunkRecords.length > 0) {
      // Insert in batches of 100 to avoid query size limits
      const BATCH_SIZE = 100
      for (let i = 0; i < chunkRecords.length; i += BATCH_SIZE) {
        const batch = chunkRecords.slice(i, i + BATCH_SIZE)
        await db.insert(knowledgeChunks).values(batch)
      }

      // Update chunk count on the KB
      await db
        .update(knowledgeBases)
        .set({
          chunkCount: sql`${knowledgeBases.chunkCount} + ${chunkRecords.length}`,
          updatedAt: new Date(),
        })
        .where(eq(knowledgeBases.id, knowledgeBaseId))
    }

    return NextResponse.json({
      knowledgeBaseId,
      chunksAdded: chunkRecords.length,
      totalChunks: chunks.length,
      skipped: chunks.length - chunkRecords.length,
      source: file.name,
    })
  } catch (err: any) {
    console.error("[api/knowledge-base/ingest] error:", err)
    return NextResponse.json(
      { error: err?.message ?? "Ingestion failed" },
      { status: 500 },
    )
  }
}
