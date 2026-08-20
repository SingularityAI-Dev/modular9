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

import { callUtilityLLMWithFallback } from "@/lib/execution/utility-llm"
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
   * Credential-aware fallback chain resolved by the caller (the worker/inline
   * executor, via resolveUtilityModelChain). Free-first ordered; the summarizer
   * walks it, advancing past a transiently-failing provider. Optional so this
   * module stays pure (no DB access here).
   */
  models?: string[]
  /**
   * Single resolved model. Back-compatible shorthand for a one-element chain.
   * `models` takes precedence; when neither is set, DEFAULT_SUMMARIZER_MODEL.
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

/**
 * XML-ish blocks over ALL nodeLogs entries, each output truncated to 4000
 * chars; entries with no output are skipped. Empty string = nothing usable.
 */
function buildSummaryPrompt(nodeLogs: SummarizeRunArgs["nodeLogs"]): string {
  const blocks: string[] = []
  for (const log of nodeLogs) {
    const raw = log.output ?? ""
    if (!raw) continue // skip empty outputs — nothing to summarize from that node
    const truncated = raw.length > NODE_OUTPUT_TRUNCATE_CHARS ? raw.slice(0, NODE_OUTPUT_TRUNCATE_CHARS) : raw
    const name = log.nodeName || log.nodeId
    blocks.push(`<node name="${escapeXmlAttr(name)}">\n${truncated}\n</node>`)
  }
  return blocks.join("\n\n")
}

export async function summarizeRun(args: SummarizeRunArgs): Promise<SummarizeRunResult | null> {
  const { runId, userId, nodeLogs } = args

  try {
    // 1. Build the user prompt from all node outputs (empty -> skip the call).
    const userPrompt = buildSummaryPrompt(nodeLogs)
    if (!userPrompt) return null

    // 2. Call the LLM via the shared gateway, walking the credential-aware
    //    fallback chain so a single provider's transient failure (NIM 503) does
    //    not NULL the whole summary.
    const models =
      args.models && args.models.length > 0 ? args.models : [args.model ?? DEFAULT_SUMMARIZER_MODEL]
    const result = await callUtilityLLMWithFallback({
      userId,
      models,
      system: SYSTEM_PROMPT,
      prompt: userPrompt,
      maxOutputTokens: MAX_OUTPUT_TOKENS,
      logLabel: `summarizer runId=${runId}`,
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
