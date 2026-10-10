/**
 * Unified LLM gateway for Modular9 workflows.
 * 
 * Uses direct fetch for NVIDIA to ensure maximum precision and endpoint compatibility.
 */

import { streamText, generateText, Output, jsonSchema, NoObjectGeneratedError } from "ai"
import { createOpenAI } from "@ai-sdk/openai"
import { createAnthropic } from "@ai-sdk/anthropic"
import { eq, and } from "drizzle-orm"
import { decryptApiKey } from "@/lib/crypto"
import { withUserScope } from "@/lib/db/scoped"
import { encryptedCredentials } from "@/lib/db/schema"
import { MissingCredentialError, CredentialDecryptionError } from "./errors"
import { parseModelRef, type ProviderId } from "@/lib/models/providers"

// ---------------------------------------------------------------------------
// Provider inference
// ---------------------------------------------------------------------------

/**
 * Resolve a stored model value to its provider.
 *
 * Prefers the explicit `<provider>:<model>` qualifier written by the live
 * catalog; falls back to the legacy prefix heuristic for bare values saved
 * before the catalog existed. See src/lib/models/providers.ts.
 */
export function inferProvider(model: string): ProviderId {
  return parseModelRef(model).provider
}

/**
 * OpenAI-compatible base URLs for the providers that are not the OpenAI API
 * itself. Both Google and OpenRouter publish a first-party OpenAI-compatible
 * chat-completions surface, so they ride the existing AI SDK path instead of
 * pulling in a provider package each: one code path, one set of error shapes,
 * one place for the abort/usage plumbing to stay correct.
 */
const OPENAI_COMPATIBLE_BASE_URLS: Partial<Record<ProviderId, string>> = {
  gemini: "https://generativelanguage.googleapis.com/v1beta/openai/",
  openrouter: "https://openrouter.ai/api/v1",
  huggingface: "https://router.huggingface.co/v1",
  groq: "https://api.groq.com/openai/v1",
  mistral: "https://api.mistral.ai/v1",
  cerebras: "https://api.cerebras.ai/v1",
  together: "https://api.together.xyz/v1",
  deepinfra: "https://api.deepinfra.com/v1/openai",
}

// ---------------------------------------------------------------------------
// NVIDIA transient-error handling
// ---------------------------------------------------------------------------

// build.nvidia.com keys allow very low concurrency; shared NIM endpoints also
// return 503 ResourceExhausted under load. Cap in-flight NVIDIA requests
// per process and retry transient statuses with exponential backoff.
// Note: the cap is per-process (Next server and the BullMQ worker each get
// their own), which is sufficient to stop parallel fan-outs from slamming
// the key's concurrency limit.
const NVIDIA_MAX_CONCURRENT = 2
const NVIDIA_MAX_ATTEMPTS = 3
const NVIDIA_RETRY_BASE_DELAY_MS = 2000
const RETRYABLE_STATUSES = new Set([429, 502, 503, 504])

class Semaphore {
  private waiters: Array<() => void> = []
  private active = 0
  constructor(private readonly limit: number) {}

  async acquire(): Promise<void> {
    if (this.active < this.limit) {
      this.active++
      return
    }
    // release() hands the slot directly to the next waiter without
    // decrementing, so active stays correct across the handoff.
    await new Promise<void>((resolve) => this.waiters.push(resolve))
  }

  release(): void {
    const next = this.waiters.shift()
    if (next) next()
    else this.active--
  }
}

const nvidiaSemaphore = new Semaphore(NVIDIA_MAX_CONCURRENT)

/**
 * Abortable sleep: rejects with the signal's abort REASON if it fires mid-wait
 * (falling back to a bare AbortError when no reason was provided). Propagating
 * the reason keeps cancellation classification intact through retry backoff:
 * a user cancel must not surface as "Workflow timed out".
 */
function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason ?? new DOMException("Aborted", "AbortError"))
      return
    }
    const onAbort = () => {
      clearTimeout(timer)
      reject(signal?.reason ?? new DOMException("Aborted", "AbortError"))
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort)
      resolve()
    }, ms)
    signal?.addEventListener("abort", onAbort, { once: true })
  })
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface LLMCallParams {
  userId: string
  model: string
  system: string
  prompt: string
  maxOutputTokens?: number
  signal?: AbortSignal
  onChunk?: (textDelta: string) => void
  onFinish?: (usage: { promptTokens: number; completionTokens: number }) => void
  /**
   * JSON Schema the response must satisfy (a node's declared output contract).
   * AI SDK providers generate in schema mode, so the reply is the JSON object
   * itself rather than prose to be parsed. NVIDIA (direct fetch) ignores it,
   * and a provider that rejects schema mode with 400/422 is retried once as
   * plain text; the contract validator still checks the result either way.
   */
  responseSchema?: Record<string, unknown>
}

export interface LLMCallResult {
  text: string
  usage: { promptTokens: number; completionTokens: number }
}

// ---------------------------------------------------------------------------
// Main gateway function
// ---------------------------------------------------------------------------

/** Look up + decrypt the user's provider key; throws typed credential errors. */
async function resolveApiKey(userId: string, provider: string): Promise<string> {
  const credential = await withUserScope(userId, (tx) =>
    tx.query.encryptedCredentials.findFirst({
      where: and(
        eq(encryptedCredentials.userId, userId),
        eq(encryptedCredentials.provider, provider)
      ),
    })
  )
  if (!credential) {
    throw new MissingCredentialError(provider, userId)
  }
  let apiKey: string
  try {
    apiKey = decryptApiKey(credential.encryptedKey)
  } catch {
    throw new CredentialDecryptionError(provider)
  }
  if (!apiKey || typeof apiKey !== "string") {
    throw new CredentialDecryptionError(provider)
  }
  return apiKey
}

// --- NVIDIA SPECIAL HANDLING (Direct Fetch for Precision) ---
// Non-streaming by design: agent logic prefers JSON stability. Bounded retry
// on retryable statuses under the process-wide concurrency semaphore.
/**
 * Attach the active provider and wire model to a thrown error.
 *
 * The AI SDK's APICallError carries `statusCode` but neither field, while the
 * NVIDIA direct-fetch path has always stamped both. error-normalizer reads
 * `provider` and `model` off the error instead of sniffing the message text, so
 * without this stamp every non-NVIDIA "model not found" message rendered an
 * empty `{model}` slot: it named the provider but never the model that failed.
 *
 * Additive only — never overwrite a field the thrower already set, never
 * reshape the error.
 */
function stampProviderContext(error: unknown, provider: ProviderId, model: string): void {
  if (!error || typeof error !== "object") return
  if (!("provider" in error)) (error as { provider?: string }).provider = provider
  if (!("model" in error)) (error as { model?: string }).model = model
}

async function callNvidia(
  apiKey: string,
  { model, system, prompt, maxOutputTokens, signal, onFinish }: {
    model: string
    system: string
    prompt: string
    maxOutputTokens: number
    signal?: AbortSignal
    onFinish?: LLMCallParams["onFinish"]
  },
): Promise<LLMCallResult> {
  console.log(`[LLMGateway] Direct call to NVIDIA NIM for ${model}`)

  await nvidiaSemaphore.acquire()
  try {
    for (let attempt = 1; attempt <= NVIDIA_MAX_ATTEMPTS; attempt++) {
      const response = await fetch("https://integrate.api.nvidia.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: model,
          messages: [
            { role: "system", content: system },
            { role: "user", content: prompt },
          ],
          max_tokens: maxOutputTokens,
          temperature: 0.1,
          stream: false, // Agent logic prefers non-streaming for JSON stability
        }),
        signal,
      })

      if (!response.ok) {
        const errorText = await response.text()
        if (RETRYABLE_STATUSES.has(response.status) && attempt < NVIDIA_MAX_ATTEMPTS) {
          const delay = NVIDIA_RETRY_BASE_DELAY_MS * 2 ** (attempt - 1)
          console.warn(
            `[LLMGateway] NVIDIA ${response.status} (attempt ${attempt}/${NVIDIA_MAX_ATTEMPTS}), retrying in ${delay}ms`
          )
          await sleep(delay, signal)
          continue
        }
        console.error("[LLMGateway] NVIDIA API Error:", errorText)
        const err = new Error(`NVIDIA API Error (${response.status}): ${errorText}`) as Error & { status: number; provider: string; model: string }
        err.status = response.status
        err.provider = "nvidia"
        err.model = model
        throw err
      }

      const data = await response.json()
      const text = data.choices?.[0]?.message?.content || ""
      const usage = {
        promptTokens: data.usage?.prompt_tokens || 0,
        completionTokens: data.usage?.completion_tokens || 0,
      }

      onFinish?.(usage)
      return { text, usage }
    }
    // Unreachable: the loop always returns or throws on the final attempt
    throw new Error("NVIDIA retry loop exited unexpectedly")
  } catch (error) {
    console.error("[LLMGateway] NVIDIA Fetch Error:", error)
    throw error
  } finally {
    nvidiaSemaphore.release()
  }
}

export async function callLLM({
  userId,
  model,
  system,
  prompt,
  maxOutputTokens = 4096,
  signal,
  onChunk,
  onFinish,
  responseSchema,
}: LLMCallParams): Promise<LLMCallResult> {
  // `model` may be qualified ("openrouter:anthropic/claude-sonnet-4.6"); the
  // provider comes from the qualifier and `wireModel` is what goes on the wire.
  const { provider, model: wireModel } = parseModelRef(model)
  const apiKey = await resolveApiKey(userId, provider)

  if (provider === "nvidia") {
    return callNvidia(apiKey, { model: wireModel, system, prompt, maxOutputTokens, signal, onFinish })
  }

  // --- STANDARD PROVIDERS (AI SDK) ---
  let modelInstance
  if (provider === "anthropic") {
    modelInstance = createAnthropic({ apiKey })(wireModel)
  } else {
    const baseURL = OPENAI_COMPATIBLE_BASE_URLS[provider]
    modelInstance = createOpenAI(baseURL ? { apiKey, baseURL } : { apiKey })(wireModel)
  }

  const call = { model: modelInstance, system, prompt, maxOutputTokens, signal, onChunk, onFinish }

  // See stampProviderContext: the AI SDK's APICallError carries statusCode but
  // neither provider nor model, and the normalizer reads both off the error.
  try {
    if (!responseSchema) return await runAiSdk(call, undefined)
    try {
      return await runAiSdk(call, responseSchema)
    } catch (error) {
      if (!isSchemaModeRejection(error)) throw error
      console.warn(
        `[LLMGateway] ${provider}:${wireModel} rejected schema mode (status ${getStatus(error)}), retrying as plain text`
      )
      return await runAiSdk(call, undefined)
    }
  } catch (error) {
    stampProviderContext(error, provider, wireModel)
    throw error
  }
}

type AiSdkCall = {
  model: Parameters<typeof generateText>[0]["model"]
  system: string
  prompt: string
  maxOutputTokens: number
  signal?: AbortSignal
  onChunk?: LLMCallParams["onChunk"]
  onFinish?: LLMCallParams["onFinish"]
}

function getStatus(error: unknown): number | undefined {
  const e = error as { statusCode?: unknown; status?: unknown }
  const status = e?.statusCode ?? e?.status
  return typeof status === "number" ? status : undefined
}

/**
 * A provider or model that does not support schema mode answers 400 (bad
 * request) or 422 (unprocessable). Classified by status, never by body text.
 */
function isSchemaModeRejection(error: unknown): boolean {
  const status = getStatus(error)
  return status === 400 || status === 422
}

async function runAiSdk(
  call: AiSdkCall,
  responseSchema: Record<string, unknown> | undefined,
): Promise<LLMCallResult> {
  const output = responseSchema ? Output.object({ schema: jsonSchema(responseSchema) }) : undefined
  return call.onChunk ? runStreaming(call, output) : runGenerate(call, output)
}

type OutputSpec = ReturnType<typeof Output.object>

/**
 * The OpenAI provider (which also carries every OpenAI-compatible provider
 * here) defaults to strict JSON Schema, and strict mode rejects any schema
 * with an optional property. Contracts routinely declare optional fields, so
 * strict mode would turn most schema calls into a 400 and a plain-text retry.
 * Non-strict schema mode still constrains the reply; the contract validator
 * remains the judge. Ignored by Anthropic.
 */
const SCHEMA_PROVIDER_OPTIONS = { openai: { strictJsonSchema: false } }

function toUsage(u: { inputTokens?: number; outputTokens?: number } | undefined) {
  return { promptTokens: u?.inputTokens ?? 0, completionTokens: u?.outputTokens ?? 0 }
}

async function runStreaming(
  { model, system, prompt, maxOutputTokens, signal, onChunk, onFinish }: AiSdkCall,
  output: OutputSpec | undefined,
): Promise<LLMCallResult> {
  const result = streamText({
    model,
    system,
    prompt,
    maxOutputTokens,
    abortSignal: signal,
    ...(output ? { output, providerOptions: SCHEMA_PROVIDER_OPTIONS } : {}),
    onChunk: ({ chunk }) => {
      if (chunk.type === "text-delta") {
        // AI SDK renamed this field between majors; both shapes reach here.
        const part = chunk as { text?: string; textDelta?: string }
        const delta = part.text || part.textDelta
        if (delta) onChunk?.(delta)
      }
    },
    onFinish: ({ totalUsage }) => {
      onFinish?.(toUsage(totalUsage))
    },
  })

  const [text, usage] = await Promise.all([result.text, result.usage])
  return { text, usage: toUsage(usage) }
}

async function runGenerate(
  { model, system, prompt, maxOutputTokens, signal, onFinish }: AiSdkCall,
  output: OutputSpec | undefined,
): Promise<LLMCallResult> {
  try {
    const result = await generateText({
      model,
      system,
      prompt,
      maxOutputTokens,
      abortSignal: signal,
      ...(output ? { output, providerOptions: SCHEMA_PROVIDER_OPTIONS } : {}),
    })
    const usage = toUsage(result.usage)
    onFinish?.(usage)
    return { text: result.text, usage }
  } catch (error) {
    // generateText parses schema output eagerly and throws when the reply is
    // not valid against the schema. Return the raw text instead, so the
    // contract validator and quality gates judge it exactly as before.
    if (output && NoObjectGeneratedError.isInstance(error) && typeof error.text === "string") {
      const usage = toUsage(error.usage)
      onFinish?.(usage)
      return { text: error.text, usage }
    }
    throw error
  }
}
