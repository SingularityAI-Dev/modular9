/**
 * Workflow-level summarizer — Phase 31 (WFS-03, WFS-04).
 *
 * Pure function: does NOT touch the DB, does NOT publish SSE events,
 * does NOT read env. Collects node outputs, calls the LLM, returns
 * { summary, tokens } or null on any failure.
 *
 * The worker owns the DB write and SSE emit — this module stays pure
 * for testability.
 */

import { callLLM } from "@/lib/execution/llm-gateway"
import { DEFAULT_SUMMARIZER_MODEL } from "@/lib/execution/default-model"
import type { NodeLog } from "@/types/execution"

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface SummarizeRunArgs {
  runId: string
  userId: string
  nodeLogs: NodeLog[]
  /**
   * Credential-aware model resolved by the caller (the worker, via
   * resolveUtilityModel). Optional so this module stays pure: no DB access
   * here. Falls back to DEFAULT_SUMMARIZER_MODEL when omitted.
   */
  model?: string
}

export interface SummarizeRunResult {
  summary: string
  tokens: number
}

// ---------------------------------------------------------------------------
// Constants (module-local)
// ---------------------------------------------------------------------------

const MAX_OUTPUT_TOKENS = 400
const NODE_OUTPUT_TRUNCATE_CHARS = 4000

const SYSTEM_PROMPT =
  "You are a workflow summarizer. Read the node outputs below and produce a 3-5 sentence plain-English summary of what this workflow accomplished and what it produced. No markdown, no bullets, just prose. Focus on concrete deliverables, not process."

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function escapeXmlAttr(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
}

// ---------------------------------------------------------------------------
// Main export
// ---------------------------------------------------------------------------

export async function summarizeRun(args: SummarizeRunArgs): Promise<SummarizeRunResult | null> {
  const { runId, userId, nodeLogs } = args

  try {
    // 1. Build the user prompt — iterate over ALL nodeLogs entries.
    //    Truncate each output to 4000 chars. Skip entries with no output.
    const blocks: string[] = []
    for (const log of nodeLogs) {
      const raw = log.output ?? ""
      if (!raw) continue // skip empty outputs — nothing to summarize from that node
      const truncated = raw.length > NODE_OUTPUT_TRUNCATE_CHARS ? raw.slice(0, NODE_OUTPUT_TRUNCATE_CHARS) : raw
      const name = log.nodeName || log.nodeId
      blocks.push(`<node name="${escapeXmlAttr(name)}">\n${truncated}\n</node>`)
    }

    // If we have zero usable node outputs, skip the LLM call entirely.
    if (blocks.length === 0) return null

    const userPrompt = blocks.join("\n\n")

    // 2. Call the LLM via the shared gateway (handles BYOK credential resolution).
    const result = await callLLM({
      userId,
      model: args.model ?? DEFAULT_SUMMARIZER_MODEL,
      system: SYSTEM_PROMPT,
      prompt: userPrompt,
      maxOutputTokens: MAX_OUTPUT_TOKENS,
    })

    const summary = (result.text ?? "").trim()
    if (!summary) return null // LLM returned empty — treat as no-summary

    const tokens = (result.usage.promptTokens ?? 0) + (result.usage.completionTokens ?? 0)
    return { summary, tokens }
  } catch (err) {
    // Silent-failure policy (WFS-04): log server-side with runId + error name + message, return null.
    // Do NOT re-throw — caller relies on null to signal "skip the DB write + SSE emit".
    const name = err instanceof Error ? err.name : "UnknownError"
    const msg = err instanceof Error ? err.message : String(err)
    console.warn(`[summarizer] runId=${runId} skipped: ${name}: ${msg}`)
    return null
  }
}
