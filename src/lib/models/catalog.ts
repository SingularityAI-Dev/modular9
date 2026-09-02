/**
 * Live per-tenant model catalog.
 *
 * Server-only: reads encrypted_credentials and decrypts. Never import from a
 * client component, import from "@/lib/models/providers" instead, which is
 * dependency-free.
 *
 * The catalog replaces the hand-maintained model arrays that used to live in
 * the pickers. Those arrays were wrong in both directions: they rotted when a
 * provider retired a model, and they offered every tenant the same list
 * regardless of which keys that tenant actually holds. Here, a provider group
 * exists only if the tenant has saved a key for it, and its contents come from
 * that provider's own model-list endpoint using that tenant's key.
 */
import "server-only"
import { eq } from "drizzle-orm"
import { withUserScope } from "@/lib/db/scoped"
import { encryptedCredentials } from "@/lib/db/schema"
import { decryptApiKey } from "@/lib/crypto"
import {
  ALWAYS_AVAILABLE_PROVIDERS,
  PROVIDER_IDS,
  PROVIDER_LABELS,
  qualifyModel,
  type ProviderId,
} from "./providers"

export interface CatalogModel {
  /** Qualified storage value, e.g. "openrouter:anthropic/claude-sonnet-4.6". */
  value: string
  /** Human label for the picker. */
  label: string
}

export interface CatalogGroup {
  provider: ProviderId
  label: string
  models: CatalogModel[]
  /** Set when this provider's catalog could not be fetched. */
  error?: string
}

// ---------------------------------------------------------------------------
// Per-provider catalog sources
// ---------------------------------------------------------------------------

interface CatalogSource {
  url: (key: string) => string
  headers?: (key: string) => Record<string, string>
  /**
   * Optional authenticated precondition. Some providers serve their model list
   * unauthenticated (OpenRouter's /v1/models returns 200 for any key, verified
   * 2026-09-02), so without this a bad key produces a full picker of models
   * that all 401 on first execution. When present, this endpoint must return OK
   * before the list is trusted.
   */
  verifyUrl?: (key: string) => string
  /** Pulls {id,label} pairs out of this provider's response shape. */
  parse: (body: unknown) => Array<{ id: string; label?: string }>
  /** Drops non-chat entries (embeddings, rerankers, audio, image). */
  isChatModel: (id: string) => boolean
}

/** Ids that are never usable as a chat/completion model, whatever the provider. */
const NON_CHAT_MARKERS = [
  "embed",
  "rerank",
  "whisper",
  "tts",
  "dall-e",
  "moderation",
  "text-moderation",
  "guard",
  "image",
  "vision-ocr",
  "aqa",
  "veo",
  "imagen",
  // Seen on NIM's live list 2026-09-02: none of these answer a chat prompt.
  "reward",
  "safety",
  "nemoguard",
  "translate",
  "nemotron-parse",
  "retriever",
  "detector",
  "nvclip",
  "vila",
  "neva",
  "cosmos",
  "ising-calibration",
  "muse-glimmer",
  // Image / audio / embedding families seen on Together, DeepInfra and the HF
  // router. The picker is chat-only; anything here would fail if selected.
  "chatterbox",
  "speech",
  "audio",
  "flux",
  "stable-diffusion",
  "sdxl",
  "sd3",
  "bark",
  "kokoro",
  "musicgen",
  "wav2vec",
  "bge-",
  "bge_",
  "e5-",
  "gte-",
  "sentence-transformers",
  "all-minilm",
  "clip-",
  "flux.1",
  "playground-v",
  "-vae",
  "t2v",
  "i2v",
  "pixverse",
  "-video",
  "cogvideo",
  "hunyuan-video",
  "seedance",
  "ltx-video",
  "thinking",
  "tuned",
  "learnlm",
  "embedding",
  "-ocr",
  "guard",
  "-tts",
  "asr",
]

function looksLikeChatModel(id: string): boolean {
  const lower = id.toLowerCase()
  return !NON_CHAT_MARKERS.some((marker) => lower.includes(marker))
}

function asArray(value: unknown, key: string): unknown[] {
  if (!value || typeof value !== "object") return []
  const list = (value as Record<string, unknown>)[key]
  return Array.isArray(list) ? list : []
}

function readString(row: unknown, key: string): string | undefined {
  if (!row || typeof row !== "object") return undefined
  const value = (row as Record<string, unknown>)[key]
  return typeof value === "string" && value.length > 0 ? value : undefined
}

const CATALOG_SOURCES: Record<ProviderId, CatalogSource> = {
  openai: {
    url: () => "https://api.openai.com/v1/models",
    headers: (key) => ({ Authorization: `Bearer ${key}` }),
    parse: (body) =>
      asArray(body, "data")
        .map((row) => ({ id: readString(row, "id") ?? "" }))
        .filter((m) => m.id),
    // OpenAI's /models mixes in embeddings, audio and image models with no
    // capability field to filter on, so the chat families are allow-listed.
    isChatModel: (id) =>
      looksLikeChatModel(id) &&
      /^(gpt-|o1|o3|o4|chatgpt-)/.test(id) &&
      !/-(instruct|realtime|audio|search|transcribe)\b/.test(id),
  },
  anthropic: {
    url: () => "https://api.anthropic.com/v1/models",
    headers: (key) => ({ "x-api-key": key, "anthropic-version": "2023-06-01" }),
    parse: (body) =>
      asArray(body, "data")
        .map((row) => ({ id: readString(row, "id") ?? "", label: readString(row, "display_name") }))
        .filter((m) => m.id),
    isChatModel: looksLikeChatModel,
  },
  gemini: {
    // Gemini keys ride the query string by design (same as the key-test probe).
    url: (key) => `https://generativelanguage.googleapis.com/v1beta/models?key=${key}&pageSize=1000`,
    parse: (body) =>
      asArray(body, "models")
        .filter((row) => {
          const methods = (row as Record<string, unknown>)?.supportedGenerationMethods
          return Array.isArray(methods) && methods.includes("generateContent")
        })
        .map((row) => ({
          // Google returns "models/gemini-3-pro"; the wire id drops the prefix.
          id: (readString(row, "name") ?? "").replace(/^models\//, ""),
          label: readString(row, "displayName"),
        }))
        .filter((m) => m.id),
    isChatModel: looksLikeChatModel,
  },
  openrouter: {
    url: () => "https://openrouter.ai/api/v1/models",
    verifyUrl: () => "https://openrouter.ai/api/v1/key",
    headers: (key) => ({ Authorization: `Bearer ${key}` }),
    parse: (body) =>
      asArray(body, "data")
        .map((row) => ({ id: readString(row, "id") ?? "", label: readString(row, "name") }))
        .filter((m) => m.id),
    isChatModel: looksLikeChatModel,
  },
  nvidia: {
    url: () => "https://integrate.api.nvidia.com/v1/models",
    headers: (key) => ({ Authorization: `Bearer ${key}` }),
    parse: (body) =>
      asArray(body, "data")
        .map((row) => ({ id: readString(row, "id") ?? "" }))
        .filter((m) => m.id),
    isChatModel: looksLikeChatModel,
  },
  // All six below are standard OpenAI-compatible providers. Their model list
  // and their inference share one authorization, so a key that lists can run
  // (the opposite of NVIDIA). Verified 2026-09-02: groq/mistral/cerebras/
  // together reject a bad key on /models (401/403), so the list validates the
  // key; deepinfra rejects a bad key too; huggingface's /v1/models is public,
  // so it carries a verifyUrl precondition (whoami-v2) like OpenRouter.
  huggingface: {
    url: () => "https://router.huggingface.co/v1/models",
    verifyUrl: () => "https://huggingface.co/api/whoami-v2",
    headers: (key) => ({ Authorization: `Bearer ${key}` }),
    parse: (body) =>
      asArray(body, "data")
        .map((row) => ({ id: readString(row, "id") ?? "" }))
        .filter((m) => m.id),
    isChatModel: looksLikeChatModel,
  },
  groq: {
    url: () => "https://api.groq.com/openai/v1/models",
    headers: (key) => ({ Authorization: `Bearer ${key}` }),
    parse: (body) =>
      asArray(body, "data")
        .map((row) => ({ id: readString(row, "id") ?? "" }))
        .filter((m) => m.id),
    isChatModel: looksLikeChatModel,
  },
  mistral: {
    url: () => "https://api.mistral.ai/v1/models",
    headers: (key) => ({ Authorization: `Bearer ${key}` }),
    parse: (body) =>
      asArray(body, "data")
        .map((row) => ({ id: readString(row, "id") ?? "" }))
        .filter((m) => m.id),
    isChatModel: looksLikeChatModel,
  },
  cerebras: {
    url: () => "https://api.cerebras.ai/v1/models",
    headers: (key) => ({ Authorization: `Bearer ${key}` }),
    parse: (body) =>
      asArray(body, "data")
        .map((row) => ({ id: readString(row, "id") ?? "" }))
        .filter((m) => m.id),
    isChatModel: looksLikeChatModel,
  },
  together: {
    url: () => "https://api.together.xyz/v1/models",
    headers: (key) => ({ Authorization: `Bearer ${key}` }),
    // Together has historically returned a bare array as well as {data:[]};
    // accept either so a shape change on their side does not blank the group.
    parse: (body) => {
      const rows = Array.isArray(body) ? (body as unknown[]) : asArray(body, "data")
      return rows.map((row) => ({ id: readString(row, "id") ?? "" })).filter((m) => m.id)
    },
    isChatModel: looksLikeChatModel,
  },
  deepinfra: {
    url: () => "https://api.deepinfra.com/v1/openai/models",
    headers: (key) => ({ Authorization: `Bearer ${key}` }),
    parse: (body) =>
      asArray(body, "data")
        .map((row) => ({ id: readString(row, "id") ?? "" }))
        .filter((m) => m.id),
    isChatModel: looksLikeChatModel,
  },
}

const CATALOG_FETCH_TIMEOUT_MS = 10_000

/** Keep the picker usable when a provider lists hundreds of models. */
const MAX_MODELS_PER_PROVIDER = 200

/**
 * Fetch one provider's model list with the given key. Throws on any non-OK
 * response so the caller can attach the failure to that group alone, one dead
 * provider must never blank the whole picker.
 */
export async function fetchProviderModels(
  provider: ProviderId,
  apiKey: string
): Promise<CatalogModel[]> {
  const source = CATALOG_SOURCES[provider]

  if (source.verifyUrl) {
    const verify = await fetch(source.verifyUrl(apiKey), {
      ...(source.headers ? { headers: source.headers(apiKey) } : {}),
      signal: AbortSignal.timeout(CATALOG_FETCH_TIMEOUT_MS),
    })
    if (!verify.ok) {
      throw new Error(`${PROVIDER_LABELS[provider]} rejected the saved API key (${verify.status})`)
    }
  }

  const response = await fetch(source.url(apiKey), {
    ...(source.headers ? { headers: source.headers(apiKey) } : {}),
    signal: AbortSignal.timeout(CATALOG_FETCH_TIMEOUT_MS),
  })
  if (!response.ok) {
    throw new Error(`${PROVIDER_LABELS[provider]} model list returned ${response.status}`)
  }
  const body = await response.json()
  const seen = new Set<string>()
  return source
    .parse(body)
    .filter((m) => source.isChatModel(m.id))
    .filter((m) => (seen.has(m.id) ? false : (seen.add(m.id), true)))
    .map((m) => ({ value: qualifyModel(provider, m.id), label: m.label ?? m.id }))
    .sort((a, b) => a.label.localeCompare(b.label))
    .slice(0, MAX_MODELS_PER_PROVIDER)
}

// ---------------------------------------------------------------------------
// Per-user catalog, cached
// ---------------------------------------------------------------------------

const CATALOG_TTL_MS = 10 * 60 * 1000

interface CacheEntry {
  expires: number
  groups: CatalogGroup[]
}

/**
 * Cache of provider fetches, keyed by user AND a fingerprint of their saved
 * credentials.
 *
 * Two things went wrong with the obvious version (a Map keyed on userId, wiped
 * by an invalidate() call from saveApiKey):
 *
 *  1. Next bundles server actions and route handlers separately, so the Map the
 *     action cleared was not the Map /api/models read. Verified in dev: after
 *     saving a key, /api/models still answered in 40ms from a cache the action
 *     believed it had just invalidated.
 *  2. Even with that fixed, serverless instances do not share process memory, so
 *     on Vercel an invalidate() only ever clears the one instance that handled
 *     the write. Every other instance would keep serving the pre-key catalog
 *     until its TTL expired.
 *
 * Keying on the credential fingerprint removes the need to invalidate at all: a
 * new, rotated or deleted key changes the fingerprint, so every instance misses
 * and refetches on its next read. The TTL now only bounds staleness of the
 * PROVIDER's own model list, which is the only thing it was ever good for.
 *
 * Held on globalThis so it survives dev hot-reload and is shared by every bundle
 * in the process.
 */
const cacheStore = globalThis as typeof globalThis & {
  __m9ModelCatalogCache?: Map<string, CacheEntry>
}
const catalogCache: Map<string, CacheEntry> = (cacheStore.__m9ModelCatalogCache ??= new Map())

/** Test seam. */
export function __clearModelCatalogCache(): void {
  catalogCache.clear()
}

interface HeldCredentials {
  keys: Map<ProviderId, string>
  /** Changes whenever the tenant's saved keys change. Never contains key material. */
  fingerprint: string
}

async function loadHeldProviders(userId: string): Promise<HeldCredentials> {
  const rows = await withUserScope(userId, (tx) =>
    tx
      .select({
        provider: encryptedCredentials.provider,
        encryptedKey: encryptedCredentials.encryptedKey,
        updatedAt: encryptedCredentials.updatedAt,
      })
      .from(encryptedCredentials)
      .where(eq(encryptedCredentials.userId, userId))
  )

  const keys = new Map<ProviderId, string>()
  for (const row of rows) {
    if (!(PROVIDER_IDS as readonly string[]).includes(row.provider)) continue
    try {
      keys.set(row.provider as ProviderId, decryptApiKey(row.encryptedKey))
    } catch {
      // A key we cannot decrypt is a key we cannot list models with. Skip the
      // provider rather than failing the whole catalog; testConnection already
      // surfaces "Key decryption failed. Re-enter your API key." in Settings.
    }
  }

  const fingerprint = rows
    .map((r) => `${r.provider}@${r.updatedAt instanceof Date ? r.updatedAt.getTime() : r.updatedAt}`)
    .sort()
    .join("|")

  return { keys, fingerprint }
}

/**
 * The tenant's model catalog: one group per provider they hold a usable key
 * for, populated from that provider's own model-list endpoint.
 */
export async function getUserModelCatalog(userId: string): Promise<CatalogGroup[]> {
  const held = await loadHeldProviders(userId)
  const cacheKey = `${userId}::${held.fingerprint}`

  const cached = catalogCache.get(cacheKey)
  if (cached && cached.expires > Date.now()) return cached.groups

  const providers = PROVIDER_IDS.filter(
    (p) => held.keys.has(p) || ALWAYS_AVAILABLE_PROVIDERS.includes(p)
  )

  const groups = await Promise.all(
    providers.map(async (provider): Promise<CatalogGroup> => {
      const key = held.keys.get(provider)
      if (!key) {
        return {
          provider,
          label: PROVIDER_LABELS[provider],
          models: [],
          error: "No API key saved.",
        }
      }
      try {
        return {
          provider,
          label: PROVIDER_LABELS[provider],
          models: await fetchProviderModels(provider, key),
        }
      } catch (error) {
        return {
          provider,
          label: PROVIDER_LABELS[provider],
          models: [],
          error: error instanceof Error ? error.message : "Could not load models.",
        }
      }
    })
  )

  // Only cache when at least one group came back populated: caching a
  // transient all-failed result would leave the picker empty for the full TTL.
  if (groups.some((g) => g.models.length > 0)) {
    // Entries for this user under a previous fingerprint are dead weight.
    for (const existing of catalogCache.keys()) {
      if (existing.startsWith(`${userId}::`) && existing !== cacheKey) catalogCache.delete(existing)
    }
    catalogCache.set(cacheKey, { expires: Date.now() + CATALOG_TTL_MS, groups })
  }
  return groups
}

/** Every qualified model value the tenant may legitimately select. */
export async function getAllowedModelValues(userId: string): Promise<Set<string>> {
  const groups = await getUserModelCatalog(userId)
  return new Set(groups.flatMap((g) => g.models.map((m) => m.value)))
}
