/**
 * NVIDIA NIM embedding utility for knowledge base vectors.
 *
 * Model: nvidia/nv-embedqa-e5-v5 (1024-dim)
 * Endpoint: https://integrate.api.nvidia.com/v1/embeddings
 *
 * Server-side only.
 *
 * Public API (D-01..D-05):
 *   embed(texts, userId)        — resolves NVIDIA key internally; throws on failure
 *   embedQuery(text, userId)    — same; single-text variant
 *   embedTexts(texts, apiKey)   — legacy shim for /api/knowledge-base/ingest/route.ts; throws on failure (Phase 27 rewrites the caller)
 */
import { and, eq } from "drizzle-orm"
import { db } from "@/lib/db"
import { encryptedCredentials } from "@/lib/db/schema"
import { decryptApiKey } from "@/lib/crypto"
import { MissingCredentialError } from "@/lib/execution/errors"

const NIM_ENDPOINT = "https://integrate.api.nvidia.com/v1/embeddings"
const NIM_MODEL = "nvidia/nv-embedqa-e5-v5"
const BATCH_LIMIT = 50
const RETRY_DELAYS_MS = [1000, 2000, 4000]

// Defense-in-depth guard for nv-embedqa-e5-v5's 512-token input limit.
// Char-based — assumes ~3.5 chars/token worst case (sentencepiece on dense
// content like markdown/code/CJK). Chunker should already produce inputs well
// under this; truncation here just prevents API rejection on edge cases.
const MAX_INPUT_CHARS = 1800

async function getNvidiaApiKey(userId: string): Promise<string> {
  const cred = await db.query.encryptedCredentials.findFirst({
    where: and(
      eq(encryptedCredentials.userId, userId),
      eq(encryptedCredentials.provider, "nvidia"),
    ),
  })
  if (!cred) throw new MissingCredentialError("nvidia", userId)
  return decryptApiKey(cred.encryptedKey)
}

async function callNimBatch(
  texts: string[],
  inputType: "passage" | "query",
  apiKey: string,
): Promise<number[][]> {
  // Pre-flight: truncate any input exceeding MAX_INPUT_CHARS. The chunker
  // should already keep inputs under this; if any slip through (long URLs,
  // code blocks, dense markdown), truncate + warn rather than fail the
  // entire batch at the API boundary.
  const safeTexts = texts.map((text, i) => {
    if (text.length > MAX_INPUT_CHARS) {
      console.warn(
        `[embeddings] Input ${i} (${inputType}) exceeded ${MAX_INPUT_CHARS} chars (was ${text.length}); truncating to prevent NIM 512-token rejection.`,
      )
      return text.slice(0, MAX_INPUT_CHARS)
    }
    return text
  })

  for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
    const res = await fetch(NIM_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: NIM_MODEL,
        input: safeTexts,
        input_type: inputType,
        encoding_format: "float",
      }),
    })

    if (res.status === 429 && attempt < RETRY_DELAYS_MS.length) {
      // eslint-disable-next-line security/detect-object-injection -- attempt is a numeric loop index bounded by RETRY_DELAYS_MS.length, not user input
      const delay = RETRY_DELAYS_MS[attempt]
      await new Promise((r) => setTimeout(r, delay))
      continue
    }

    if (!res.ok) {
      const body = await res.text().catch(() => "")
      throw new Error(`NIM API error ${res.status}: ${body}`)
    }

    const json = (await res.json()) as {
      data: Array<{ embedding: number[]; index: number }>
    }
    if (!json.data || !Array.isArray(json.data)) {
      throw new Error("NIM API returned unexpected response shape — missing data array")
    }
    return [...json.data]
      .sort((a, b) => a.index - b.index)
      .map((entry) => entry.embedding)
  }
  throw new Error("unreachable") // retry loop exited unexpectedly
}

export async function embed(texts: string[], userId: string): Promise<number[][]> {
  if (texts.length === 0) return []
  const apiKey = await getNvidiaApiKey(userId)
  const results: number[][] = []
  for (let i = 0; i < texts.length; i += BATCH_LIMIT) {
    const batch = texts.slice(i, i + BATCH_LIMIT)
    const vectors = await callNimBatch(batch, "passage", apiKey)
    results.push(...vectors)
  }
  return results
}

export async function embedQuery(text: string, userId: string): Promise<number[]> {
  const apiKey = await getNvidiaApiKey(userId)
  const [vector] = await callNimBatch([text], "query", apiKey)
  return vector ?? []
}

/**
 * LEGACY SHIM — used by src/app/api/knowledge-base/ingest/route.ts until Phase 27.
 * Unlike the pre-Phase-25 version, this throws on failure (D-03).
 * New code should call embed(texts, userId) which resolves the credential itself.
 */
export async function embedTexts(texts: string[], apiKey: string): Promise<number[][]> {
  if (texts.length === 0) return []
  const results: number[][] = []
  for (let i = 0; i < texts.length; i += BATCH_LIMIT) {
    const batch = texts.slice(i, i + BATCH_LIMIT)
    const vectors = await callNimBatch(batch, "passage", apiKey)
    results.push(...vectors)
  }
  return results
}
