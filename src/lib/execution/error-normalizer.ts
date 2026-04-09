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
 * The normalizeError function is the ONLY place raw errors should be consumed.
 */

import { TokenLimitExceededError } from "./limits"

// ---------------------------------------------------------------------------
// Error pattern detection helpers
// ---------------------------------------------------------------------------

/**
 * Extracts the HTTP status code from a provider error if available.
 * Vercel AI SDK wraps HTTP errors in objects with a `status` field.
 */
function getErrorStatus(err: unknown): number | undefined {
  if (err && typeof err === "object" && "status" in err) {
    const status = (err as { status: unknown }).status
    if (typeof status === "number") return status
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
 * Detects the LLM provider from an error object.
 * Vercel AI SDK provider errors typically include provider name in their structure.
 */
function detectProvider(err: unknown): "openai" | "anthropic" | "nvidia" | "unknown" {
  if (!err || typeof err !== "object") return "unknown"
  const msg = getErrorMessage(err).toLowerCase()
  // Check explicit provider field first (set by llm-gateway for NVIDIA errors)
  if ("provider" in err) {
    const provider = (err as { provider: unknown }).provider
    if (provider === "openai") return "openai"
    if (provider === "anthropic") return "anthropic"
    if (provider === "nvidia") return "nvidia"
  }
  if (msg.includes("openai")) return "openai"
  if (msg.includes("anthropic")) return "anthropic"
  if (msg.includes("nvidia")) return "nvidia"
  return "unknown"
}

// ---------------------------------------------------------------------------
// Main normalizer
// ---------------------------------------------------------------------------

/**
 * Converts a raw error from workflow execution into a safe, human-readable string.
 *
 * Error mapping priority:
 * 1. TokenLimitExceededError → pass through (already human-readable)
 * 2. AbortError → timeout message
 * 3. Network errors → connection error message
 * 4. OpenAI 401 → auth key error
 * 5. OpenAI 429 → rate limit error
 * 6. Anthropic 401 → auth key error
 * 7. Anthropic 429 → rate limit error
 * 8. Unknown → generic retry message
 *
 * @param err - Any caught error from the execution pipeline
 * @returns A safe, user-readable error message (never a raw stack trace)
 */
export function normalizeError(err: unknown): string {
  // TokenLimitExceededError messages are already human-readable
  if (err instanceof TokenLimitExceededError) {
    return err.message
  }

  // User-initiated cancellation — must be checked BEFORE generic AbortError
  if (
    err instanceof Error &&
    err.message.includes("cancelled by user")
  ) {
    return "Execution cancelled by user."
  }

  // AbortError: triggered by AbortController timeout
  if (
    err instanceof Error &&
    (err.name === "AbortError" || err.message.includes("aborted"))
  ) {
    return "Workflow timed out. Try reducing the number of nodes or increasing the timeout in workflow settings."
  }

  // Network errors: ECONNREFUSED, ENOTFOUND, fetch failed, etc.
  const msg = getErrorMessage(err).toLowerCase()

  // Redis/BullMQ connection errors — detected before generic network errors
  // so the message can be more specific about the job queue
  if (
    msg.includes("redis") ||
    msg.includes("bullmq") ||
    msg.includes("job queue")
  ) {
    return "Job queue unavailable. Please try again in a moment."
  }

  // Database connection errors — separate from LLM network errors
  if (
    msg.includes("database") ||
    (msg.includes("econnrefused") && msg.includes("5432")) ||
    msg.includes("pg connection") ||
    msg.includes("connection pool")
  ) {
    return "Database connection failed. Please check your configuration."
  }

  // Zod validation errors from plugin loading
  if (
    err instanceof Error &&
    err.name === "ZodError"
  ) {
    return "Plugin configuration error: invalid plugin settings. Check the plugin configuration."
  }

  // HTTP status-based errors from LLM providers
  // Must run BEFORE the generic network string check — NVIDIA error bodies can
  // contain the word "network" (e.g. "network routing error") which would otherwise
  // incorrectly trigger the generic network message below.
  const status = getErrorStatus(err)
  const provider = detectProvider(err)

  if (status === 401) {
    if (provider === "openai") return "Invalid OpenAI API key. Check your API key in Settings."
    if (provider === "anthropic") return "Invalid Anthropic API key. Check your API key in Settings."
    if (provider === "nvidia") return "Invalid NVIDIA API key. Check your API key in Settings."
    return "Invalid API key. Check your API key in Settings."
  }

  if (status === 429) {
    if (provider === "openai") return "Rate limited by OpenAI. Please wait a moment and try again."
    if (provider === "anthropic") return "Rate limited by Anthropic. Please wait a moment and try again."
    if (provider === "nvidia") return "Rate limited by NVIDIA. Please wait a moment and try again."
    return "Rate limited by LLM provider. Please wait a moment and try again."
  }

  if (status === 402 || status === 403) {
    if (provider === "openai") return "OpenAI API key has insufficient credits or permissions. Check your OpenAI account."
    if (provider === "anthropic") return "Anthropic API key has insufficient credits or permissions. Check your Anthropic account."
    if (provider === "nvidia") return "NVIDIA API key has insufficient credits or permissions. Check your NVIDIA account."
  }

  if (status === 404 && provider === "nvidia") {
    return "NVIDIA model not found. The selected model may be unavailable — try a different model in Settings."
  }

  if (status != null && status >= 500 && provider === "nvidia") {
    return "NVIDIA API server error. Please try again in a moment."
  }

  if (
    msg.includes("econnrefused") ||
    msg.includes("enotfound") ||
    msg.includes("fetch failed") ||
    msg.includes("failed to fetch") ||
    // Only match bare "network" when it's not an NVIDIA HTTP API error message
    (msg.includes("network") && !msg.includes("nvidia api error"))
  ) {
    return "Network error connecting to LLM provider. Check your internet connection."
  }

  // Message-based provider error detection (fallback when status not available)
  if (msg.includes("openai") && (msg.includes("401") || msg.includes("invalid api key") || msg.includes("unauthorized"))) {
    return "Invalid OpenAI API key. Check your API key in Settings."
  }
  if (msg.includes("openai") && (msg.includes("429") || msg.includes("rate limit"))) {
    return "Rate limited by OpenAI. Please wait a moment and try again."
  }
  if (msg.includes("anthropic") && (msg.includes("401") || msg.includes("invalid api key") || msg.includes("unauthorized"))) {
    return "Invalid Anthropic API key. Check your API key in Settings."
  }
  if (msg.includes("anthropic") && (msg.includes("429") || msg.includes("rate limit"))) {
    return "Rate limited by Anthropic. Please wait a moment and try again."
  }

  // No API key found for provider (from llm-gateway resolveCredential)
  if (msg.includes("no openai api key") || msg.includes("add one in settings")) {
    return err instanceof Error ? err.message : "API key not configured. Add one in Settings."
  }

  // Workflow wall-clock timeout — the worker aborts with a plain Error whose
  // message contains "timed out" but isn't an AbortError (name !== "AbortError"
  // and message doesn't include "aborted"), so the AbortError branch above misses it.
  if (msg.includes("timed out")) {
    return "Workflow timed out. Try reducing the number of nodes or increasing the timeout in workflow settings."
  }

  // Unknown error: generic safe message
  return "An unexpected error occurred during execution. Please try again."
}
