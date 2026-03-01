/**
 * Unified LLM gateway for Vulpin workflows.
 *
 * Resolves BYOK credentials server-side per user+provider, creates a fresh
 * provider instance per call (EXEC-05 isolation), and streams text via
 * Vercel AI SDK streamText with chunk and finish callbacks.
 *
 * SERVER-SIDE ONLY — never import from client components.
 */

import { streamText } from "ai"
import { createOpenAI } from "@ai-sdk/openai"
import { createAnthropic } from "@ai-sdk/anthropic"
import { eq, and } from "drizzle-orm"
import { decryptApiKey } from "@/lib/crypto"
import { db } from "@/lib/db"
import { encryptedCredentials } from "@/lib/db/schema"

// ---------------------------------------------------------------------------
// Provider inference
// ---------------------------------------------------------------------------

/**
 * Infers the LLM provider from a model string.
 * Defaults to OpenAI for unrecognised models (future extensibility).
 */
export function inferProvider(model: string): "openai" | "anthropic" | "nvidia" {
  if (model.startsWith("claude")) return "anthropic"
  if (
    model.startsWith("gpt") ||
    model.startsWith("o1") ||
    model.startsWith("o3")
  )
    return "openai"
  if (
    model.startsWith("nvidia/") ||
    model.startsWith("deepseek") ||
    model.startsWith("meta/") ||
    model.startsWith("mistralai/") ||
    model.startsWith("qwen/")
  )
    return "nvidia"
  // Default to OpenAI for unknown models
  return "openai"
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface LLMCallParams {
  userId: string
  model: string
  system: string // skill content as system prompt
  prompt: string // input from previous node or user
  maxOutputTokens?: number
  signal?: AbortSignal
  onChunk?: (textDelta: string) => void
  onFinish?: (usage: { promptTokens: number; completionTokens: number }) => void
}

export interface LLMCallResult {
  text: string
  usage: { promptTokens: number; completionTokens: number }
}

// ---------------------------------------------------------------------------
// Credential resolution (server-side only)
// ---------------------------------------------------------------------------

async function resolveCredential(userId: string, provider: "openai" | "anthropic" | "nvidia") {
  const credential = await db.query.encryptedCredentials.findFirst({
    where: and(
      eq(encryptedCredentials.userId, userId),
      eq(encryptedCredentials.provider, provider)
    ),
  })

  if (!credential) {
    throw new Error(
      `No ${provider} API key found. Add one in Settings.`
    )
  }

  return credential
}

// ---------------------------------------------------------------------------
// Main gateway function
// ---------------------------------------------------------------------------

/**
 * Calls an LLM via the Vercel AI SDK with BYOK key resolution and streaming.
 *
 * - Infers provider from model string (gpt-* → OpenAI, claude-* → Anthropic)
 * - Resolves and decrypts the BYOK credential for the user+provider server-side
 * - Creates a fresh provider instance per call — no shared state (EXEC-05)
 * - Streams text deltas via onChunk callback
 * - Reports token usage via onFinish callback
 * - Propagates AbortSignal for cancellation support
 */
export async function callLLM({
  userId,
  model,
  system,
  prompt,
  maxOutputTokens,
  signal,
  onChunk,
  onFinish,
}: LLMCallParams): Promise<LLMCallResult> {
  // Step 1: Infer provider from model string
  const provider = inferProvider(model)

  // Step 2: Resolve BYOK credential for this user+provider (server-side)
  const credential = await resolveCredential(userId, provider)
  const apiKey = decryptApiKey(credential.encryptedKey)

  // Step 3: Create a FRESH provider instance per call — never cache (EXEC-05)
  let modelInstance
  if (provider === "nvidia") {
    // NVIDIA NIM is OpenAI-compatible but only supports /chat/completions.
    // The default callable uses the Responses API (/responses) in AI SDK v6,
    // so we must use .chat() explicitly to hit /chat/completions instead.
    modelInstance = createOpenAI({
      apiKey,
      baseURL: "https://integrate.api.nvidia.com/v1",
    }).chat(model)
  } else if (provider === "anthropic") {
    modelInstance = createAnthropic({ apiKey })(model)
  } else {
    modelInstance = createOpenAI({ apiKey })(model)
  }

  // Step 4: Call streamText with chunk and finish callbacks
  const result = streamText({
    model: modelInstance,
    system,
    prompt,
    maxOutputTokens,
    abortSignal: signal,
    onChunk: ({ chunk }) => {
      if (chunk.type === "text-delta") {
        // AI SDK v6: text-delta chunk uses `text` field (not `textDelta`)
        onChunk?.(chunk.text)
      }
    },
    onFinish: ({ totalUsage }) => {
      onFinish?.({
        promptTokens: totalUsage.inputTokens ?? 0,
        completionTokens: totalUsage.outputTokens ?? 0,
      })
    },
  })

  // Step 5: Await the full text and usage (auto-consumes the stream)
  const [text, usage] = await Promise.all([result.text, result.usage])

  // Step 6: Return normalised result with plan-compatible token field names
  return {
    text,
    usage: {
      promptTokens: usage.inputTokens ?? 0,
      completionTokens: usage.outputTokens ?? 0,
    },
  }
}
