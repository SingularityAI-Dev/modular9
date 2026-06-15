/**
 * Utility-tier LLM call with provider fallback.
 *
 * Utility calls (workflow summarizer, improve-prompt) are routed FREE-FIRST,
 * so an NVIDIA-key holder hits the shared NIM endpoint, which 503s under
 * capacity saturation (project_nvidia_503_capacity). A single-pick model meant
 * one NIM flake silently NULLed the whole result. This runner walks the user's
 * HELD providers in order (the chain from pickUtilityModelChain): on a
 * retry-worthy failure or an unusable credential it advances to the next
 * provider; on a deterministic client error it rethrows so a real bug surfaces.
 *
 * Failure classification is by HTTP STATUS, never response-body text (per
 * CLAUDE.md error-handling policy). The gateway already retries NIM internally
 * for 429/502/503/504 (NVIDIA_MAX_ATTEMPTS); this is the cross-PROVIDER layer
 * above that, reached only once a provider has exhausted its own retries.
 */

import { callLLM, type LLMCallResult } from "@/lib/execution/llm-gateway"

export interface UtilityLLMArgs {
  userId: string
  /** Ordered fallback chain, free-first (see pickUtilityModelChain). Must be non-empty. */
  models: string[]
  system: string
  prompt: string
  maxOutputTokens?: number
  signal?: AbortSignal
  /** Optional context for the fallback log line (e.g. "summarizer runId=abc"). */
  logLabel?: string
}

function getStatus(err: unknown): number | undefined {
  if (err && typeof err === "object") {
    // NVIDIA direct-fetch path sets `status` (llm-gateway.ts); the Vercel AI SDK
    // (OpenAI / Anthropic) throws APICallError, which carries the HTTP status on
    // `statusCode`. Read both so deterministic 4xx from any provider is honored.
    const e = err as { status?: unknown; statusCode?: unknown }
    if (typeof e.status === "number") return e.status
    if (typeof e.statusCode === "number") return e.statusCode
  }
  return undefined
}

function getName(err: unknown): string {
  return err && typeof err === "object" && typeof (err as { name?: unknown }).name === "string"
    ? (err as { name: string }).name
    : "UnknownError"
}

/**
 * Should the chain advance to the next provider on this error?
 *  - AbortError: NO, stop the chain. Today only user-cancellation produces this
 *    (no call site passes a per-attempt timeout signal). If one ever does, a
 *    provider timeout would also surface as AbortError and should be split out
 *    so it advances as transient instead of halting the chain.
 *  - Missing / undecryptable credential: YES, skip this provider, try the next.
 *  - 429 / 401 / 403 / 5xx: YES (transient saturation, or the provider rejected
 *    the key, so it is unusable for us right now).
 *  - No HTTP status (network error / timeout): YES, treat as transient.
 *  - Any other status (deterministic 4xx: 400 / 402 / 404 ...): NO, rethrow.
 */
export function isRetryableUtilityError(err: unknown): boolean {
  if (getName(err) === "AbortError") return false
  const name = getName(err)
  if (name === "MissingCredentialError" || name === "CredentialDecryptionError") return true
  const status = getStatus(err)
  if (status === undefined) return true
  if (status === 429 || status === 401 || status === 403) return true
  if (status >= 500) return true
  return false
}

function describeError(err: unknown): string {
  const status = getStatus(err)
  return status !== undefined ? `status=${status}` : getName(err)
}

/**
 * Run the utility call against the model chain, advancing on retry-worthy
 * failures. Returns the first success; throws the failure that ended the chain
 * (the last provider's error, or the first non-retryable error). Callers keep
 * their own catch so the existing silent-skip + log line remains the FINAL
 * behavior once every held provider has failed.
 */
export async function callUtilityLLMWithFallback(args: UtilityLLMArgs): Promise<LLMCallResult> {
  const { userId, models, system, prompt, maxOutputTokens, signal, logLabel } = args
  const label = logLabel ? ` ${logLabel}:` : ""

  let lastError: unknown
  for (let i = 0; i < models.length; i++) {
    const model = models[i]!
    try {
      return await callLLM({ userId, model, system, prompt, maxOutputTokens, signal })
    } catch (err) {
      lastError = err
      const hasNext = i < models.length - 1
      if (hasNext && isRetryableUtilityError(err)) {
        console.warn(
          `[utility-llm]${label} ${model} failed (${describeError(err)}), falling back to ${models[i + 1]}`,
        )
        continue
      }
      throw err
    }
  }
  // Unreachable while models is non-empty: the loop returns or throws each iteration.
  throw lastError ?? new Error("[utility-llm] empty model chain")
}
