import { describe, it, expect, vi, beforeEach } from "vitest"
import {
  composerLlmErrorCard,
  emptyResponseCard,
  malformedResponseCard,
  unformattedResponseCard,
  unexpectedErrorCard,
} from "@/lib/composer/error-cards"
import { MissingCredentialError } from "@/lib/execution/errors"

// Classification matrix for the Composer's LLM failure cards (remediation
// plan Phase 3). Pins the highest-churn logic in the old chatWithAgent:
// card selection is driven by error name + attached HTTP status, never by
// response-body sniffing.

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {})
})

describe("composerLlmErrorCard", () => {
  it("missing-credential error names the provider and gets the API-key heading", () => {
    const card = composerLlmErrorCard(new MissingCredentialError("gemini", "user-1"), "60")
    expect(card.message).toContain("No API key stored for gemini")
    expect(card.summary).toContain("### API Key Problem")
  })

  it("AbortError routes to the timeout card with the timeout label", () => {
    const err = new DOMException("The operation was aborted", "AbortError")
    const card = composerLlmErrorCard(err, "180")
    expect(card.summary).toContain("### Request Timed Out")
    expect(card.summary).toContain("180 seconds")
  })

  it("a message containing 'abort' routes to the timeout card even without the name", () => {
    const card = composerLlmErrorCard(new Error("request aborted mid-flight"), "60")
    expect(card.summary).toContain("### Request Timed Out")
  })

  it("a Gemini 404 names the provider and model instead of a raw 'Not Found'", () => {
    // This is the exact failure a tenant hit: the composer picked a Gemini model
    // and the OpenAI-compatible endpoint 404'd. The old card dumped "Not Found"
    // and blamed the API key.
    const err = Object.assign(new Error("Not Found"), {
      status: 404,
      provider: "gemini",
      model: "gemini-2.5-pro",
    })
    const card = composerLlmErrorCard(err, "60")
    expect(card.message).toContain("Gemini model not found")
    expect(card.message).toContain("gemini-2.5-pro")
    expect(card.summary).toContain("HTTP 404")
    expect(card.summary).not.toContain("### API Key Problem")
  })

  it("an OpenRouter 401 gives a provider-named invalid-key message", () => {
    const err = Object.assign(new Error("Unauthorized"), { statusCode: 401, provider: "openrouter" })
    const card = composerLlmErrorCard(err, "60")
    expect(card.message).toContain("OpenRouter API key invalid")
    expect(card.summary).toContain("### API Key Problem")
  })

  it("an NVIDIA 403 explains the account is not provisioned, not that the key is bad", () => {
    const err = Object.assign(new Error("NVIDIA API Error (403): Authorization failed"), {
      status: 403,
      provider: "nvidia",
    })
    const card = composerLlmErrorCard(err, "60")
    expect(card.message).toContain("not provisioned")
    expect(card.summary).toContain("HTTP 403")
    // The heading must follow the error class and status, not the words in the
    // message: this one says "Settings → API Keys" and is NOT a key problem.
    expect(card.summary).toContain("### Could not build the workflow")
  })

  it("a Gemini 403 blames the denied project, not the key, and keeps the build-failure heading", () => {
    const err = Object.assign(new Error("Forbidden"), {
      statusCode: 403,
      provider: "gemini",
      model: "gemini-3.6-flash",
      responseBody:
        '[{ "error": { "code": 403, "message": "Your project has been denied access. Please contact support.", "status": "PERMISSION_DENIED" } } ]',
    })
    const card = composerLlmErrorCard(err, "60")
    expect(card.message.toLowerCase()).toContain("project")
    expect(card.summary).toContain("### Could not build the workflow")
  })

  it("an NVIDIA 429 does not blame the key", () => {
    const err = Object.assign(new Error("NVIDIA API Error (429): too many"), { status: 429, provider: "nvidia" })
    const card = composerLlmErrorCard(err, "60")
    expect(card.message).toContain("rate limit")
  })

  it("statusCode (AI SDK shape) classifies the same as status", () => {
    const err = Object.assign(new Error("Unauthorized"), { statusCode: 401, provider: "openai" })
    const card = composerLlmErrorCard(err, "60")
    expect(card.message).toContain("OpenAI API key invalid")
  })

  it("an unclassifiable error falls to the generic build-failure card", () => {
    const card = composerLlmErrorCard(new Error("ECONNRESET"), "60")
    expect(card.summary).toContain("### Could not build the workflow")
  })
})

describe("static cards", () => {
  it("empty response card", () => {
    expect(emptyResponseCard().summary).toContain("### Empty Response")
  })

  it("malformed card embeds at most 2000 chars of the raw output", () => {
    const card = malformedResponseCard("x".repeat(5000))
    expect(card.summary).toContain("### Malformed AI Response")
    expect(card.summary.length).toBeLessThan(2300)
  })

  it("unformatted card carries the text through", () => {
    expect(unformattedResponseCard("plain").summary).toBe("### Response\nplain")
  })

  it("unexpected card normalises the error message", () => {
    expect(unexpectedErrorCard(new Error("boom")).summary).toContain("boom")
  })
})
