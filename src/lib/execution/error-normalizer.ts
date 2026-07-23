/**
 * Provider error normalizer for workflow execution.
 *
 * MNTR-05: Errors display as human-readable messages — never raw API stack traces.
 *
 * Raw LLM provider errors are dangerous to surface:
 * - They can contain API keys in some error payloads
 * - They are always unreadable to end users
 * - They expose internal implementation details
 *
 * This module maps known error patterns to safe, actionable user messages.
 * Errors are classified by HTTP status code — NOT by pattern-matching on
 * response body text. This prevents auth failures (403) from being
 * misdiagnosed as model-not-found errors.
 *
 * The normalizeError function is the ONLY place raw errors should be consumed.
 */

import { TokenLimitExceededError } from "./limits"
import { MissingCredentialError, CredentialDecryptionError } from "./errors"

// ---------------------------------------------------------------------------
// Error field extraction helpers
// ---------------------------------------------------------------------------

/**
 * Extracts the HTTP status code from a provider error if available.
 * The NVIDIA direct-fetch path sets `status`; the Vercel AI SDK (OpenAI /
 * Anthropic) throws APICallError, which carries the HTTP code on `statusCode`.
 * Read both so the status-based branches fire for every provider, not just
 * NVIDIA. Mirrors getStatus in utility-llm.ts.
 */
function getErrorStatus(err: unknown): number | undefined {
  if (err && typeof err === "object") {
    const e = err as { status?: unknown; statusCode?: unknown }
    if (typeof e.status === "number") return e.status
    if (typeof e.statusCode === "number") return e.statusCode
  }
  return undefined
}

/**
 * Extracts the error message string from an unknown error.
 */
function getErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message
  if (typeof err === "string") return err
  return ""
}

/**
 * Extracts the model string from an error object if present.
 */
function getErrorModel(err: unknown): string | undefined {
  if (err && typeof err === "object" && "model" in err) {
    const model = (err as { model: unknown }).model
    if (typeof model === "string") return model
  }
  return undefined
}

/**
 * Detects the LLM provider from an error object.
 */
function detectProvider(err: unknown): "openai" | "anthropic" | "nvidia" | "unknown" {
  if (!err || typeof err !== "object") return "unknown"
  // Check explicit provider field first. llm-gateway stamps `provider` on every
  // LLM error (nvidia/openai/anthropic) at the call boundary; the message-text
  // sniffing below is a vestigial last resort for un-stamped errors.
  if ("provider" in err) {
    const provider = (err as { provider: unknown }).provider
    if (provider === "openai") return "openai"
    if (provider === "anthropic") return "anthropic"
    if (provider === "nvidia") return "nvidia"
  }
  const msg = getErrorMessage(err).toLowerCase()
  if (msg.includes("openai")) return "openai"
  if (msg.includes("anthropic")) return "anthropic"
  if (msg.includes("nvidia")) return "nvidia"
  return "unknown"
}

/**
 * In development, appends raw HTTP status and first 200 chars of provider
 * response body to aid debugging.
 */
function devSuffix(status: number | undefined, err: unknown): string {
  if (process.env.NODE_ENV !== "development") return ""
  const parts: string[] = []
  if (status != null) parts.push(`status=${status}`)
  // Extract body snippet from error message (format: "Provider API Error (NNN): <body>")
  const msg = getErrorMessage(err)
  const match = msg.match(/\(\d+\):\s*(.+)/)
  if (match) parts.push(`body=${match[1].slice(0, 200)}`)
  return parts.length > 0 ? ` [DEV: ${parts.join(", ")}]` : ""
}

// ---------------------------------------------------------------------------
// Main normalizer
// ---------------------------------------------------------------------------

/**
 * Converts a raw error from workflow execution into a safe, human-readable string.
 *
 * Classification priority:
 * 1. Credential errors (MissingCredentialError, CredentialDecryptionError) — pass through
 * 2. TokenLimitExceededError — pass through
 * 3. User cancellation — pass through
 * 4. AbortError — timeout message
 * 5. Infrastructure errors (Redis, DB, Zod) — specific messages
 * 6. HTTP status-based provider errors (401, 403, 404, 429, 5xx) — per-provider messages
 * 7. Network errors — connection error message
 * 8. Unknown — generic retry message
 */
export function normalizeError(err: unknown): string {
  // --- Credential errors: must bubble through with their own messages ---
  if (err instanceof MissingCredentialError) return err.message
  if (err instanceof CredentialDecryptionError) return err.message

  // TokenLimitExceededError messages are already human-readable
  if (err instanceof TokenLimitExceededError) return err.message

  // User-initiated cancellation: must be checked BEFORE generic AbortError.
  // Abort reasons are threaded end-to-end (connector mergedSignal, gateway
  // retry sleep, execFile signal), so a cancel surfaces here as an error whose
  // message carries "cancelled by user", the same marker the DAG engine's
  // run-level catch matches on. Classification is by thrown abort REASON only,
  // never by sniffing provider response bodies.
  if (getErrorMessage(err).includes("cancelled by user")) {
    return "Execution cancelled by user."
  }

  // AbortError / TimeoutError: an abort whose reason is NOT a user cancel is a
  // timeout (AbortController wall-clock timeout, mergedSignal TimeoutError).
  if (
    err instanceof Error &&
    (err.name === "AbortError" || err.name === "TimeoutError" || err.message.includes("aborted"))
  ) {
    return "Workflow timed out. Try reducing the number of nodes or increasing the timeout in workflow settings."
  }

  const msg = getErrorMessage(err).toLowerCase()

  // Redis/BullMQ connection errors — detected before generic network errors
  if (msg.includes("redis") || msg.includes("bullmq") || msg.includes("job queue")) {
    return "Job queue unavailable. Please try again in a moment."
  }

  // Database connection errors
  if (
    msg.includes("database") ||
    (msg.includes("econnrefused") && msg.includes("5432")) ||
    msg.includes("pg connection") ||
    msg.includes("connection pool")
  ) {
    return "Database connection failed. Please check your configuration."
  }

  // Zod validation errors from plugin loading
  if (err instanceof Error && err.name === "ZodError") {
    return "Plugin configuration error: invalid plugin settings. Check the plugin configuration."
  }

  // -------------------------------------------------------------------------
  // HTTP status-based provider errors — primary classification path
  // -------------------------------------------------------------------------
  const status = getErrorStatus(err)
  const provider = detectProvider(err)
  const model = getErrorModel(err)
  const dev = devSuffix(status, err)

  // 401 — invalid API key
  if (status === 401) {
    if (provider === "nvidia") return `NVIDIA API key invalid. Update it in Settings \u2192 API Keys.${dev}`
    if (provider === "openai") return `OpenAI API key invalid. Update it in Settings \u2192 API Keys.${dev}`
    if (provider === "anthropic") return `Anthropic API key invalid. Update it in Settings \u2192 API Keys.${dev}`
    return `Invalid API key. Check your API key in Settings.${dev}`
  }

  // 403 — revoked key or missing model access
  if (status === 403) {
    if (provider === "nvidia") return `NVIDIA API key lacks access to this model, or the key is revoked. Check build.nvidia.com and update Settings \u2192 API Keys.${dev}`
    if (provider === "openai") return `OpenAI API key lacks access or has been revoked. Check your OpenAI account and update Settings \u2192 API Keys.${dev}`
    if (provider === "anthropic") return `Anthropic API key lacks access or has been revoked. Check your Anthropic account and update Settings \u2192 API Keys.${dev}`
    return `API key lacks access or has been revoked. Update it in Settings \u2192 API Keys.${dev}`
  }

  // 402 — insufficient credits
  if (status === 402) {
    if (provider === "openai") return `OpenAI API key has insufficient credits. Check your OpenAI billing.${dev}`
    if (provider === "anthropic") return `Anthropic API key has insufficient credits. Check your Anthropic billing.${dev}`
    if (provider === "nvidia") return `NVIDIA API key has insufficient credits. Check your NVIDIA account.${dev}`
    return `API key has insufficient credits. Check your provider billing.${dev}`
  }

  // 404 — model not found (includes model string when available)
  if (status === 404) {
    const modelStr = model ? `: ${model}` : ""
    if (provider === "nvidia") return `NVIDIA model not found${modelStr}. The model name may be wrong or deprecated.${dev}`
    if (provider === "openai") return `OpenAI model not found${modelStr}. The model name may be wrong or deprecated.${dev}`
    if (provider === "anthropic") return `Anthropic model not found${modelStr}. The model name may be wrong or deprecated.${dev}`
    return `Model not found${modelStr}. The model name may be wrong or deprecated.${dev}`
  }

  // 429 — rate limit
  if (status === 429) {
    if (provider === "nvidia") return `NVIDIA rate limit hit. Retry shortly.${dev}`
    if (provider === "openai") return `OpenAI rate limit hit. Retry shortly.${dev}`
    if (provider === "anthropic") return `Anthropic rate limit hit. Retry shortly.${dev}`
    return `Rate limited by LLM provider. Retry shortly.${dev}`
  }

  // 5xx — provider server error
  if (status != null && status >= 500) {
    if (provider === "nvidia") return `NVIDIA NIM is having issues. Retry in a few minutes.${dev}`
    if (provider === "openai") return `OpenAI is having issues. Retry in a few minutes.${dev}`
    if (provider === "anthropic") return `Anthropic is having issues. Retry in a few minutes.${dev}`
    return `LLM provider is having issues. Retry in a few minutes.${dev}`
  }

  // Network errors: ECONNREFUSED, ENOTFOUND, fetch failed, etc.
  if (
    msg.includes("econnrefused") ||
    msg.includes("enotfound") ||
    msg.includes("fetch failed") ||
    msg.includes("failed to fetch") ||
    (msg.includes("network") && !msg.includes("nvidia api error"))
  ) {
    return "Network error connecting to LLM provider. Check your internet connection."
  }

  // Workflow wall-clock timeout
  if (msg.includes("timed out")) {
    return "Workflow timed out. Try reducing the number of nodes or increasing the timeout in workflow settings."
  }

  // Unknown error: generic safe message
  return "An unexpected error occurred during execution. Please try again."
}
