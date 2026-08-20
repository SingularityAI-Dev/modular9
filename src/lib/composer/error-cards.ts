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

/** Classify a failed callLLM into the card the user should see. Total — always returns a card. */
export function composerLlmErrorCard(llmError: unknown, timeoutLabel: string): AgentResponse {
  const msg = getErrorMessage(llmError) || "Unknown error"

  // Detect missing API key
  if (msg.includes("No nvidia API key") || msg.includes("No openai API key") || msg.includes("No anthropic API key")) {
    console.error("[Agent] Missing API key:", msg)
    return {
      message: "No NVIDIA NIM API key found. Add one in Settings → API Keys.",
      summary: "### Missing API Key\nThe AI Agent requires an **NVIDIA NIM API key** to build workflows.\n\nGo to **Settings → API Keys** and add your free NVIDIA NIM key.\n\nYou can get one at [build.nvidia.com](https://build.nvidia.com)."
    }
  }

  // Detect timeout / abort
  if (getErrorName(llmError) === "AbortError" || msg.includes("abort")) {
    console.error("[Agent] Request timed out")
    return {
      message: "The AI request timed out. Try a simpler prompt or check your connection.",
      summary: `### Request Timed Out\nThe NVIDIA NIM API did not respond within ${timeoutLabel} seconds.\n\nThis can happen with complex prompts or when the API is under heavy load. Try again with a simpler description.`
    }
  }

  // Detect NVIDIA API error — classify by the HTTP status the gateway
  // attaches to the error object, never by parsing the response body.
  if (msg.includes("NVIDIA API Error")) {
    console.error("[Agent] NVIDIA API error:", msg)
    const status = getErrorStatus(llmError)
    if (status === 401 || status === 403) {
      return {
        message: "NVIDIA API key is invalid or expired. Update it in Settings → API Keys.",
        summary: "### Invalid API Key\nYour NVIDIA NIM API key was rejected (HTTP " + status + ").\n\nGo to **Settings → API Keys**, delete the current key, and add a valid one.\n\nGet a free key at [build.nvidia.com](https://build.nvidia.com)."
      }
    }
    if (status === 429) {
      return {
        message: "NVIDIA rate limit hit. Wait a moment and try again — your API key is fine.",
        summary: "### NVIDIA Rate Limit (HTTP 429)\nYour NVIDIA NIM key hit its request rate limit. This is temporary and **not an API key problem**.\n\nWait a minute and run the prompt again. If it keeps happening, the workflow may be making too many parallel calls for your key tier."
      }
    }
    if (status != null && status >= 500) {
      return {
        message: "NVIDIA NIM is at capacity or having issues. Retry in a few minutes — your API key is fine.",
        summary: `### NVIDIA NIM Unavailable (HTTP ${status})\nNVIDIA's servers refused the request — usually the model endpoint is at capacity. This is transient and **not an API key problem**.\n\nRetry in a few minutes, or switch the workflow to a different NIM model if it persists.`
      }
    }
    return {
      message: "NVIDIA API returned an error. Check the Agent Summary for details.",
      summary: `### NVIDIA API Error\n\`\`\`\n${msg}\n\`\`\`\n\nIf this persists, check your API key in **Settings → API Keys** or try again later.`
    }
  }

  // Generic LLM error
  console.error("[Agent] LLM call failed:", msg)
  return {
    message: "The AI request failed. Check the Agent Summary for details.",
    summary: `### Error\n${msg}\n\nIf this keeps happening, verify your API key in **Settings → API Keys**.`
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
