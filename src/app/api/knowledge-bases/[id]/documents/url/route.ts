/**
 * POST /api/knowledge-bases/[id]/documents/url — URL ingest via Firecrawl (KB-API-07)
 *
 * Per CONTEXT D-12..D-14 + RESEARCH Pattern 4 + Pitfall 6 (SSRF).
 * Synchronous Firecrawl scrape inside route (D-13) — Vercel maxDuration 300s
 * easily covers single-page scrape.
 */
export const runtime = "nodejs"
export const dynamic = "force-dynamic"

import { and, eq } from "drizzle-orm"
import { NextResponse } from "next/server"
import { resolveAuthenticatedUserId } from "@/lib/api-key-auth"
import { checkKBRateLimit } from "@/lib/knowledge-base/rate-limit"
import { db } from "@/lib/db"
import { knowledgeBases, encryptedCredentials } from "@/lib/db/schema"
import { decryptApiKey } from "@/lib/crypto"
import { enqueueIngest } from "@/lib/queue/kb-ingest"
import { isPublicHttpUrl } from "@/lib/knowledge-base/url-validation"
import { isKnowledgeBaseEnabled } from "@/lib/feature-flags"

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!isKnowledgeBaseEnabled()) {
    return new Response(null, { status: 404 })
  }
  const auth = await resolveAuthenticatedUserId(request)
  if ("response" in auth) return auth.response
  const { userId } = auth
  const { id } = await params

  const rl = await checkKBRateLimit(userId, "url-ingest")
  if (!rl.ok) {
    return NextResponse.json(rl.body, { status: rl.status, headers: rl.headers })
  }

  let body: { url?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 })
  }
  const url = typeof body.url === "string" ? body.url.trim() : ""
  if (!url) {
    return NextResponse.json({ error: "url is required" }, { status: 400 })
  }
  if (!isPublicHttpUrl(url)) {
    return NextResponse.json(
      { error: "Invalid URL — only public http(s) URLs are accepted" },
      { status: 400 },
    )
  }
  // source_ref MUST be the actual URL — reindex re-fetches via Firecrawl using
  // doc.sourceRef (reindex/route.ts:91). The user-supplied label feature was
  // dropped in the Phase 27 UAT post-mortem fix because it conflicted with the
  // reindex contract by storing a non-URL value. Future display_label column
  // can bring user labels back without overloading source_ref. (D-30)
  const sourceRef = url

  // IDOR
  const kb = await db.query.knowledgeBases.findFirst({
    where: and(eq(knowledgeBases.id, id), eq(knowledgeBases.userId, userId)),
  })
  if (!kb) return NextResponse.json({ error: "Not found" }, { status: 404 })

  // Resolve user's Firecrawl credential
  const credential = await db.query.encryptedCredentials.findFirst({
    where: and(
      eq(encryptedCredentials.userId, userId),
      eq(encryptedCredentials.provider, "firecrawl"),
    ),
  })
  if (!credential) {
    return NextResponse.json(
      { error: "Firecrawl API key not configured. Add it in Settings → Credentials." },
      { status: 400 },
    )
  }
  let apiKey: string
  try {
    apiKey = decryptApiKey(credential.encryptedKey)
  } catch (err) {
    console.error("[api/knowledge-bases/[id]/documents/url] decryptApiKey error:", err)
    return NextResponse.json(
      { error: "Could not decrypt Firecrawl credential. Re-save it in Settings." },
      { status: 500 },
    )
  }

  // Firecrawl scrape (synchronous in route per D-13)
  let fcRes: Response
  try {
    fcRes = await fetch("https://api.firecrawl.dev/v1/scrape", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ url, formats: ["markdown"] }),
    })
  } catch (err) {
    console.error("[api/knowledge-bases/[id]/documents/url] fetch error:", err)
    return NextResponse.json(
      { error: "Failed to reach Firecrawl service" },
      { status: 502 },
    )
  }
  if (!fcRes.ok) {
    const upstream = await fcRes.text().catch(() => "")
    return NextResponse.json(
      { error: `Firecrawl scrape failed (${fcRes.status}): ${upstream.slice(0, 200)}` },
      { status: 502 },
    )
  }
  const fcJson = (await fcRes.json().catch(() => null)) as
    | { data?: { markdown?: string } }
    | null
  const markdown = fcJson?.data?.markdown
  if (!markdown || markdown.trim().length === 0) {
    return NextResponse.json(
      { error: "Firecrawl returned no markdown content for this URL" },
      { status: 502 },
    )
  }

  const buffer = Buffer.from(markdown, "utf-8")
  try {
    const { documentId } = await enqueueIngest({
      kbId: id,
      userId,
      sourceRef,
      buffer,
      mimeType: "text/markdown",
      // Channel discriminator — reindex route uses this to decide if a doc is
      // reindexable. Without this override, MIME-derived source_type="md"
      // makes reindex reject. (D-30)
      sourceType: "url",
    })
    return NextResponse.json({ documentId, status: "queued" }, { status: 202 })
  } catch (err) {
    console.error("[api/knowledge-bases/[id]/documents/url] enqueueIngest error:", err)
    return NextResponse.json({ error: "Failed to enqueue ingest" }, { status: 500 })
  }
}
