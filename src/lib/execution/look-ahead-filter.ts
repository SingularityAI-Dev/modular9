/**
 * Look-ahead filter engine for Modular9 workflows.
 *
 * Runs between connected nodes during execution. Applies LLM-powered data
 * filtering and schema normalization to upstream node output before passing
 * it to the downstream node.
 *
 * Key behaviors:
 * - LOOK-02: Hard-truncates upstream output at 8K token ceiling before LLM call
 * - LOOK-03: Content-hash cache in Redis (no TTL — content hash guarantees correctness)
 * - LOOK-05: Schema normalization via plugin skill inputSchema field
 * - Best available BYOK model is auto-selected (NVIDIA free → OpenAI → Anthropic)
 * - Skipped entirely when neither filterInstruction nor downstreamSchema is set
 *
 * SERVER-SIDE ONLY — runs inside BullMQ worker process. Never import from UI.
 */

import { createHash } from "node:crypto"
import { Redis } from "ioredis"
import { eq } from "drizzle-orm"

import { DEFAULT_NVIDIA_MODEL, DEFAULT_OPENAI_MODEL, DEFAULT_ANTHROPIC_MODEL } from "./default-model"
import { callLLM } from "@/lib/execution/llm-gateway"
import { db } from "@/lib/db"
import { encryptedCredentials } from "@/lib/db/schema"
import type { ExecutionEvent } from "@/types/execution"

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Hard token ceiling for upstream payload entering any look-ahead call (LOOK-02) */
const LOOK_AHEAD_TOKEN_CEILING = 8000

/** Characters-per-token approximation (÷4 heuristic — safe over-estimate) */
const CHARS_PER_TOKEN_ESTIMATE = 4

/** Preferred filter model per provider — NVIDIA is free, so it's first choice */
const FILTER_MODELS: Record<string, string> = {
  nvidia: DEFAULT_NVIDIA_MODEL,
  openai: DEFAULT_OPENAI_MODEL,
  anthropic: DEFAULT_ANTHROPIC_MODEL,
}

/**
 * Patterns that indicate a pass-through filter instruction — no LLM call needed.
 * Matches instructions like "Pass research output to asset finder" or "Forward results
 * to the next node" that don't actually transform the data.
 */
const TRIVIAL_FILTER_PATTERNS = [
  /^pass\b.*\bto\b/i,
  /^forward\b.*\bto\b/i,
  /^send\b.*\bto\b/i,
  /^relay\b.*\bto\b/i,
  /^pipe\b.*\bto\b/i,
  /^pass[\s-]?through/i,
  /^no\s+filter/i,
]

// ---------------------------------------------------------------------------
// Interfaces
// ---------------------------------------------------------------------------

/**
 * Shape of `edge.data` for React Flow edges with look-ahead filter configuration.
 * Stored in the canvas JSONB blob — no separate DB table needed.
 */
export interface LookAheadEdgeData {
  /** Natural-language instruction for the filter LLM call. null = no instruction. */
  filterInstruction: string | null
  /** If false, the filter is disabled even when filterInstruction is set. */
  filterEnabled: boolean
}

/** Parameters for a single look-ahead filter call */
export interface LookAheadParams {
  /** React Flow edge ID (sourceNodeId-targetNodeId) */
  edgeId: string
  sourceNodeId: string
  targetNodeId: string
  /** Raw output text from the upstream node */
  upstreamOutput: string
  /** From edge.data.filterInstruction — null if no instruction configured */
  filterInstruction: string | null
  /** From downstream plugin skill inputSchema — null if skill has no schema */
  downstreamSchema: string | null
  /** User ID for BYOK credential lookup and cache key namespacing */
  userId: string
  /** ioredis client for cache get/set — caller owns the lifecycle */
  redisClient: Redis
  /** Pre-resolved filter model — skips per-edge DB query when provided */
  filterModel?: string
  /**
   * Run-level AbortSignal, passed through to the filter LLM call so a
   * cancelled run stops paying for edge filters mid-flight.
   */
  signal?: AbortSignal
  /** SSE publish callback — called once after filter completes */
  onEvent: (event: ExecutionEvent) => Promise<void>
}

/** Result from a look-ahead filter call */
export interface LookAheadResult {
  /** Filtered (or pass-through) output to pass to the downstream node */
  filteredOutput: string
  /** true if result came from Redis cache (zero LLM cost), false if LLM was called */
  fromCache: boolean
  /** Token usage — both 0 on cache hit or pass-through */
  tokens: { prompt: number; completion: number }
}

// ---------------------------------------------------------------------------
// Main filter function
// ---------------------------------------------------------------------------

/**
 * Runs the look-ahead filter for a single edge.
 *
 * Returns immediately with pass-through (no LLM call, no event) when BOTH
 * filterInstruction and downstreamSchema are absent — zero-cost fast path.
 *
 * On cache hit: publishes edge:filter:complete with fromCache: true, returns
 * cached result with tokens: {prompt: 0, completion: 0}.
 *
 * On cache miss: calls LLM with cheapest available model, caches result,
 * publishes edge:filter:complete event.
 */
export async function runLookAheadFilter(params: LookAheadParams): Promise<LookAheadResult> {
  const {
    edgeId,
    sourceNodeId,
    targetNodeId,
    upstreamOutput,
    filterInstruction,
    downstreamSchema,
    userId,
    redisClient,
    onEvent,
  } = params

  // Fast path 1: nothing to filter — skip entirely (no LLM, no event, no cost)
  if (!filterInstruction && !downstreamSchema) {
    return {
      filteredOutput: upstreamOutput,
      fromCache: false,
      tokens: { prompt: 0, completion: 0 },
    }
  }

  // Fast path 2: trivial pass-through instruction with no schema — skip LLM,
  // but still publish event so the execution monitor shows the edge was processed
  if (filterInstruction && !downstreamSchema && isTrivialFilterInstruction(filterInstruction)) {
    await onEvent({
      event: "edge:filter:complete",
      edgeId,
      sourceNodeId,
      targetNodeId,
      rawInput: upstreamOutput,
      filteredOutput: upstreamOutput,
      tokens: { prompt: 0, completion: 0 },
      fromCache: false,
    })
    return {
      filteredOutput: upstreamOutput,
      fromCache: false,
      tokens: { prompt: 0, completion: 0 },
    }
  }

  // LOOK-02: Hard-truncate upstream output at 8K token ceiling
  const maxChars = LOOK_AHEAD_TOKEN_CEILING * CHARS_PER_TOKEN_ESTIMATE
  const truncatedInput =
    upstreamOutput.length > maxChars
      ? upstreamOutput.slice(0, maxChars) + "\n\n[TRUNCATED — input exceeded 8K token ceiling]"
      : upstreamOutput

  // Fast path 3: empty upstream output — don't call the filter LLM with an empty
  // user message (it responds with a templated "no input to transform" message
  // that masks the real upstream failure). Passthrough with a warning event so
  // the monitor surfaces that the upstream node produced nothing.
  if (!truncatedInput.trim()) {
    await onEvent({
      event: "edge:filter:complete",
      edgeId,
      sourceNodeId,
      targetNodeId,
      rawInput: upstreamOutput,
      filteredOutput: upstreamOutput,
      tokens: { prompt: 0, completion: 0 },
      fromCache: false,
      warning: "upstream-empty",
    })
    return {
      filteredOutput: upstreamOutput,
      fromCache: false,
      tokens: { prompt: 0, completion: 0 },
    }
  }

  // LOOK-03: Build content-hash cache key (userId-namespaced, no TTL)
  const cacheKey = buildCacheKey(userId, truncatedInput, filterInstruction, downstreamSchema)

  // Cache lookup — hit = skip LLM entirely
  const cached = await redisClient.get(cacheKey)
  if (cached) {
    let cachedResult: LookAheadResult
    try {
      cachedResult = JSON.parse(cached) as LookAheadResult
    } catch {
      // Corrupted cache entry — fall through to LLM call
      cachedResult = { filteredOutput: truncatedInput, fromCache: true, tokens: { prompt: 0, completion: 0 } }
    }

    // Publish cache-hit event for monitor display
    await onEvent({
      event: "edge:filter:complete",
      edgeId,
      sourceNodeId,
      targetNodeId,
      rawInput: truncatedInput,
      filteredOutput: cachedResult.filteredOutput,
      tokens: { prompt: 0, completion: 0 },
      fromCache: true,
    })

    return { ...cachedResult, fromCache: true, tokens: { prompt: 0, completion: 0 } }
  }

  // Cache miss — use pre-resolved model or resolve on demand
  const filterModel = params.filterModel ?? await resolveFilterModel(userId)
  const systemPrompt = buildFilterSystemPrompt(filterInstruction, downstreamSchema)

  const llmResult = await callLLM({
    userId,
    model: filterModel,
    system: systemPrompt,
    prompt: truncatedInput,
    signal: params.signal,
    // No onChunk — filter calls are final-result only (locked decision: no streaming for filter)
  })

  const result: LookAheadResult = {
    filteredOutput: llmResult.text,
    fromCache: false,
    tokens: {
      prompt: llmResult.usage.promptTokens,
      completion: llmResult.usage.completionTokens,
    },
  }

  // Cache result (no TTL — content hash guarantees correctness across re-runs)
  // Simple set without NX/EX flags to avoid ioredis TypeScript overload issues (Pitfall 6)
  await redisClient.set(cacheKey, JSON.stringify(result))

  // Publish completed filter event AFTER callLLM returns (Pitfall 5 — avoid onFinish race)
  await onEvent({
    event: "edge:filter:complete",
    edgeId,
    sourceNodeId,
    targetNodeId,
    rawInput: truncatedInput,
    filteredOutput: llmResult.text,
    tokens: {
      prompt: llmResult.usage.promptTokens,
      completion: llmResult.usage.completionTokens,
    },
    fromCache: false,
  })

  return result
}

// ---------------------------------------------------------------------------
// Cache key builder
// ---------------------------------------------------------------------------

/**
 * Builds a content-hash Redis cache key for look-ahead results.
 *
 * Key format: `lookahead:{userId}:{sha256hex}`
 * - userId namespaces cache per user (different BYOK keys = different model outputs)
 * - SHA-256 of (input + instruction + schema) ensures cache correctness
 * - No runId or timestamp — content hash is the only identifier (Pitfall 4)
 */
export function buildCacheKey(
  userId: string,
  input: string,
  instruction: string | null,
  schema: string | null
): string {
  const hash = createHash("sha256")
    .update(userId)
    .update(input)
    .update(instruction ?? "")
    .update(schema ?? "")
    .digest("hex")
  return `lookahead:${userId}:${hash}`
}

// ---------------------------------------------------------------------------
// System prompt builder
// ---------------------------------------------------------------------------

/**
 * Builds the combined system prompt for the filter LLM call.
 *
 * Combines user filter instruction + schema normalization into a single call
 * (one LLM call per edge, not two — locked decision).
 */
export function buildFilterSystemPrompt(
  instruction: string | null,
  schema: string | null
): string {
  const parts: string[] = [
    "You are a data filter. Transform the input text as instructed.",
    "Return ONLY the transformed output — no explanation, no preamble.",
  ]

  if (instruction) {
    parts.push(`\nUser instruction: ${instruction}`)
  }

  if (schema) {
    parts.push(`\nOutput schema (JSON): ${schema}`)
    parts.push("Ensure your output matches this schema exactly. Fill missing fields with null.")
  }

  if (!instruction && !schema) {
    parts.push("\nPass through the most relevant context for the next agent.")
  }

  return parts.join("\n")
}

// ---------------------------------------------------------------------------
// Filter model resolver
// ---------------------------------------------------------------------------

/**
 * Queries the user's BYOK credentials to select the best available filter model.
 *
 * Priority: NVIDIA (free) → OpenAI (gpt-4o-mini) → Anthropic (DEFAULT_ANTHROPIC_MODEL).
 * Only reads provider column — no key decryption needed for model selection.
 *
 * Falls back to gpt-4o-mini if no keys found (callLLM will fail gracefully with
 * a user-facing error about missing credentials).
 */
/**
 * Detects trivial pass-through filter instructions that don't transform data.
 * Instructions like "Pass output to next node" waste a full LLM call to return
 * the input unchanged. Short-circuit these with a regex check.
 */
export function isTrivialFilterInstruction(instruction: string): boolean {
  const trimmed = instruction.trim()
  if (trimmed.length > 100) return false // Long instructions likely have real intent
  return TRIVIAL_FILTER_PATTERNS.some((p) => p.test(trimmed))
}

export async function resolveFilterModel(userId: string): Promise<string> {
  const credentials = await db
    .select({ provider: encryptedCredentials.provider })
    .from(encryptedCredentials)
    .where(eq(encryptedCredentials.userId, userId))

  const providers = new Set(credentials.map((c) => c.provider))

  // Prefer NVIDIA (free tier), then OpenAI, then Anthropic
  for (const preferred of ["nvidia", "openai", "anthropic"] as const) {
    if (providers.has(preferred)) {
      // eslint-disable-next-line security/detect-object-injection -- preferred is a const literal, not user input
      return FILTER_MODELS[preferred]!
    }
  }

  // No BYOK keys at all — return default (callLLM will surface the error to the user)
  return "gpt-4o-mini"
}
