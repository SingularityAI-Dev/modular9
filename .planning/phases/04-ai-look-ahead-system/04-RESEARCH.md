# Phase 4: AI Look-Ahead System - Research

**Researched:** 2026-02-28
**Domain:** LLM-powered inter-node data filtering, Redis content-hash caching, React Flow custom edges, Vercel AI SDK structured output
**Confidence:** HIGH (core stack verified; prompt template is discretionary)

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

#### Filter Visibility in Monitor
- Side-by-side diff view in edge cards: raw upstream output on the left, filtered result on the right. Users can see exactly what the filter changed.
- Separate edge cards in the execution monitor timeline, placed between the upstream and downstream node cards. Each edge card is visually distinct with an accent color (indigo/purple) and filter/funnel icon.
- Final result only — no token-by-token streaming for filter calls. The edge card appears with the completed result once the filter finishes. Filter calls are utility work, not something users watch character-by-character.
- Subtle accent color (indigo/purple) + filter/funnel icon distinguishes edge cards from node cards in the timeline. Not a drastically different design — same card structure, just tinted.

#### Edge Interaction UX
- Click-to-edit on edge: clicking an edge line on the canvas opens an inline popover with a text area for the filter instruction. Lightweight, stays in the flow.
- Off by default, opt-in: edges pass data raw unless the user clicks and adds a filter instruction. Simple workflows stay simple, no LLM cost on unfiltered edges.
- Inline badge/icon: a small funnel icon appears at the midpoint of edges that have an active filter. Edges without filters have no icon. Clicking the icon opens the config popover.
- Instruction-only popover: text area for the natural language filter instruction + enable/disable toggle. No schema preview or cost estimate in the popover — keep it minimal and fast.

#### Caching & Cost Display
- Badge on edge card for cache hits: "Cached" badge + $0.00 cost. Card still appears in the timeline so the user sees data was filtered, just not re-processed.
- Cost displayed in edge card only: each edge card shows token count and estimated cost. The monitor header shows running total including look-ahead costs. No cost figures on the canvas itself.
- Content hash only — no TTL: cache keyed by hash of (upstream output + filter instruction + downstream schema). Identical input always returns cached result. No time-based expiry.
- Cheapest available model powers filter calls: always use the fastest/cheapest model from the user's BYOK keys (e.g., gpt-4o-mini, claude-3-5-haiku). Look-ahead is utility work — speed and cost matter more than quality.

#### Schema Mapping Behavior
- Best-effort mapping via LLM: the filter reshapes upstream data to match the downstream node's expected input schema. Missing fields filled with nulls/empty and flagged. No hard failure on mismatch.
- Plugin skill metadata is the schema source: each skill in the plugin spec declares an optional `inputSchema`. If absent, the filter uses a generic "pass relevant context" instruction. No user configuration required.
- Independent filters per edge on fan-out: when a node connects to multiple downstream nodes, each edge gets its own filter call tailored to that specific downstream node's needs.
- Combined single LLM call: user filter instruction and schema normalization are combined into one prompt. Example: "Extract only emails (user instruction), format as {emails: string[]} (schema)". One call does both.

### Claude's Discretion
- Exact LLM prompt template for filter + schema normalization
- Content hash algorithm (SHA-256 vs xxhash)
- Redis key structure for cache entries
- Popover positioning and animation behavior
- Edge icon SVG design and hover states
- How to select "cheapest available model" from user's BYOK keys
- Token cost estimation formula per provider

### Deferred Ideas (OUT OF SCOPE)

None — discussion stayed within phase scope
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| LOOK-01 | LLM-powered filter between connected nodes summarizes/filters upstream output for downstream needs | `callLLM` in `llm-gateway.ts` is the integration point; new `callLookAheadFilter()` function wraps it with combined instruction+schema prompt; runs inside BullMQ worker between nodes |
| LOOK-02 | Hard token ceiling (default 8K) on payload entering any look-ahead call | Character-based truncation (÷4 approximation) applied to upstream output before building prompt; no external tokenizer needed; existing `limits.ts` pattern to follow |
| LOOK-03 | Look-ahead results cached by content hash + user namespace in Redis | SHA-256 hash of (upstream output + filter instruction + downstream schema JSON) as key; existing `ioredis` client in worker; key pattern `lookahead:{userId}:{sha256hash}` with no TTL |
| LOOK-04 | Per-edge token cost surfaced in execution monitor | New `edge:filter:complete` SSE event type added to `ExecutionEvent` union in `types/execution.ts`; `useExecutionStream` hook extended to handle it; new `EdgeFilterCard` component renders in monitor timeline |
| LOOK-05 | Look-ahead performs schema normalization — maps upstream output to downstream input schema | Plugin `inputSchema` field added to skill frontmatter (optional JSON/YAML); registry reads it at load time; injected into filter prompt alongside user instruction |
| MNTR-04 | User can see look-ahead filter activity and decisions | Edge filter cards in monitor timeline show raw input, filtered output side-by-side with diff coloring; "Cached" badge on cache hits; token cost and estimated USD per edge |
</phase_requirements>

---

## Summary

Phase 4 adds an LLM-powered look-ahead filter that runs between each connected node pair during execution. The filter intercepts the upstream node's output, optionally applies a user-defined instruction, maps the data to the downstream node's declared input schema, and passes the normalized result forward. The system is opt-in per edge, cached by content hash, and fully visible in the execution monitor.

The architecture slots cleanly into the existing BullMQ worker (`execution.worker.ts`). Between each `runAgentNode()` call, the worker checks whether the edge has a filter instruction or whether the downstream plugin declares an `inputSchema`. If either is true, it calls a new `runLookAheadFilter()` function that builds a combined prompt, calls the LLM gateway (cheapest available model), stores the result in Redis, and publishes an `edge:filter:complete` SSE event for the monitor. Cache hits skip the LLM call entirely and publish a cached variant of the event.

The canvas gains a custom React Flow edge type (`LookAheadEdge`) that renders a clickable funnel icon at the edge midpoint when a filter is configured. Clicking opens a lightweight popover for editing the filter instruction and toggling it on/off. Edge data is stored in React Flow's `edge.data` object and persisted with the workflow canvas JSON in PostgreSQL.

**Primary recommendation:** Integrate the look-ahead filter as a worker-side step between existing node execution calls; reuse `callLLM` from `llm-gateway.ts` with a new wrapper; extend the SSE event union and monitor UI incrementally; add `inputSchema` to skill frontmatter as the schema source.

---

## Standard Stack

### Core

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `ai` (Vercel AI SDK) | ^6.0.104 (already installed) | LLM call for filter + schema normalization via `generateText` with `Output.object()` | Already integrated in gateway; v6 unifies `generateObject` into `generateText` with output parameter |
| `ioredis` | ^5.10.0 (already installed) | Content-hash cache store and lookup in Redis | Already used for pub/sub and cancel-key in worker; same connection factory reusable |
| `@xyflow/react` | ^12.10.1 (already installed) | Custom edge type (`LookAheadEdge`) with `EdgeLabelRenderer` for popover + funnel icon | Already rendering the canvas; `edgeTypes` prop accepts module-scoped custom edge map |
| `node:crypto` | Built-in Node.js | SHA-256 hash for cache key generation | Zero dependency; `crypto.createHash('sha256').update(data).digest('hex')` is one-liner; already used for HMAC in webhook route |
| `zod` | ^4.3.6 (already installed) | Runtime schema for `inputSchema` validation in plugin frontmatter | Already used for `PluginManifestSchema`; consistent validation pattern |

### Supporting

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `react-markdown` + `remark-gfm` | already installed | Render diff output in EdgeFilterCard | Reuse from `ExecutionCard`; diff coloring via CSS classes on pre-split lines |
| `lucide-react` | ^0.575.0 (already installed) | Funnel icon for edge midpoint badge and edge card header | `Filter` icon from lucide is the standard funnel; already used throughout UI |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| SHA-256 via node:crypto | xxhash (npm package) | xxhash is faster for very large strings but adds a dependency; SHA-256 is sufficient at 8K ceiling and zero install cost |
| `generateText` with structured output | `generateObject` | `generateObject` is deprecated in v6; `generateText` + `Output.object()` is the v6 pattern |
| Character-count truncation (÷4) | tiktoken / js-tiktoken | Accurate token counting requires provider-specific tokenizer (tiktoken for OpenAI, separate for Anthropic); ÷4 character estimate is close enough for a hard ceiling; adding tokenizer is a dependency with no meaningful accuracy gain for truncation |
| Edge data in React Flow `edge.data` | Separate DB table for edge config | Canvas is already persisted as JSONB blob in `workflows.canvas`; edge config stored in `edge.data` persists automatically with the canvas save — no schema migration for MVP |

**Installation:**

No new packages required. All dependencies are already installed.

---

## Architecture Patterns

### Recommended Project Structure

```
src/
├── lib/
│   └── execution/
│       ├── agent-runner.ts          # Existing — unchanged
│       ├── look-ahead-filter.ts     # NEW — filter logic, cache, hash, truncation
│       ├── llm-gateway.ts           # Existing — reused via callLLM()
│       ├── limits.ts                # Existing — unchanged
│       ├── dag.ts                   # Existing — unchanged
│       └── queue.ts                 # Existing — unchanged
├── types/
│   ├── execution.ts                 # EXTENDED — add edge:filter:* events to union
│   └── plugin.ts                    # EXTENDED — add optional inputSchema to SkillDefinition
├── plugins/
│   └── {plugin-id}/
│       └── skills/
│           └── {skill}.md           # EXTENDED — optional inputSchema in frontmatter
├── workers/
│   └── execution.worker.ts          # EXTENDED — call runLookAheadFilter between nodes
├── components/
│   └── canvas/
│       ├── edges/
│       │   ├── look-ahead-edge.tsx  # NEW — custom React Flow edge with popover
│       │   └── edge-filter-card.tsx # NEW — monitor card for filter activity
│       ├── execution-monitor.tsx    # EXTENDED — render EdgeFilterCard in timeline
│       └── canvas-shell.tsx         # EXTENDED — register edgeTypes, updateEdgeData action
└── lib/
    └── canvas/
        └── store.ts                 # EXTENDED — add updateEdgeData action
```

### Pattern 1: Look-Ahead Filter in Worker

**What:** Between each node execution in the DAG loop, check if the edge between the completed node and the next node has a filter instruction or if the downstream node's skill has an `inputSchema`. If either is true, run the filter.

**When to use:** Between every node pair during execution; skipped entirely if neither filter instruction nor schema exists.

**Example:**

```typescript
// src/lib/execution/look-ahead-filter.ts
import { createHash } from "node:crypto"
import { Redis } from "ioredis"
import { callLLM } from "@/lib/execution/llm-gateway"
import type { ExecutionEvent } from "@/types/execution"

const LOOK_AHEAD_TOKEN_CEILING = 8000 // LOOK-02
const CHARS_PER_TOKEN_ESTIMATE = 4    // ÷4 heuristic: safe over-estimate

export interface LookAheadParams {
  edgeId: string
  sourceNodeId: string
  targetNodeId: string
  upstreamOutput: string
  filterInstruction: string | null   // from edge.data.filterInstruction
  downstreamSchema: string | null    // from plugin skill inputSchema
  userId: string
  redisClient: Redis
  onEvent: (event: ExecutionEvent) => Promise<void>
}

export interface LookAheadResult {
  filteredOutput: string
  fromCache: boolean
  tokens: { prompt: number; completion: number }
}

export async function runLookAheadFilter(params: LookAheadParams): Promise<LookAheadResult> {
  const { edgeId, upstreamOutput, filterInstruction, downstreamSchema, userId, redisClient } = params

  // Skip entirely if no filter instruction and no schema
  if (!filterInstruction && !downstreamSchema) {
    return { filteredOutput: upstreamOutput, fromCache: false, tokens: { prompt: 0, completion: 0 } }
  }

  // LOOK-02: Hard-truncate payload before building prompt
  const maxChars = LOOK_AHEAD_TOKEN_CEILING * CHARS_PER_TOKEN_ESTIMATE
  const truncatedInput = upstreamOutput.length > maxChars
    ? upstreamOutput.slice(0, maxChars) + "\n\n[TRUNCATED — input exceeded 8K token ceiling]"
    : upstreamOutput

  // Build combined prompt (user instruction + schema normalization in one call)
  const systemPrompt = buildFilterSystemPrompt(filterInstruction, downstreamSchema)

  // LOOK-03: Content-hash cache key (no TTL)
  const cacheKey = buildCacheKey(userId, truncatedInput, filterInstruction, downstreamSchema)

  // Cache lookup
  const cached = await redisClient.get(cacheKey)
  if (cached) {
    const result = JSON.parse(cached) as LookAheadResult
    await params.onEvent({
      event: "edge:filter:complete",
      edgeId,
      rawInput: truncatedInput,
      filteredOutput: result.filteredOutput,
      tokens: { prompt: 0, completion: 0 },
      fromCache: true,
    })
    return { ...result, fromCache: true }
  }

  // LLM call — cheapest available model resolved separately
  const cheapestModel = await resolveCheapestModel(userId)
  const llmResult = await callLLM({
    userId,
    model: cheapestModel,
    system: systemPrompt,
    prompt: truncatedInput,
  })

  // Cache the result (no TTL — content hash guarantees correctness)
  const resultToCache: LookAheadResult = {
    filteredOutput: llmResult.text,
    fromCache: false,
    tokens: llmResult.usage,
  }
  await redisClient.set(cacheKey, JSON.stringify(resultToCache))

  // Publish SSE event for monitor
  await params.onEvent({
    event: "edge:filter:complete",
    edgeId,
    rawInput: truncatedInput,
    filteredOutput: llmResult.text,
    tokens: llmResult.usage,
    fromCache: false,
  })

  return resultToCache
}

function buildCacheKey(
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

function buildFilterSystemPrompt(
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
```

### Pattern 2: Custom React Flow Edge with EdgeLabelRenderer

**What:** A custom edge component that renders the standard smoothstep path plus an `EdgeLabelRenderer` portal at the edge midpoint. The portal contains either a funnel icon badge (when filter is configured) or nothing (when no filter). Clicking the badge opens a Popover.

**When to use:** Registered as `edgeTypes.lookahead` on the `<ReactFlow>` component. All edges created via `onConnect` should be assigned type `'lookahead'` as the default edge type.

**Example:**

```typescript
// src/components/canvas/edges/look-ahead-edge.tsx
'use client'
import { getSmoothStepPath, EdgeLabelRenderer, BaseEdge, useReactFlow } from '@xyflow/react'
import type { EdgeProps } from '@xyflow/react'
import { Filter } from 'lucide-react'

// CRITICAL: edgeTypes MUST be defined at module scope (same rule as nodeTypes)
// to prevent React Flow from re-mounting all edges on every render.

export interface LookAheadEdgeData {
  filterInstruction: string | null
  filterEnabled: boolean
}

export function LookAheadEdge({
  id,
  sourceX, sourceY, targetX, targetY,
  sourcePosition, targetPosition,
  data,
}: EdgeProps) {
  const { setEdges } = useReactFlow()
  const edgeData = data as unknown as LookAheadEdgeData

  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX, sourceY, sourcePosition,
    targetX, targetY, targetPosition,
  })

  const hasFilter = edgeData?.filterInstruction && edgeData?.filterEnabled

  return (
    <>
      <BaseEdge path={edgePath} />
      {hasFilter && (
        <EdgeLabelRenderer>
          <div
            style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)` }}
            className="absolute pointer-events-all nodrag nopan"
          >
            {/* Funnel badge — click opens popover */}
            <button className="...">
              <Filter className="size-3" />
            </button>
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  )
}
```

### Pattern 3: Extending SSE Event Union

**What:** Add `edge:filter:complete` and `edge:filter:start` to the `ExecutionEvent` discriminated union in `types/execution.ts`. The worker publishes these; `useExecutionStream` handles them; the monitor renders `EdgeFilterCard` between node cards.

**When to use:** Every time the worker finishes (or skips via cache) a look-ahead filter call.

**Example:**

```typescript
// Extension to src/types/execution.ts
export type ExecutionEvent =
  | { event: "node:start"; nodeId: string; nodeName: string }
  | { event: "node:chunk"; nodeId: string; textDelta: string }
  | { event: "node:complete"; nodeId: string; output: string; tokens: TokenUsage; durationMs: number }
  | { event: "node:error"; nodeId: string; error: string }
  | { event: "run:complete"; runId: string; totalTokens: TokenUsage }
  | { event: "run:error"; runId: string; error: string }
  // NEW Phase 4 events:
  | {
      event: "edge:filter:complete"
      edgeId: string          // React Flow edge ID (source-target)
      rawInput: string        // Upstream output before filtering
      filteredOutput: string  // Output after LLM filter
      tokens: TokenUsage      // { prompt: 0, completion: 0 } on cache hit
      fromCache: boolean      // true = cache hit, false = LLM called
    }
```

### Pattern 4: Cheapest Model Resolution

**What:** Query the user's BYOK credentials to determine which providers have keys, then select the cheapest known model for that provider.

**When to use:** At the start of each look-ahead filter call. Cached per-run to avoid DB round trips.

**Example:**

```typescript
// In look-ahead-filter.ts
const CHEAP_MODELS: Record<string, string> = {
  openai: "gpt-4o-mini",
  anthropic: "claude-3-5-haiku-20241022",
}

async function resolveCheapestModel(userId: string): Promise<string> {
  // Check which providers have keys (reuse existing credential query pattern)
  const credentials = await db.query.encryptedCredentials.findMany({
    where: eq(encryptedCredentials.userId, userId),
    columns: { provider: true },
  })
  const providers = credentials.map((c) => c.provider)
  // Prefer OpenAI (gpt-4o-mini) as default cheapest; fall back to Anthropic
  for (const preferred of ["openai", "anthropic"]) {
    if (providers.includes(preferred)) return CHEAP_MODELS[preferred]!
  }
  // No keys at all — fallback that will fail gracefully in callLLM
  return "gpt-4o-mini"
}
```

### Pattern 5: inputSchema in Skill Frontmatter

**What:** Extend skill markdown frontmatter with an optional `inputSchema` field (JSON string or inline YAML object). The registry parser extracts it; it's passed to the look-ahead filter as `downstreamSchema`.

**When to use:** Plugin authors add `inputSchema` when their skill expects structured input. Most skills won't have it — the filter still runs on instruction alone.

**Example skill frontmatter:**

```yaml
---
name: SEO Audit
description: Analyze content for SEO optimization opportunities
inputSchema: '{"keywords": "string[]", "url": "string", "content": "string"}'
---
```

### Anti-Patterns to Avoid

- **Calling look-ahead filter when neither instruction nor schema exists:** The filter is opt-in. When `filterInstruction === null` AND `inputSchema === null`, pass upstream output through raw — zero LLM calls, zero cost.
- **Defining `edgeTypes` inside the component:** Same critical pitfall as `nodeTypes` — React Flow remounts all edges on every render. Always define at module scope.
- **Using `edge.id` from React Flow directly as cache key:** Edge IDs are not stable across workflow reloads. The cache key MUST be hash-based on content, not ID-based.
- **Streaming look-ahead results:** The decision is locked — final result only. Don't add `onChunk` callbacks to the filter's `callLLM` invocation.
- **Blocking the worker for token counting:** Use the character ÷4 estimate for truncation. Don't import tiktoken or make external calls to count tokens before the LLM call.
- **Storing filter instruction server-side only:** Filter instructions live in `edge.data` in the React Flow canvas state — persisted automatically with the JSONB canvas blob. No separate DB table or API route needed.
- **Fan-out with a single shared filter call:** Each outgoing edge from a fan-out node gets its OWN filter call with its own target schema. The worker must iterate over all outgoing edges for the current node, not just the `previousOutput` chain.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| SHA-256 content hash | Custom checksum or fingerprint | `node:crypto` `createHash('sha256')` | Built-in; no dependency; already used in webhook HMAC route |
| LLM-call-for-filter | New LLM client | `callLLM()` from `llm-gateway.ts` | Already handles BYOK resolution, credential decryption, fresh-instance isolation (EXEC-05), provider inference |
| Cache store | Custom in-memory Map | `ioredis` (already in worker) | Redis persists across worker restarts; cross-process safe; existing client factory in worker |
| Popover UI | Custom CSS dropdown | Radix `Popover` via shadcn | Already installed (`radix-ui` in package.json); consistent with existing UI patterns in triggers-popover.tsx |
| Edge path rendering | Custom SVG path | `BaseEdge` + `getSmoothStepPath` from `@xyflow/react` | Handles all smoothstep geometry; consistent with default edge rendering |
| Midpoint label positioning | Manual geometry | `EdgeLabelRenderer` with transform from `getSmoothStepPath` labelX/labelY | Handles coordinate space conversion (flow → screen) automatically |

**Key insight:** The entire filter pipeline reuses existing infrastructure. `callLLM` handles the LLM side; `ioredis` handles caching; `node:crypto` handles hashing; React Flow handles edge rendering. Phase 4 is primarily integration and new event types.

---

## Common Pitfalls

### Pitfall 1: Fan-Out Topology — Filtering After DAG Sort
**What goes wrong:** The current worker iterates `sortedNodes` in order, passing `previousOutput` linearly. For a fan-out (one node → two downstream nodes), both downstream nodes receive the same `previousOutput`. But each edge to each downstream node may have different filter instructions and different target schemas. The linear `previousOutput` chain doesn't capture which edge delivered which output to which node.
**Why it happens:** Phase 3 only supports linear DAGs in practice (the DAG sort is correct for branching, but the data-passing is linear). Phase 4 must track per-node input rather than a single `previousOutput` variable.
**How to avoid:** Replace `previousOutput: string | null` with a `nodeOutputs: Map<string, string>` that maps nodeId → output text. When executing a node, look up its input from the outputs of its immediate predecessors. For fan-out, the look-ahead filter runs once per outgoing edge with the appropriate downstream schema.
**Warning signs:** Two downstream nodes from the same source receiving identical (unfiltered) input data, even when different filter instructions are configured.

### Pitfall 2: edgeTypes Module Scope (Same as nodeTypes)
**What goes wrong:** Defining `edgeTypes` inside a React component body causes React Flow to detect a new object reference on every render and remount all edges.
**Why it happens:** JavaScript object identity — `{} !== {}` — so React Flow sees a "new" edgeTypes on each render and tears down/rebuilds all edge components.
**How to avoid:** Define `const edgeTypes = { lookahead: LookAheadEdge }` at the top of `canvas-shell.tsx`, outside the component function, same as `nodeTypes`.
**Warning signs:** Popovers resetting state, edges flickering on node drag, or React DevTools showing `LookAheadEdge` unmounting/remounting unexpectedly.

### Pitfall 3: Canvas Save Losing Edge Data
**What goes wrong:** Edge `data` (filterInstruction, filterEnabled) is not persisted when the workflow saves.
**Why it happens:** The canvas JSONB blob is the serialized React Flow state. If `edges` are saved without their `data` payloads, filter config is lost on reload.
**How to avoid:** The existing canvas save in `actions/canvas.ts` saves the full canvas state (nodes + edges). Since edge config lives in `edge.data`, it persists automatically — no special handling needed. Verify by checking that `setEdges()` in `onConnect` creates edges with a default `data: { filterInstruction: null, filterEnabled: false }`.
**Warning signs:** Filter icons disappearing after page reload even though filters were configured.

### Pitfall 4: Redis Cache Key Including Worker-Local Data
**What goes wrong:** Including a timestamp, run ID, or random value in the cache key defeats the content-hash cache — every run is a cache miss.
**Why it happens:** Developers add run context to "namespace" the key more specifically, not realizing it invalidates caching.
**How to avoid:** Cache key = `lookahead:{userId}:{sha256(upstreamOutput + filterInstruction + schema)}`. Include userId for BYOK isolation (different user, different model, potentially different output). Nothing else.
**Warning signs:** Cache hit count always zero in execution monitor even on identical re-runs.

### Pitfall 5: Filter LLM Call Inside callLLM's onFinish Callback
**What goes wrong:** Using the `onFinish` callback in `callLLM` to publish the SSE event creates a race condition where the event publishes before the function returns the result.
**Why it happens:** `onFinish` fires inside the Vercel AI SDK's stream consumer before `callLLM` has returned to the caller.
**How to avoid:** Publish the `edge:filter:complete` SSE event AFTER `callLLM` returns (not in `onFinish`). Use the returned `result.text` and `result.usage` to populate the event payload.
**Warning signs:** Edge filter cards appearing in the monitor before the previous node card finishes, or incorrect token counts.

### Pitfall 6: ioredis TypeScript NX + EX Overload Conflict
**What goes wrong:** `redis.set(key, value, 'NX', 'EX', seconds)` causes a TypeScript type error in some ioredis versions because the NX and EX flags can't be combined in the overload signature.
**Why it happens:** ioredis TypeScript overloads are not exhaustive for all Redis SET flag combinations.
**How to avoid:** For the look-ahead cache (no TTL), use `redis.set(key, value)` without NX or EX — pure content-hash cache with no TTL is the locked decision. If NX is needed in future, use `redis.set(key, value, 'GET')` or separate exists check.
**Warning signs:** TypeScript build errors on the cache-set call.

### Pitfall 7: Token Ceiling Counts Filter Tokens Toward Workflow Limit
**What goes wrong:** Look-ahead filter tokens get counted against the per-workflow `tokenCeiling` in `checkTokenLimit`, potentially stopping execution early when heavy filtering is used.
**Why it happens:** The worker accumulates `totalTokens` across all LLM calls. If filter calls add to this total, they eat into the execution budget.
**How to avoid:** Track look-ahead tokens SEPARATELY from node tokens. The per-workflow ceiling (EXEC-04) governs node execution. Look-ahead is per-edge utility work. Add a separate `totalLookAheadTokens` counter in the worker — report it in the final `run:complete` event for display but do not feed it to `checkTokenLimit`.
**Warning signs:** Workflows with many filtered edges stopping with `TokenLimitExceededError` at unexpectedly low node counts.

---

## Code Examples

Verified patterns from official sources and existing codebase:

### SHA-256 Content Hash (node:crypto — already in codebase via webhook route)

```typescript
// Verified: node:crypto is already used in src/app/api/triggers/webhook/route.ts
import { createHash } from "node:crypto"

function buildCacheKey(userId: string, input: string, instruction: string | null, schema: string | null): string {
  return `lookahead:${userId}:` + createHash("sha256")
    .update(input)
    .update(instruction ?? "")
    .update(schema ?? "")
    .digest("hex")
}
```

### Redis Cache Set and Get (ioredis — existing worker pattern)

```typescript
// Cache get
const cached = await redisClient.get(cacheKey)
if (cached) {
  return JSON.parse(cached) as LookAheadResult
}

// Cache set (no TTL — content hash guarantees freshness)
await redisClient.set(cacheKey, JSON.stringify(result))
```

### Vercel AI SDK v6 — generateText (existing callLLM already uses streamText; for filter use non-streaming generateText)

```typescript
// Source: https://ai-sdk.dev/docs/ai-sdk-core/generating-structured-data
// Note: generateObject is DEPRECATED in v6. Use generateText or generateText with Output.object()
// For the filter (text output, not structured JSON), plain generateText is correct:
import { generateText } from "ai"

const { text, usage } = await generateText({
  model: modelInstance,
  system: systemPrompt,
  prompt: upstreamOutput,
})
// usage.inputTokens / usage.outputTokens (v6 field names — same as callLLM)
```

### React Flow Custom Edge with EdgeLabelRenderer

```typescript
// Source: https://reactflow.dev/examples/edges/custom-edges
import { getSmoothStepPath, EdgeLabelRenderer, BaseEdge } from '@xyflow/react'
import type { EdgeProps } from '@xyflow/react'

export function LookAheadEdge({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data }: EdgeProps) {
  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition,
  })
  return (
    <>
      <BaseEdge path={edgePath} />
      <EdgeLabelRenderer>
        <div
          className="absolute pointer-events-all nodrag nopan"
          style={{ transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)` }}
        >
          {/* Funnel icon or popover trigger here */}
        </div>
      </EdgeLabelRenderer>
    </>
  )
}
```

### Worker Integration Point — Where Filter Slots In

```typescript
// In execution.worker.ts — AFTER runAgentNode completes for a node,
// BEFORE passing output to the next node:

const result = await runAgentNode({ node, previousOutput: nodeInput, ... })
nodeOutputs.set(node.id, result.text)

// For each outgoing edge from this node:
for (const outEdge of getOutgoingEdges(node.id, edges)) {
  const targetNode = getNode(outEdge.target)
  const edgeData = outEdge.data as LookAheadEdgeData | undefined
  const downstreamSchema = await loadSkillInputSchema(targetNode) // from plugin metadata

  const filterResult = await runLookAheadFilter({
    edgeId: outEdge.id,
    sourceNodeId: node.id,
    targetNodeId: outEdge.target,
    upstreamOutput: result.text,
    filterInstruction: edgeData?.filterEnabled ? (edgeData?.filterInstruction ?? null) : null,
    downstreamSchema,
    userId,
    redisClient: pubClient,
    onEvent: publish,
  })
  filteredOutputs.set(outEdge.target, filterResult.filteredOutput)
}
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `generateObject()` for structured LLM output | `generateText()` with `Output.object({ schema })` | AI SDK v6 (installed) | `generateObject` is deprecated; use `generateText` for text filter output; use `Output.object` if structured JSON schema output is needed |
| Passing `previousOutput` as linear string | `Map<nodeId, string>` for per-node outputs | Phase 4 (now) | Required for fan-out topologies where one node feeds multiple downstream nodes via separate filter chains |
| No edge-level metadata | `edge.data` in React Flow with custom typed shape | Phase 4 (now) | Filter instructions and enable state persist with canvas JSONB; no new DB columns needed |

**Deprecated/outdated:**
- `generateObject`: Deprecated in AI SDK v6. Replaced by `generateText({ output: Output.object({ schema }) })` for structured output. For plain-text filtering (our primary use case), `generateText` without `Output.object` is correct.

---

## Open Questions

1. **Fan-out worker refactor scope**
   - What we know: The current worker uses a simple `previousOutput` string threaded linearly through nodes. Fan-out (one → many) is valid in the canvas but was linear-only in Phase 3 data passing.
   - What's unclear: The extent to which Phase 3 already handles fan-out output routing (it topologically sorts correctly, but data routing is linear). The Phase 4 planner must confirm whether the worker needs a full `Map<nodeId, string>` refactor or whether fan-out is rare enough to defer.
   - Recommendation: Assume full refactor to `nodeOutputs: Map<string, string>` is needed. It's a contained change to the worker's loop and future-proofs data routing.

2. **inputSchema format in skill frontmatter**
   - What we know: Skill files use YAML frontmatter with `name`, `description` fields. The registry parses with a simple regex. A new `inputSchema` field is needed.
   - What's unclear: Whether to store inputSchema as a JSON string literal in YAML frontmatter, or as an inline YAML mapping. JSON string is safer (no YAML ambiguity); inline YAML requires more complex parsing.
   - Recommendation: Use a JSON string literal in frontmatter: `inputSchema: '{"field": "type"}'`. Registry reads the raw string and passes it directly to the filter prompt. Zod-validate the string at load time but don't fail — invalid JSON means no schema.

3. **Monitor timeline ordering with edge filter cards**
   - What we know: The current `useExecutionStream` hook stores `nodeLogs` in insertion order via a `Map<nodeId, NodeLogWithStreaming>`. Edge filter cards need to appear between the source node card and target node card.
   - What's unclear: The exact timeline ordering data structure. The planner should decide whether `EdgeFilterCard` entries go into the same `nodeLogs` Map (with synthetic edge IDs) or into a separate `edgeLogs` Map.
   - Recommendation: Use a separate ordered array `timelineItems: Array<{ type: 'node' | 'edge' } & (NodeLogWithStreaming | EdgeFilterLog)>` that the monitor renders in order. Items are appended in SSE event arrival order, which naturally interleaves node and edge events.

---

## Sources

### Primary (HIGH confidence)
- **Vercel AI SDK v6 docs** (`https://ai-sdk.dev/docs/ai-sdk-core/generating-structured-data`) — `generateText` with `Output.object` pattern; `generateObject` deprecation confirmed
- **React Flow docs** (`https://reactflow.dev/examples/edges/custom-edges`) — `EdgeLabelRenderer`, `BaseEdge`, `getSmoothStepPath`, `EdgeProps` API; `edgeTypes` registration pattern
- **Existing codebase** (`src/workers/execution.worker.ts`, `src/lib/execution/llm-gateway.ts`, `src/lib/execution/agent-runner.ts`, `src/types/execution.ts`) — Integration points confirmed by reading actual code
- **Node.js crypto docs** (built-in) — `createHash('sha256')` pattern; already used in `src/app/api/triggers/webhook/[workflowId]/route.ts`

### Secondary (MEDIUM confidence)
- **React Flow API reference** (`https://reactflow.dev/api-reference/react-flow#edge-types`) — edgeTypes prop registration; verified with custom edge example
- **ioredis GitHub** (`https://github.com/redis/ioredis`) — TypeScript NX+EX overload issue; `set(key, value)` without flags confirmed safe for no-TTL use case
- **Redis key naming conventions** (`https://kirillshevch.medium.com/redis-key-patterns-namespace-version-data-type-id-138ca62ce0d8`) — Colon-separated namespace pattern: `lookahead:{userId}:{hash}`

### Tertiary (LOW confidence)
- **Token-per-character estimate** (÷4) — Industry rule of thumb from multiple sources; not precisely verified for specific models. Acceptable as over-estimate for a hard ceiling enforcement use case.
- **gpt-4o-mini / claude-3-5-haiku as cheapest** — Based on known pricing as of research date; model pricing changes. Planner should make the model map easily configurable.

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all libraries already installed; API patterns verified from official docs and existing codebase
- Architecture: HIGH — integration points confirmed by reading actual worker and gateway code; SSE event extension is a clear additive change
- Pitfalls: HIGH for fan-out topology and edgeTypes scope (both confirmed from codebase reading); MEDIUM for Redis NX+EX (single source); LOW for model pricing accuracy

**Research date:** 2026-02-28
**Valid until:** 2026-03-28 (Vercel AI SDK v6 patterns stable; React Flow v12 API stable; ioredis patterns stable)
