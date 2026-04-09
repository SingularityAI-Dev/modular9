"use server"
import { getSessionUserId } from "@/lib/auth"
import { db } from "@/lib/db"
import { encryptedCredentials, users } from "@/lib/db/schema"
import { encryptApiKey, decryptApiKey, maskApiKey } from "@/lib/crypto"
import { eq, and } from "drizzle-orm"

const SUPPORTED_PROVIDERS = ["openai", "anthropic", "gemini", "openrouter", "nvidia"] as const
type Provider = (typeof SUPPORTED_PROVIDERS)[number]

const SUPPORTED_MODELS = [
  "gpt-4o-mini",
  "gpt-4o",
  "claude-3-5-haiku-20241022",
  "claude-3-5-sonnet-20241022",
  "gemini-2.0-flash",
  "gemini-1.5-pro",
  "openrouter/auto",
  "deepseek-ai/deepseek-r1",
  "deepseek-ai/deepseek-v3.2",
  "nvidia/llama-3.3-nemotron-super-49b-v1",
  "nvidia/llama-3.1-nemotron-70b-instruct",
  "nvidia/llama-3.1-nemotron-ultra-253b-v1",
  "meta/llama-4-maverick-17b-128e-instruct",
  "meta/llama-4-scout-17b-16e-instruct",
  "meta/llama-3.3-70b-instruct",
  "mistralai/mistral-large-2-instruct",
  "qwen/qwen3.5-122b-a10b",
  "qwen/qwq-32b",
] as const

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

  await db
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

  return { maskedKey: masked }
}

/**
 * Returns saved API keys for the current user — masked keys only.
 * NEVER returns encryptedKey or decrypted plaintext.
 */
export async function getApiKeys() {
  const userId = await getSessionUserId()

  return db
    .select({
      id: encryptedCredentials.id,
      provider: encryptedCredentials.provider,
      maskedKey: encryptedCredentials.maskedKey,
      updatedAt: encryptedCredentials.updatedAt,
    })
    .from(encryptedCredentials)
    .where(eq(encryptedCredentials.userId, userId))
}

/**
 * Delete a saved API key for a provider.
 */
export async function deleteApiKey(provider: string) {
  const userId = await getSessionUserId()

  await db
    .delete(encryptedCredentials)
    .where(
      and(
        eq(encryptedCredentials.userId, userId),
        eq(encryptedCredentials.provider, provider)
      )
    )
}

/**
 * Test whether a saved API key is valid by making a minimal API call.
 * Decrypts server-side, makes test call, returns success/error — never returns plaintext to caller.
 */
export async function testConnection(
  provider: string
): Promise<{ success: boolean; message: string }> {
  const userId = await getSessionUserId()

  const [credential] = await db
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

  if (!credential) {
    return { success: false, message: "No API key saved for this provider." }
  }

  let plaintext: string
  try {
    plaintext = decryptApiKey(credential.encryptedKey)
  } catch {
    return { success: false, message: "Key decryption failed. Re-enter your API key." }
  }

  try {
    if (provider === "openai") {
      const response = await fetch("https://api.openai.com/v1/models", {
        headers: { Authorization: `Bearer ${plaintext}` },
        signal: AbortSignal.timeout(10000),
      })
      if (response.status === 401) return { success: false, message: "Invalid API key." }
      if (!response.ok) return { success: false, message: `OpenAI returned ${response.status}.` }
      return { success: true, message: "OpenAI connection successful." }
    }

    if (provider === "anthropic") {
      const response = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "x-api-key": plaintext,
          "anthropic-version": "2023-06-01",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          model: "claude-3-5-haiku-20241022",
          max_tokens: 1,
          messages: [{ role: "user", content: "Hi" }],
        }),
        signal: AbortSignal.timeout(10000),
      })
      if (response.status === 401) return { success: false, message: "Invalid API key." }
      // 400 with a proper error body means key is valid but request malformed — still a valid key
      if (response.ok || response.status === 400) {
        return { success: true, message: "Anthropic connection successful." }
      }
      return { success: false, message: `Anthropic returned ${response.status}.` }
    }

    if (provider === "gemini") {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${plaintext}`,
        { signal: AbortSignal.timeout(10000) }
      )
      if (response.status === 400 || response.status === 403) return { success: false, message: "Invalid API key." }
      if (response.ok) return { success: true, message: "Gemini connection successful." }
      return { success: false, message: `Gemini returned ${response.status}.` }
    }

    if (provider === "openrouter") {
      const response = await fetch("https://openrouter.ai/api/v1/models", {
        headers: { Authorization: `Bearer ${plaintext}` },
        signal: AbortSignal.timeout(10000),
      })
      if (response.status === 401) return { success: false, message: "Invalid API key." }
      if (response.ok) return { success: true, message: "OpenRouter connection successful." }
      return { success: false, message: `OpenRouter returned ${response.status}.` }
    }

    if (provider === "nvidia") {
      const response = await fetch("https://integrate.api.nvidia.com/v1/models", {
        headers: { Authorization: `Bearer ${plaintext}` },
        signal: AbortSignal.timeout(10000),
      })
      if (response.status === 401) return { success: false, message: "Invalid API key." }
      if (response.ok) return { success: true, message: "Nvidia NIM connection successful." }
      return { success: false, message: `Nvidia returned ${response.status}.` }
    }

    return { success: false, message: `Unknown provider: ${provider}` }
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

  if (!SUPPORTED_MODELS.includes(model as (typeof SUPPORTED_MODELS)[number])) {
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

  const current = user?.defaultModel ?? "nvidia/llama-3.3-nemotron-super-49b-v1"

  // Silent migrations: upgrade users on outdated or broken model defaults.
  // Add each defunct model string here when a previously-valid default is removed.
  const OUTDATED_DEFAULTS = new Set([
    "gpt-4o-mini",
    "meta/llama-3.3-70b-instruct",
    // Briefly used as default; 404s from NVIDIA NIM — revert all users
    "nemotron-3-super-120b-a12b",
    // Removed from NVIDIA NIM catalog
    "nvidia/llama-3.1-nemotron-70b-instruct",
  ])
  if (OUTDATED_DEFAULTS.has(current)) {
    const newDefault = "nvidia/llama-3.3-nemotron-super-49b-v1"
    await db
      .update(users)
      .set({ defaultModel: newDefault, updatedAt: new Date() })
      .where(eq(users.id, userId))
    return newDefault
  }

  return current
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
