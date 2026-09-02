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
import { PROVIDER_IDS, PROVIDER_LABELS, type ProviderId } from "@/lib/models/providers"
import { MissingCredentialError, CredentialDecryptionError } from "./errors"
import { getErrorMessage, getErrorResponseBody, getErrorStatus } from "@/lib/error-message"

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
function detectProvider(err: unknown): ProviderId | "unknown" {
  if (!err || typeof err !== "object") return "unknown"
  // Check explicit provider field first. llm-gateway stamps `provider` on every
  // LLM error at the call boundary; the message-text sniffing below is a
  // vestigial last resort for un-stamped errors.
  if ("provider" in err) {
    const provider = (err as { provider: unknown }).provider
    if (typeof provider === "string" && (PROVIDER_IDS as readonly string[]).includes(provider)) {
      return provider as ProviderId
    }
  }
  const msg = getErrorMessage(err).toLowerCase()
  if (msg.includes("openai")) return "openai"
  if (msg.includes("anthropic")) return "anthropic"
  if (msg.includes("nvidia")) return "nvidia"
  if (msg.includes("openrouter")) return "openrouter"
  if (msg.includes("gemini") || msg.includes("generativelanguage")) return "gemini"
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
// Redis/BullMQ, database, and plugin-config (Zod) failures — checked before
// generic network errors so the specific guidance wins.
function infrastructureMessage(err: unknown, msg: string): string | null {
  if (msg.includes("redis") || msg.includes("bullmq") || msg.includes("job queue")) {
    return "Job queue unavailable. Please try again in a moment."
  }
  if (
    msg.includes("database") ||
    (msg.includes("econnrefused") && msg.includes("5432")) ||
    msg.includes("pg connection") ||
    msg.includes("connection pool")
  ) {
    return "Database connection failed. Please check your configuration."
  }
  if (err instanceof Error && err.name === "ZodError") {
    return "Plugin configuration error: invalid plugin settings. Check the plugin configuration."
  }
  return null
}

// Per-status, per-provider message table. {model} is replaced with ": <model>"
// (or removed) on the 404 row. 5xx collapses to one row.
const STATUS_MESSAGES: Record<string, Record<string, string>> = {
  "401": {
    nvidia: "NVIDIA API key invalid. Update it in Settings → API Keys.",
    openai: "OpenAI API key invalid. Update it in Settings → API Keys.",
    anthropic: "Anthropic API key invalid. Update it in Settings → API Keys.",
    gemini: "Google Gemini API key invalid. Update it in Settings → API Keys.",
    openrouter: "OpenRouter API key invalid. Update it in Settings → API Keys.",
    unknown: "Invalid API key. Check your API key in Settings.",
  },
  "403": {
    nvidia: "Your NVIDIA account is not provisioned to run this model. NVIDIA lists many models it will not let a given key invoke. Pick a different model, or use another provider (Gemini, OpenRouter, Groq, and others) in Settings → API Keys.",
    openai: "OpenAI API key lacks access or has been revoked. Check your OpenAI account and update Settings → API Keys.",
    anthropic: "Anthropic API key lacks access or has been revoked. Check your Anthropic account and update Settings → API Keys.",
    gemini: "Google denied this Gemini model{model} to your account. Either the key is restricted, or the Google Cloud project behind it is not allowed to run the model — a denied project fails this way on every Gemini model while the key itself still tests fine. Try another model, or another provider, in Settings → API Keys.",
    openrouter: "OpenRouter API key lacks access or has been revoked. Check your OpenRouter account and update Settings → API Keys.",
    unknown: "API key lacks access or has been revoked. Update it in Settings → API Keys.",
  },
  "402": {
    openai: "OpenAI API key has insufficient credits. Check your OpenAI billing.",
    anthropic: "Anthropic API key has insufficient credits. Check your Anthropic billing.",
    nvidia: "NVIDIA API key has insufficient credits. Check your NVIDIA account.",
    gemini: "Google Gemini quota or billing is exhausted. Check your Google Cloud billing.",
    openrouter: "OpenRouter credits exhausted. Top up at openrouter.ai/credits.",
    unknown: "API key has insufficient credits. Check your provider billing.",
  },
  "404": {
    nvidia: "NVIDIA could not run this model for your account{model}. It may not be provisioned for your key, or it was retired. Pick a different model, or use another provider in Settings → API Keys.",
    openai: "OpenAI model not found{model}. The model name may be wrong or deprecated.",
    anthropic: "Anthropic model not found{model}. The model name may be wrong or deprecated.",
    gemini: "Gemini model not found{model}. Google's model list includes retired ids that its chat endpoint refuses, so a model can appear in the picker and still 404. Pick a different model in Settings → API Keys.",
    openrouter: "OpenRouter model not found{model}. The model name may be wrong or deprecated.",
    unknown: "Model not found{model}. The model name may be wrong or deprecated.",
  },
  "429": {
    nvidia: "NVIDIA rate limit hit. Retry shortly.",
    openai: "OpenAI rate limit hit. Retry shortly.",
    anthropic: "Anthropic rate limit hit. Retry shortly.",
    gemini: "Google Gemini rate limit hit. Retry shortly.",
    openrouter: "OpenRouter rate limit hit. Retry shortly.",
    unknown: "Rate limited by LLM provider. Retry shortly.",
  },
  "5xx": {
    nvidia: "NVIDIA NIM is having issues. Retry in a few minutes.",
    openai: "OpenAI is having issues. Retry in a few minutes.",
    anthropic: "Anthropic is having issues. Retry in a few minutes.",
    gemini: "Google Gemini is having issues. Retry in a few minutes.",
    openrouter: "OpenRouter is having issues. Retry in a few minutes.",
    unknown: "LLM provider is having issues. Retry in a few minutes.",
  },
}

/**
 * Provider-named message for any provider not explicitly in STATUS_MESSAGES,
 * built from PROVIDER_LABELS. Keeps the table short while every current and
 * future provider still gets a message with its own name instead of the
 * generic "LLM provider" fallback.
 */
function labelledFallback(provider: string, statusKey: string): string | null {
  const label = PROVIDER_LABELS[provider as ProviderId]
  if (!label) return null
  switch (statusKey) {
    case "401":
      return `${label} API key invalid. Update it in Settings → API Keys.`
    case "403":
      return `${label} API key lacks access or has been revoked. Update it in Settings → API Keys.`
    case "402":
      return `${label} account has insufficient credits. Check your ${label} billing.`
    case "404":
      return `${label} model not found{model}. The model name may be wrong or deprecated.`
    case "429":
      return `${label} rate limit hit. Retry shortly.`
    case "5xx":
      return `${label} is having issues. Retry in a few minutes.`
    default:
      return null
  }
}

/**
 * A provider's 404 body sometimes names the model that REPLACED the one that
 * was called. Google does exactly this — "This model models/gemini-2.5-flash is
 * no longer available to new users. Please update your code to use
 * models/gemini-3.6-flash" — and discarding it left the user with a dead model
 * and no idea which live one to switch to.
 *
 * This does NOT classify anything: the status branch has already decided the
 * call was a 404. Only a strict model-id shape anchored on "use models/" is
 * extracted, so no free-form provider text reaches the user (a raw body can
 * echo request headers). The anchor also matters for correctness: the dead
 * model appears in that same sentence, so an unanchored `models/` match would
 * suggest the corpse back to the user.
 */
function suggestedReplacementModel(err: unknown): string | null {
  const haystack = `${getErrorMessage(err)} ${getErrorResponseBody(err)}`
  const match = haystack.match(/\buse\s+models\/([a-z0-9][a-z0-9.-]{2,60})/i)
  return match ? match[1] : null
}

function statusMessage(
  status: number | null | undefined,
  provider: string,
  model: string | null | undefined,
  err: unknown,
): string | null {
  if (status == null) return null
  const key = status >= 500 ? "5xx" : String(status)
  const group = STATUS_MESSAGES[key]
  if (!group) return null
  const template = group[provider] ?? labelledFallback(provider, key) ?? group.unknown!
  const modelStr = model ? `: ${model}` : ""
  const replacement = key === "404" ? suggestedReplacementModel(err) : null
  const hint = replacement ? ` The provider names ${replacement} as its replacement.` : ""
  return template.replace("{model}", modelStr) + hint + devSuffix(status, err)
}

// Errors whose own messages pass through (credential/token-limit classes) and
// abort classification. User cancel is checked BEFORE generic AbortError:
// abort reasons are threaded end-to-end (connector mergedSignal, gateway retry
// sleep, execFile signal), so a cancel surfaces as an error whose message
// carries "cancelled by user" — the marker the DAG engine's run-level catch
// matches on. Classification is by thrown abort REASON only, never by
// sniffing provider response bodies. An abort that is NOT a user cancel is a
// timeout (AbortController wall-clock, mergedSignal TimeoutError).
function passthroughOrAbortMessage(err: unknown): string | null {
  if (err instanceof MissingCredentialError) return err.message
  if (err instanceof CredentialDecryptionError) return err.message
  if (err instanceof TokenLimitExceededError) return err.message
  if (getErrorMessage(err).includes("cancelled by user")) {
    return "Execution cancelled by user."
  }
  if (
    err instanceof Error &&
    (err.name === "AbortError" || err.name === "TimeoutError" || err.message.includes("aborted"))
  ) {
    return "Workflow timed out. Try reducing the number of nodes or increasing the timeout in workflow settings."
  }
  return null
}

export function normalizeError(err: unknown): string {
  const passthrough = passthroughOrAbortMessage(err)
  if (passthrough) return passthrough

  const msg = getErrorMessage(err).toLowerCase()

  const infra = infrastructureMessage(err, msg)
  if (infra) return infra

  // HTTP status-based provider errors — primary classification path
  const statusMsg = statusMessage(getErrorStatus(err), detectProvider(err), getErrorModel(err), err)
  if (statusMsg) return statusMsg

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
