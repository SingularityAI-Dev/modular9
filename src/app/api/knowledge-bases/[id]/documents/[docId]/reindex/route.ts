/**
 * POST /api/knowledge-bases/[id]/documents/[docId]/reindex (KB-API-09)
 *
 * Per CONTEXT D-15..D-16 + RESEARCH Common Operation 5 + Pitfall 4.
 * URL source: re-fetch via Firecrawl, delete existing chunks by documentId FK,
 * reset row, re-enqueue same documentId. File source: 400.
 */
export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const maxDuration = 300

import { and, eq } from "drizzle-orm"
import { NextResponse } from "next/server"
import { resolveAuthenticatedUserId } from "@/lib/api-key-auth"
import { withUserScope } from "@/lib/db/scoped"
import { kbDocuments, knowledgeChunks } from "@/lib/db/schema"
import { getIngestQueue } from "@/lib/queue/kb-ingest"
import { isPublicHttpUrl } from "@/lib/knowledge-base/url-validation"
import { isKnowledgeBaseEnabled } from "@/lib/feature-flags"
import { scrapeUrlViaFirecrawl } from "@/lib/knowledge-base/firecrawl-scrape"

export async function POST(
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

  // IDOR + fetch doc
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
  if (doc.sourceType !== "url") {
    return NextResponse.json(
      { error: "Reindex requires re-upload for file sources" },
      { status: 400 },
    )
  }
  // Defense-in-depth: re-validate the stored URL (host might've been added to a
  // private range since original ingest; unlikely but cheap)
  if (!isPublicHttpUrl(doc.sourceRef)) {
    return NextResponse.json(
      { error: "Stored source URL is no longer valid for ingest" },
      { status: 400 },
    )
  }

  const scraped = await scrapeUrlViaFirecrawl(
    userId,
    doc.sourceRef,
    "[api/knowledge-bases/[id]/documents/[docId]/reindex]",
  )
  if ("response" in scraped) return scraped.response
  const { markdown } = scraped

  // Clear existing chunks + reset row (single transaction)
  try {
    await withUserScope(userId, async (tx) => {
      await tx.delete(knowledgeChunks).where(eq(knowledgeChunks.documentId, docId))
      await tx
        .update(kbDocuments)
        .set({
          status: "queued",
          chunkCount: null,
          errorMessage: null,
          indexedAt: null,
        })
        .where(eq(kbDocuments.id, docId))
    })
  } catch (err) {
    console.error("[api/knowledge-bases/[id]/documents/[docId]/reindex] reset tx error:", err)
    return NextResponse.json({ error: "Failed to reset document for reindex" }, { status: 500 })
  }

  // Re-enqueue with the SAME documentId (D-16)
  const buffer = Buffer.from(markdown, "utf-8")
  try {
    const job = await getIngestQueue().add("ingest", {
      documentId: docId,
      kbId: id,
      userId,
      sourceRef: doc.sourceRef,
      sourceType: "url",
      buffer: buffer.toString("base64"),
      mimeType: "text/markdown",
    })
    return NextResponse.json(
      { documentId: docId, jobId: job.id, status: "queued" },
      { status: 202 },
    )
  } catch (err) {
    console.error("[api/knowledge-bases/[id]/documents/[docId]/reindex] enqueue error:", err)
    return NextResponse.json({ error: "Failed to enqueue reindex" }, { status: 500 })
  }
}
