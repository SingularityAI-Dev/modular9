/**
 * Extract and repair the Composer's JSON response.
 *
 * LLMs decorate JSON with comments, single quotes, and trailing commas; the
 * repairs here are deliberately narrow string transforms, applied before one
 * JSON.parse. Pure — no I/O, no logging (callers log).
 */

import type { AgentResponse } from "./types"

/** Greedy first-{ to last-} block — the Composer emits exactly one object. */
export function extractJsonBlock(text: string): string | null {
  const match = text.match(/\{[\s\S]*\}/)
  return match ? match[0] : null
}

/** Repair common LLM JSON issues before parsing. Order matters. */
export function repairLlmJson(raw: string): string {
  // 1. Strip single-line comments (// ...)
  let out = raw.replace(/\/\/[^\n]*/g, "")
  // 2. Strip multi-line comments (/* ... */)
  out = out.replace(/\/\*[\s\S]*?\*\//g, "")
  // 3. Replace single-quoted strings with double-quoted
  //    Matches 'value' but avoids breaking apostrophes inside double-quoted strings
  out = out.replace(/(?<=[:,[{]\s*)'([^']*)'/g, '"$1"')
  // 4. Remove trailing commas before } or ]
  out = out.replace(/,\s*([}\]])/g, "$1")
  return out
}

export type ParsedAgentJson =
  | { status: "ok"; parsed: AgentResponse }
  | { status: "invalid" }
  | { status: "none" }

/** Full pipeline: extract block, repair, parse. */
export function parseAgentJson(text: string): ParsedAgentJson {
  const block = extractJsonBlock(text)
  if (!block) return { status: "none" }
  try {
    return { status: "ok", parsed: JSON.parse(repairLlmJson(block)) as AgentResponse }
  } catch {
    return { status: "invalid" }
  }
}
