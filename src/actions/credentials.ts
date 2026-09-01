"use server"
import { getSessionUserId } from "@/lib/auth"
import { db } from "@/lib/db"
import { withUserScope } from "@/lib/db/scoped"
import { encryptedCredentials, users } from "@/lib/db/schema"
import { encryptApiKey, decryptApiKey, maskApiKey } from "@/lib/crypto"
import { eq, and } from "drizzle-orm"
import { DEFAULT_MODEL, ANTHROPIC_MODELS } from "@/lib/execution/default-model"

const SUPPORTED_PROVIDERS = ["openai", "anthropic", "gemini", "openrouter", "nvidia", "firecrawl"] as const
type Provider = (typeof SUPPORTED_PROVIDERS)[number]

// Anthropic entries derive from the SSOT (default-model.ts) so retiring a model
// is a one-line change there, never a hardcode to chase across files.
// All other groups mirror the DefaultModelSelector groups exactly so the
// allowed-model set can never drift from what the UI presents.
const SUPPORTED_MODELS: ReadonlySet<string> = new Set([
  // NVIDIA NIM (free tier — always available)
  "nvidia/llama-3.3-nemotron-super-49b-v1",
  "nvidia/llama-3.1-nemotron-ultra-253b-v1",
  "meta/llama-4-maverick-17b-128e-instruct",
  "meta/llama-4-scout-17b-16e-instruct",
  "meta/llama-3.3-70b-instruct",
  "deepseek-ai/deepseek-v3.2",
  "mistralai/mistral-large-2-instruct",
  "qwen/qwen3.5-122b-a10b",
  "qwen/qwq-32b",
  // OpenAI
  "gpt-4o-mini",
  "gpt-4o",
  // Anthropic (SSOT)
  ...ANTHROPIC_MODELS.map((m) => m.value),
  // Google Gemini
  "gemini-2.5-pro",
  "gemini-2.5-flash",
  "gemini-2.0-flash",
  "gemini-1.5-pro",
  // OpenRouter
  "openrouter/auto",
])

/**
 * Save or update an API key for a provider. Encrypts before storage.
 * Returns masked key for immediate display — never returns plaintext.
 */
export async function saveApiKey(provider: string, rawKey: string) {
  const userId = await getSessionUserId()

  if (!SUPPORTED_PROVIDERS.includes(provider as Provider)) {
    throw new Error(`Unsupported provider: ${provider}`)
  }

  const trimmedKey = rawKey.trim()
  if (!trimmedKey) throw new Error("API key cannot be empty")

  const encrypted = encryptApiKey(trimmedKey)
  const masked = maskApiKey(trimmedKey)

  await withUserScope(userId, (tx) =>
    tx
      .insert(encryptedCredentials)
      .values({
        userId,
        provider,
        encryptedKey: encrypted,
        maskedKey: masked,
      })
      .onConflictDoUpdate({
        target: [encryptedCredentials.userId, encryptedCredentials.provider],
        set: {
          encryptedKey: encrypted,
          maskedKey: masked,
          updatedAt: new Date(),
        },
      })
  )

  return { maskedKey: masked }
}

/**
 * Returns saved API keys for the current user — masked keys only.
 * NEVER returns encryptedKey or decrypted plaintext.
 */
export async function getApiKeys() {
  const userId = await getSessionUserId()

  return withUserScope(userId, (tx) =>
    tx
      .select({
        id: encryptedCredentials.id,
        provider: encryptedCredentials.provider,
        maskedKey: encryptedCredentials.maskedKey,
        updatedAt: encryptedCredentials.updatedAt,
      })
      .from(encryptedCredentials)
      .where(eq(encryptedCredentials.userId, userId))
  )
}

/**
 * Delete a saved API key for a provider.
 */
export async function deleteApiKey(provider: string) {
  const userId = await getSessionUserId()

  await withUserScope(userId, (tx) =>
    tx
      .delete(encryptedCredentials)
      .where(
        and(
          eq(encryptedCredentials.userId, userId),
          eq(encryptedCredentials.provider, provider)
        )
      )
  )
}

// Model-list (or equivalent no-op) endpoints per provider: status-classified,
// never model-pinned, so probes cannot go stale when a model retires (see the
// anthropic note in git history). Gemini keys ride the query string by design.
const PROVIDER_PROBES: Record<
  string,
  {
    name: string
    url: (key: string) => string
    headers?: (key: string) => Record<string, string>
    invalidStatuses: number[]
  }
> = {
  openai: {
    name: "OpenAI",
    url: () => "https://api.openai.com/v1/models",
    headers: (key) => ({ Authorization: `Bearer ${key}` }),
    invalidStatuses: [401],
  },
  anthropic: {
    name: "Anthropic",
    url: () => "https://api.anthropic.com/v1/models",
    headers: (key) => ({ "x-api-key": key, "anthropic-version": "2023-06-01" }),
    invalidStatuses: [401],
  },
  gemini: {
    name: "Gemini",
    url: (key) => `https://generativelanguage.googleapis.com/v1beta/models?key=${key}`,
    invalidStatuses: [400, 403],
  },
  openrouter: {
    name: "OpenRouter",
    url: () => "https://openrouter.ai/api/v1/models",
    headers: (key) => ({ Authorization: `Bearer ${key}` }),
    invalidStatuses: [401],
  },
  nvidia: {
    name: "Nvidia NIM",
    url: () => "https://integrate.api.nvidia.com/v1/models",
    headers: (key) => ({ Authorization: `Bearer ${key}` }),
    invalidStatuses: [401],
  },
  firecrawl: {
    name: "Firecrawl",
    url: () => "https://api.firecrawl.dev/v1/team/credit-usage",
    headers: (key) => ({ Authorization: `Bearer ${key}` }),
    invalidStatuses: [401, 403],
  },
}

/**
 * Test whether a saved API key is valid by making a minimal API call.
 * Decrypts server-side, makes test call, returns success/error — never returns plaintext to caller.
 */
export async function testConnection(
  provider: string
): Promise<{ success: boolean; message: string }> {
  const userId = await getSessionUserId()

  // DB read only — decrypt + the external probe fetch happen outside the
  // scope so a slow/timed-out provider never holds a pooled connection open.
  const credential = await withUserScope(userId, async (tx) => {
    const [row] = await tx
      .select({
        encryptedKey: encryptedCredentials.encryptedKey,
      })
      .from(encryptedCredentials)
      .where(
        and(
          eq(encryptedCredentials.userId, userId),
          eq(encryptedCredentials.provider, provider)
        )
      )
      .limit(1)
    return row
  })

  if (!credential) {
    return { success: false, message: "No API key saved for this provider." }
  }

  let plaintext: string
  try {
    plaintext = decryptApiKey(credential.encryptedKey)
  } catch {
    return { success: false, message: "Key decryption failed. Re-enter your API key." }
  }

  const probe = PROVIDER_PROBES[provider]
  if (!probe) {
    return { success: false, message: `Unknown provider: ${provider}` }
  }
  try {
    const response = await fetch(probe.url(plaintext), {
      ...(probe.headers ? { headers: probe.headers(plaintext) } : {}),
      signal: AbortSignal.timeout(10000),
    })
    if (probe.invalidStatuses.includes(response.status)) {
      return { success: false, message: "Invalid API key." }
    }
    if (response.ok) return { success: true, message: `${probe.name} connection successful.` }
    return { success: false, message: `${probe.name} returned ${response.status}.` }
  } catch {
    return { success: false, message: "Connection test timed out. Check network or try again." }
  }
}

/**
 * Save the user's default LLM model preference.
 * Phase 1 uses a hardcoded list; Phase 3 will formalize supported models.
 */
export async function saveDefaultModel(model: string) {
  const userId = await getSessionUserId()

  if (!SUPPORTED_MODELS.has(model)) {
    throw new Error(`Unsupported model: ${model}`)
  }

  await db
    .update(users)
    .set({ defaultModel: model, updatedAt: new Date() })
    .where(eq(users.id, userId))
}

/**
 * Get the user's saved default model preference.
 */
export async function getDefaultModel(): Promise<string> {
  const userId = await getSessionUserId()

  const [user] = await db
    .select({ defaultModel: users.defaultModel })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1)

  return user?.defaultModel ?? DEFAULT_MODEL
}

// ---------------------------------------------------------------------------
// Jurisdiction
// ---------------------------------------------------------------------------

/**
 * Save the user's operating jurisdiction (ISO 3166-1 alpha-2 code or free text).
 * Null clears the jurisdiction.
 */
export async function saveJurisdiction(jurisdiction: string | null) {
  const userId = await getSessionUserId()
  await db
    .update(users)
    .set({ jurisdiction: jurisdiction || null, updatedAt: new Date() })
    .where(eq(users.id, userId))
}

/**
 * Get the user's saved jurisdiction preference.
 */
export async function getJurisdiction(): Promise<string | null> {
  const userId = await getSessionUserId()
  const [user] = await db
    .select({ jurisdiction: users.jurisdiction })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1)
  return user?.jurisdiction ?? null
}
