"use server"
import { getSessionUserId } from "@/lib/auth"
import { db } from "@/lib/db"
import { withUserScope } from "@/lib/db/scoped"
import { encryptedCredentials, users } from "@/lib/db/schema"
import { encryptApiKey, decryptApiKey, maskApiKey } from "@/lib/crypto"
import { eq, and } from "drizzle-orm"
import { getAllowedModelValues } from "@/lib/models/catalog"

const SUPPORTED_PROVIDERS = [
  "anthropic", "openai", "gemini", "openrouter",
  "huggingface", "groq", "mistral", "cerebras", "together", "deepinfra",
  "nvidia", "firecrawl",
] as const
type Provider = (typeof SUPPORTED_PROVIDERS)[number]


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

  // No cache invalidation needed: getUserModelCatalog keys its cache on a
  // fingerprint of the tenant's credential rows, so this write is picked up by
  // every instance on its next read. See src/lib/models/catalog.ts.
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
    // NOT /v1/models: that endpoint is public and returns 200 for any key
    // (verified 2026-09-02), so the key test could never fail. /v1/key is
    // authenticated and 401s on a bad key.
    url: () => "https://openrouter.ai/api/v1/key",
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
  // Groq/Mistral/Cerebras/Together/DeepInfra reject a bad key on /models, so
  // the model list itself validates the key (verified 2026-09-02). Hugging
  // Face's /v1/models is public, so its key test hits the authenticated
  // whoami-v2 instead, or any string would pass.
  huggingface: {
    name: "Hugging Face",
    url: () => "https://huggingface.co/api/whoami-v2",
    headers: (key) => ({ Authorization: `Bearer ${key}` }),
    invalidStatuses: [401],
  },
  groq: {
    name: "Groq",
    url: () => "https://api.groq.com/openai/v1/models",
    headers: (key) => ({ Authorization: `Bearer ${key}` }),
    invalidStatuses: [401],
  },
  mistral: {
    name: "Mistral AI",
    url: () => "https://api.mistral.ai/v1/models",
    headers: (key) => ({ Authorization: `Bearer ${key}` }),
    invalidStatuses: [401],
  },
  cerebras: {
    name: "Cerebras",
    url: () => "https://api.cerebras.ai/v1/models",
    headers: (key) => ({ Authorization: `Bearer ${key}` }),
    invalidStatuses: [401, 403],
  },
  together: {
    name: "Together AI",
    url: () => "https://api.together.xyz/v1/models",
    headers: (key) => ({ Authorization: `Bearer ${key}` }),
    invalidStatuses: [401],
  },
  deepinfra: {
    name: "DeepInfra",
    url: () => "https://api.deepinfra.com/v1/openai/models",
    headers: (key) => ({ Authorization: `Bearer ${key}` }),
    invalidStatuses: [401],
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
 *
 * Validated against the tenant's LIVE catalog (the providers they hold keys
 * for, and the models those providers currently serve) rather than a static
 * allow-list. The static list was wrong in both directions: it went stale when
 * a provider retired a model, and it accepted models the tenant had no key to
 * run. See src/lib/models/catalog.ts.
 */
export async function saveDefaultModel(model: string) {
  const userId = await getSessionUserId()

  const allowed = await getAllowedModelValues(userId)
  if (!allowed.has(model)) {
    throw new Error(
      `Model not available for your saved API keys: ${model}. Add or update the provider key in Settings.`
    )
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

  // Empty string, not a constant: the settings picker shows a placeholder and
  // execution resolves from the live catalog. Returning DEFAULT_MODEL here put a
  // retired NIM id in front of every tenant who had never chosen one.
  return user?.defaultModel ?? ""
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
