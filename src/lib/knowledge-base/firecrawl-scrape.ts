/**
 * Shared Firecrawl scrape step for KB URL ingest and reindex routes:
 * resolve + decrypt the user's Firecrawl credential, scrape the URL to
 * markdown, and normalise every failure into the HTTP response the route
 * should return. Was duplicated verbatim across documents/url and reindex.
 */

import { NextResponse } from "next/server"
import { and, eq } from "drizzle-orm"
import { withUserScope } from "@/lib/db/scoped"
import { encryptedCredentials } from "@/lib/db/schema"
import { decryptApiKey } from "@/lib/crypto"

export async function scrapeUrlViaFirecrawl(
  userId: string,
  url: string,
  logPrefix: string,
): Promise<{ markdown: string } | { response: NextResponse }> {
  const credential = await withUserScope(userId, (tx) =>
    tx.query.encryptedCredentials.findFirst({
      where: and(
        eq(encryptedCredentials.userId, userId),
        eq(encryptedCredentials.provider, "firecrawl"),
      ),
    })
  )
  if (!credential) {
    return {
      response: NextResponse.json(
        { error: "Firecrawl API key not configured. Add it in Settings → Credentials." },
        { status: 400 },
      ),
    }
  }
  let apiKey: string
  try {
    apiKey = decryptApiKey(credential.encryptedKey)
  } catch (err) {
    console.error(`${logPrefix} decryptApiKey error:`, err)
    return {
      response: NextResponse.json(
        { error: "Could not decrypt Firecrawl credential. Re-save it in Settings." },
        { status: 500 },
      ),
    }
  }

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
    console.error(`${logPrefix} fetch error:`, err)
    return {
      response: NextResponse.json(
        { error: "Failed to reach Firecrawl service" },
        { status: 502 },
      ),
    }
  }
  if (!fcRes.ok) {
    const upstream = await fcRes.text().catch(() => "")
    return {
      response: NextResponse.json(
        { error: `Firecrawl scrape failed (${fcRes.status}): ${upstream.slice(0, 200)}` },
        { status: 502 },
      ),
    }
  }
  const fcJson = (await fcRes.json().catch(() => null)) as
    | { data?: { markdown?: string } }
    | null
  const markdown = fcJson?.data?.markdown
  if (!markdown || markdown.trim().length === 0) {
    return {
      response: NextResponse.json(
        { error: "Firecrawl returned no markdown content for this URL" },
        { status: 502 },
      ),
    }
  }
  return { markdown }
}
