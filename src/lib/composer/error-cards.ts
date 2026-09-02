/**
 * User-facing error cards for the Composer chat action.
 *
 * Every failure mode gets a { message, summary } pair: message for the chat
 * bubble, summary as the markdown Agent Summary card. Classification follows
 * the repo rule: HTTP status from the error object, never response-body
 * sniffing (getErrorStatus reads both err.status and err.statusCode shapes).
 */

import type { AgentResponse } from "./types"
import { getErrorMessage, getErrorName, getErrorStatus } from "@/lib/error-message"
import { normalizeError } from "@/lib/execution/error-normalizer"

/** Classify a failed callLLM into the card the user should see. Total — always returns a card. */
export function composerLlmErrorCard(llmError: unknown, timeoutLabel: string): AgentResponse {
  const rawName = getErrorName(llmError)
  const rawMsg = getErrorMessage(llmError) || "Unknown error"

  // Timeout / abort keeps a tailored card (the summary shows the timeout seconds).
  if (rawName === "AbortError" || rawMsg.toLowerCase().includes("abort")) {
    console.error("[Agent] Composer request timed out")
    return {
      message: "The AI request timed out. Try a simpler prompt or check your connection.",
      summary: `### Request Timed Out\nThe model did not respond within ${timeoutLabel} seconds.\n\nThis can happen with complex prompts or when the provider is under load. Try again with a simpler description.`,
    }
  }

  // Everything else routes through the shared, provider-aware normalizer. This
  // replaced a classifier that only understood "NVIDIA API Error" messages: a
  // 404 from Gemini, OpenRouter or any other provider fell through to a generic
  // card that dumped a raw "Not Found" and wrongly told the user to check their
  // API key. normalizeError names the provider and the model instead.
  const message = normalizeError(llmError)
  const status = getErrorStatus(llmError)
  const isCredential = /api key|could not be decrypted|credential/i.test(message)
  const heading = isCredential ? "### API Key Problem" : "### Could not build the workflow"
  console.error("[Agent] Composer LLM error:", rawMsg)
  return {
    message,
    summary: `${heading}\n${message}${status != null ? `\n\n_Provider returned HTTP ${status}._` : ""}`,
  }
}

export function emptyResponseCard(): AgentResponse {
  return {
    message: "The AI returned an empty response. Try rephrasing your prompt.",
    summary: "### Empty Response\nThe AI model returned no content. This sometimes happens with very short or ambiguous prompts. Try being more specific about what workflow you want."
  }
}

export function malformedResponseCard(rawText: string): AgentResponse {
  return {
    message: "The AI returned a malformed response. Its output is shown below — try rephrasing your prompt.",
    summary: `### Malformed AI Response\nThe model returned invalid JSON that could not be repaired.\n\n\`\`\`\n${rawText.slice(0, 2000)}\n\`\`\`\n\nTry again with a simpler prompt, or rephrase your request.`
  }
}

export function unformattedResponseCard(text: string): AgentResponse {
  return {
    message: "AI response formatting error.",
    summary: "### Response\n" + text
  }
}

export function unexpectedErrorCard(error: unknown): AgentResponse {
  const msg = getErrorMessage(error) || "Unknown error"
  return {
    message: "Something went wrong. Check the Agent Summary for details.",
    summary: `### Unexpected Error\n${msg}\n\nIf this persists, try refreshing the page.`
  }
}
