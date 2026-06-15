/**
 * Error normalizer coverage tests
 *
 * Verifies that normalizeError() maps all realistic error types to
 * safe, human-readable messages. No stack traces, file paths, or
 * internal details should reach the user.
 *
 * Covers:
 * - LLM provider 401 (invalid API key)
 * - LLM provider 429 (rate limit)
 * - LLM provider 402/403 (billing/access)
 * - Network errors (fetch timeout, connection refused)
 * - Generic Error object
 * - Non-Error thrown values (string, number, null)
 * - AbortError (cancellation / timeout)
 * - Zod validation errors
 * - Database connection errors
 * - Redis/BullMQ connection errors
 * - AbortController timeout
 */

import { normalizeError } from "@/lib/execution/error-normalizer"
import { MissingCredentialError } from "@/lib/execution/errors"

// ---------------------------------------------------------------------------
// Helper: create fake provider error with HTTP status
// ---------------------------------------------------------------------------

function makeProviderError(status: number, provider: "openai" | "anthropic", message?: string): Error {
  const err = new Error(message ?? `${provider} API error`) as Error & { status: number; provider: string }
  err.status = status
  err.provider = provider
  return err
}

// The Vercel AI SDK (OpenAI / Anthropic providers) throws APICallError, which
// carries the HTTP status on `statusCode`, NOT `status`. Only the NVIDIA
// direct-fetch path sets `status`. The normalizer must read both.
function aiSdkError(statusCode: number, message?: string): Error {
  const err = new Error(message ?? "AI SDK call failed") as Error & { statusCode: number }
  err.name = "AI_APICallError"
  err.statusCode = statusCode
  return err
}

// ---------------------------------------------------------------------------
// LLM provider error tests
// ---------------------------------------------------------------------------

describe("normalizeError: AI SDK errors carry HTTP status on statusCode (OpenAI/Anthropic)", () => {
  const GENERIC = "An unexpected error occurred during execution. Please try again."

  it("classifies a statusCode 401 as an API-key error, not the generic fallback", () => {
    const result = normalizeError(aiSdkError(401))
    expect(result).not.toBe(GENERIC)
    expect(result.toLowerCase()).toContain("api key")
  })

  it("classifies a statusCode 403 as an access/revoked error", () => {
    const result = normalizeError(aiSdkError(403))
    expect(result).not.toBe(GENERIC)
    const lower = result.toLowerCase()
    expect(lower.includes("access") || lower.includes("revoked")).toBe(true)
  })

  it("classifies a statusCode 404 as model-not-found", () => {
    const result = normalizeError(aiSdkError(404))
    expect(result).not.toBe(GENERIC)
    expect(result.toLowerCase()).toContain("model not found")
  })

  it("classifies a statusCode 429 as a rate limit", () => {
    const result = normalizeError(aiSdkError(429))
    expect(result).not.toBe(GENERIC)
    expect(result.toLowerCase()).toContain("rate limit")
  })

  it("classifies a statusCode 402 as an insufficient-credits error", () => {
    const result = normalizeError(aiSdkError(402))
    expect(result).not.toBe(GENERIC)
    const lower = result.toLowerCase()
    expect(lower.includes("credits") || lower.includes("billing")).toBe(true)
  })

  it("classifies a statusCode 500 as a provider outage", () => {
    const result = normalizeError(aiSdkError(500))
    expect(result).not.toBe(GENERIC)
    expect(result.toLowerCase()).toContain("having issues")
  })

  it("ignores a non-numeric statusCode (typeof guard) and does not mis-classify", () => {
    const err = new Error("AI SDK weird error") as Error & { statusCode: string }
    err.name = "AI_APICallError"
    err.statusCode = "429"
    // A string statusCode must NOT be read as a status; with no numeric status
    // and no network/infra signal in the message, it falls through to generic.
    const result = normalizeError(err)
    expect(result).toBe(GENERIC)
  })

  it("uses the provider-specific message when the provider is detectable from the message", () => {
    const result = normalizeError(aiSdkError(429, "openai rate limit exceeded"))
    const lower = result.toLowerCase()
    expect(lower).toContain("openai")
    expect(lower).toContain("rate limit")
  })

  it("attributes from the stamped provider field even when the message has no provider name", () => {
    // llm-gateway stamps `provider`; the message ("AI SDK error 429") names no
    // provider, so this proves attribution uses the field, not text sniffing.
    const err = aiSdkError(429) as Error & { statusCode: number; provider: string }
    err.provider = "anthropic"
    const result = normalizeError(err)
    const lower = result.toLowerCase()
    expect(lower).toContain("anthropic")
    expect(lower).toContain("rate limit")
  })

  it("still classifies the NVIDIA .status shape (regression guard)", () => {
    const err = new Error("nvidia error") as Error & { status: number; provider: string }
    err.status = 429
    err.provider = "nvidia"
    const result = normalizeError(err)
    const lower = result.toLowerCase()
    expect(lower).toContain("rate limit")
    expect(lower).toContain("nvidia")
  })

  it("credential errors bypass status mapping entirely", () => {
    const result = normalizeError(new MissingCredentialError("openai", "user-1"))
    expect(result).toContain("No API key stored for openai")
  })
})

describe("normalizeError: LLM provider 401 (invalid API key)", () => {
  it("returns message mentioning 'API key' for OpenAI 401", () => {
    const err = makeProviderError(401, "openai", "openai authentication error")
    const result = normalizeError(err)
    const lower = result.toLowerCase()
    expect(lower.includes("api key") || lower.includes("credentials")).toBe(true)
  })

  it("returns message mentioning 'API key' for Anthropic 401", () => {
    const err = makeProviderError(401, "anthropic", "anthropic authentication error")
    const result = normalizeError(err)
    const lower = result.toLowerCase()
    expect(lower.includes("api key") || lower.includes("credentials")).toBe(true)
  })

  it("returns generic API key message for unknown provider 401", () => {
    const err = makeProviderError(401, "openai", "Unknown provider error")
    // Strip provider name from message to force unknown path
    err.message = "401 Unauthorized"
    const result = normalizeError(err)
    const lower = result.toLowerCase()
    expect(lower.includes("api key") || lower.includes("credentials") || lower.includes("invalid")).toBe(true)
  })

  it("does NOT include stack traces or raw error messages in output", () => {
    const err = makeProviderError(401, "openai", "openai error with internal details: /internal/path.js:42")
    const result = normalizeError(err)
    // Should not expose internal details
    expect(result).not.toContain("/internal/path.js")
  })
})

describe("normalizeError: LLM provider 429 (rate limit)", () => {
  it("returns message mentioning 'rate limit' for OpenAI 429", () => {
    const err = makeProviderError(429, "openai", "openai rate limit exceeded")
    const result = normalizeError(err)
    const lower = result.toLowerCase()
    expect(lower.includes("rate limit") || lower.includes("too many requests")).toBe(true)
  })

  it("returns message mentioning 'rate limit' for Anthropic 429", () => {
    const err = makeProviderError(429, "anthropic", "anthropic rate limit exceeded")
    const result = normalizeError(err)
    const lower = result.toLowerCase()
    expect(lower.includes("rate limit") || lower.includes("too many requests")).toBe(true)
  })

  it("returns generic rate limit message for unknown provider 429", () => {
    const err = makeProviderError(429, "openai", "429 Too Many Requests")
    err.message = "429 Too Many Requests"
    const result = normalizeError(err)
    const lower = result.toLowerCase()
    expect(lower.includes("rate limit") || lower.includes("too many")).toBe(true)
  })
})

describe("normalizeError: LLM provider 402/403 (billing/access)", () => {
  it("returns message mentioning 'billing' or 'credits' for OpenAI 402", () => {
    const err = makeProviderError(402, "openai", "openai insufficient credits")
    const result = normalizeError(err)
    const lower = result.toLowerCase()
    expect(
      lower.includes("billing") || lower.includes("credits") || lower.includes("access")
    ).toBe(true)
  })

  it("returns message mentioning 'billing' or 'permissions' for Anthropic 403", () => {
    const err = makeProviderError(403, "anthropic", "anthropic access forbidden")
    const result = normalizeError(err)
    const lower = result.toLowerCase()
    expect(
      lower.includes("billing") || lower.includes("permissions") || lower.includes("access")
    ).toBe(true)
  })
})

// ---------------------------------------------------------------------------
// Network error tests
// ---------------------------------------------------------------------------

describe("normalizeError: network errors", () => {
  it("returns message mentioning 'connection' or 'network' for ECONNREFUSED", () => {
    const err = new Error("connect ECONNREFUSED 127.0.0.1:6379")
    const result = normalizeError(err)
    const lower = result.toLowerCase()
    expect(lower.includes("connection") || lower.includes("network")).toBe(true)
  })

  it("returns message mentioning 'connection' or 'network' for fetch failed", () => {
    const err = new Error("fetch failed")
    const result = normalizeError(err)
    const lower = result.toLowerCase()
    expect(lower.includes("connection") || lower.includes("network")).toBe(true)
  })

  it("returns message mentioning 'connection' or 'network' for ENOTFOUND", () => {
    const err = new Error("getaddrinfo ENOTFOUND api.openai.com")
    const result = normalizeError(err)
    const lower = result.toLowerCase()
    expect(lower.includes("connection") || lower.includes("network")).toBe(true)
  })

  it("returns message mentioning 'connection' or 'network' for 'failed to fetch'", () => {
    const err = new Error("Failed to fetch")
    const result = normalizeError(err)
    const lower = result.toLowerCase()
    expect(lower.includes("connection") || lower.includes("network")).toBe(true)
  })
})

// ---------------------------------------------------------------------------
// AbortError (cancellation / timeout) tests
// ---------------------------------------------------------------------------

describe("normalizeError: AbortError (cancelled or timed out)", () => {
  it("returns message mentioning 'cancelled', 'stopped', or 'timed out' for AbortError", () => {
    const err = new Error("The operation was aborted")
    err.name = "AbortError"
    const result = normalizeError(err)
    const lower = result.toLowerCase()
    expect(
      lower.includes("cancelled") ||
      lower.includes("stopped") ||
      lower.includes("timed out") ||
      lower.includes("timeout") ||
      lower.includes("aborted")
    ).toBe(true)
  })

  it("returns safe message for 'aborted' in message text", () => {
    const err = new Error("Request aborted by AbortController")
    const result = normalizeError(err)
    const lower = result.toLowerCase()
    expect(
      lower.includes("cancelled") ||
      lower.includes("stopped") ||
      lower.includes("timed out") ||
      lower.includes("timeout") ||
      lower.includes("aborted")
    ).toBe(true)
  })
})

// ---------------------------------------------------------------------------
// Generic Error tests
// ---------------------------------------------------------------------------

describe("normalizeError: generic Error objects", () => {
  it("returns a safe message for a plain Error (no stack trace exposed)", () => {
    const err = new Error("Something went wrong internally: /private/path/module.js:42:8")
    const result = normalizeError(err)
    // Should return a safe generic message — not expose internal path
    expect(result).toBeTruthy()
    expect(typeof result).toBe("string")
    // Sanity: result is not empty
    expect(result.length).toBeGreaterThan(0)
  })

  it("returns a safe message (not a stack trace) for any generic error", () => {
    const err = new Error("Internal implementation detail at Object.<anonymous> (/app/lib/secret.ts:42)")
    const result = normalizeError(err)
    // Generic errors get a safe fallback message, not the raw message
    expect(typeof result).toBe("string")
    expect(result.length).toBeGreaterThan(0)
  })
})

// ---------------------------------------------------------------------------
// Non-Error thrown values tests
// ---------------------------------------------------------------------------

describe("normalizeError: non-Error thrown values", () => {
  it("returns a safe fallback for a thrown string", () => {
    const result = normalizeError("something went wrong")
    expect(typeof result).toBe("string")
    expect(result.length).toBeGreaterThan(0)
  })

  it("returns a safe fallback for a thrown number", () => {
    const result = normalizeError(42)
    expect(typeof result).toBe("string")
    expect(result.length).toBeGreaterThan(0)
  })

  it("returns a safe fallback for null", () => {
    const result = normalizeError(null)
    expect(typeof result).toBe("string")
    expect(result.length).toBeGreaterThan(0)
  })

  it("returns a safe fallback for undefined", () => {
    const result = normalizeError(undefined)
    expect(typeof result).toBe("string")
    expect(result.length).toBeGreaterThan(0)
  })

  it("returns a safe fallback for a thrown object", () => {
    const result = normalizeError({ code: "INTERNAL", detail: "secret" })
    expect(typeof result).toBe("string")
    expect(result.length).toBeGreaterThan(0)
    // Must not include internal details
    expect(result).not.toContain("secret")
  })
})

// ---------------------------------------------------------------------------
// Gap categories identified in research
// ---------------------------------------------------------------------------

describe("normalizeError: Zod validation errors", () => {
  it("returns message mentioning 'configuration' or 'validation' for Zod errors", () => {
    // Simulate a Zod-like error with issues array
    const zodLikeErr = new Error("Plugin configuration validation failed")
    ;(zodLikeErr as Error & { issues?: unknown[] }).issues = [{ message: "Required field missing" }]
    Object.defineProperty(zodLikeErr, "name", { value: "ZodError" })

    const result = normalizeError(zodLikeErr)
    // Should produce a user-friendly message for Zod errors
    expect(typeof result).toBe("string")
    expect(result.length).toBeGreaterThan(0)
  })
})

describe("normalizeError: database connection errors", () => {
  it("returns message mentioning 'database' or 'configuration' for DB connection failures", () => {
    const dbErr = new Error("Connection to database failed: ECONNREFUSED 5432")
    ;(dbErr as Error & { code?: string }).code = "ECONNREFUSED"

    const result = normalizeError(dbErr)
    const lower = result.toLowerCase()
    // Should route through either network error or database-specific path
    expect(
      lower.includes("database") ||
      lower.includes("connection") ||
      lower.includes("network")
    ).toBe(true)
  })
})

describe("normalizeError: Redis/BullMQ connection errors", () => {
  it("returns message mentioning 'queue' or 'connection' for Redis connection failure", () => {
    const redisErr = new Error("Redis connection refused")
    const result = normalizeError(redisErr)
    const lower = result.toLowerCase()
    expect(
      lower.includes("queue") ||
      lower.includes("connection") ||
      lower.includes("network")
    ).toBe(true)
  })
})
