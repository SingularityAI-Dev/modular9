/**
 * GET /api/knowledge-bases/[id]/documents/[docId]/chunks
 *
 * Returns up to 200 chunks for a document (IDOR-safe via userId scoping).
 * Supports optional ?limit= query param (1..200, default 200).
 *
 * Response: { chunks: ChunkRow[], total: number }
 */
export const runtime = "nodejs"
export const dynamic = "force-dynamic"

import { NextResponse } from "next/server"
import { resolveAuthenticatedUserId } from "@/lib/api-key-auth"
import { getChunksForDocument } from "@/lib/knowledge-base/chunks"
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

  const url = new URL(request.url)
  const rawLimit = url.searchParams.get("limit")
  const limit = rawLimit
    ? Math.min(200, Math.max(1, parseInt(rawLimit, 10) || 200))
    : 200

  const chunks = await getChunksForDocument(userId, id, docId, limit)

  if (chunks.length === 0) {
    // Could be: document not found / not owned, or no chunks yet.
    // Return 200 with empty array — let the UI show the no-chunks empty state.
    return NextResponse.json({ chunks: [], total: 0 })
  }

  const total = chunks[0]?.total ?? chunks.length

  return NextResponse.json({ chunks, total })
}
