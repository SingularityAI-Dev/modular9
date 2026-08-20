import { describe, it, expect, vi, beforeEach } from "vitest"
import {
  composerLlmErrorCard,
  emptyResponseCard,
  malformedResponseCard,
  unformattedResponseCard,
  unexpectedErrorCard,
} from "@/lib/composer/error-cards"

// Classification matrix for the Composer's LLM failure cards (remediation
// plan Phase 3). Pins the highest-churn logic in the old chatWithAgent:
// card selection is driven by error name + attached HTTP status, never by
// response-body sniffing.

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {})
})

function statusError(message: string, status: number): Error & { status: number } {
  return Object.assign(new Error(message), { status })
}

describe("composerLlmErrorCard", () => {
  it.each(["nvidia", "openai", "anthropic"])(
    "missing %s API key routes to the missing-key card",
    (provider) => {
      const card = composerLlmErrorCard(new Error(`No ${provider} API key configured`), "60")
      expect(card.message).toContain("No NVIDIA NIM API key found")
      expect(card.summary).toContain("### Missing API Key")
    },
  )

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

  it.each([401, 403])("NVIDIA %s routes to the invalid-key card", (status) => {
    const card = composerLlmErrorCard(statusError("NVIDIA API Error: denied", status), "60")
    expect(card.summary).toContain("### Invalid API Key")
    expect(card.summary).toContain(`HTTP ${status}`)
  })

  it("NVIDIA 429 routes to the rate-limit card and does not blame the key", () => {
    const card = composerLlmErrorCard(statusError("NVIDIA API Error: too many", 429), "60")
    expect(card.summary).toContain("### NVIDIA Rate Limit (HTTP 429)")
    expect(card.summary).toContain("not an API key problem")
  })

  it.each([500, 503])("NVIDIA %s routes to the capacity card", (status) => {
    const card = composerLlmErrorCard(statusError("NVIDIA API Error: boom", status), "60")
    expect(card.summary).toContain(`### NVIDIA NIM Unavailable (HTTP ${status})`)
  })

  it("statusCode (AI SDK shape) classifies the same as status", () => {
    const err = Object.assign(new Error("NVIDIA API Error: denied"), { statusCode: 401 })
    const card = composerLlmErrorCard(err, "60")
    expect(card.summary).toContain("### Invalid API Key")
  })

  it("NVIDIA error without a known status falls to the generic NVIDIA card with the message", () => {
    const card = composerLlmErrorCard(new Error("NVIDIA API Error: weird"), "60")
    expect(card.summary).toContain("### NVIDIA API Error")
    expect(card.summary).toContain("NVIDIA API Error: weird")
  })

  it("anything else falls to the generic error card", () => {
    const card = composerLlmErrorCard(new Error("ECONNRESET"), "60")
    expect(card.summary).toContain("### Error")
    expect(card.summary).toContain("ECONNRESET")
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
