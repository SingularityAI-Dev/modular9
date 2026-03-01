---
phase: 04-ai-look-ahead-system
plan: 01
subsystem: execution-engine
tags: [look-ahead-filter, llm-gateway, redis-cache, worker, types, plugin-registry]
dependency_graph:
  requires:
    - 03-02 (llm-gateway.ts with callLLM)
    - 03-03 (execution worker with BullMQ + Redis)
    - 02-01 (plugin registry with loadSkillContent)
  provides:
    - runLookAheadFilter() for inter-node data filtering
    - edge:filter:complete SSE event type for monitor UI
    - EdgeFilterLog interface for persistence
    - LookAheadEdgeData shape for React Flow custom edges
    - inputSchema field on SkillDefinition for schema normalization
  affects:
    - 04-02 (monitor UI will consume edge:filter:complete events)
    - 04-03 (canvas edges will use LookAheadEdgeData shape)
tech_stack:
  added: []
  patterns:
    - SHA-256 content-hash Redis cache (no TTL) via node:crypto
    - Discriminated union extension pattern for ExecutionEvent
    - nodeOutputs Map<string, string> for fan-out DAG data routing
    - Separate look-ahead token tracking (not counted toward checkTokenLimit)
    - Per-edge filter loop with downstream inputSchema resolution
key_files:
  created:
    - src/lib/execution/look-ahead-filter.ts
  modified:
    - src/types/execution.ts
    - src/types/plugin.ts
    - src/lib/plugins/registry.ts
    - src/workers/execution.worker.ts
decisions:
  - "Pass-through fast path when both filterInstruction and downstreamSchema are null — zero LLM calls, zero cost"
  - "Look-ahead tokens tracked separately in totalLookAheadTokens — NOT fed to checkTokenLimit (Pitfall 7)"
  - "nodeOutputs Map<string, string> replaces linear previousOutput — supports fan-out topologies"
  - "filteredInputs Map<string, string> carries post-filter output to downstream nodes separately from nodeOutputs"
  - "No streaming for filter LLM calls (callLLM without onChunk) — final result only per locked decision"
  - "Cache set without NX/EX flags — avoids ioredis TypeScript overload conflict (Pitfall 6)"
  - "inputSchema extracted from skill frontmatter with JSON.parse validation — invalid JSON silently becomes null"
metrics:
  duration: 4 minutes
  completed: 2026-03-01
  tasks_completed: 2
  files_modified: 5
---

# Phase 4 Plan 01: Look-Ahead Filter Engine Summary

**One-liner:** LLM-powered look-ahead filter engine with SHA-256 Redis caching, 8K token truncation, inputSchema normalization, and fan-out DAG support via nodeOutputs Map.

## What Was Built

### Task 1: Look-Ahead Filter Module and Types (commit: 8909f85)

Created `src/lib/execution/look-ahead-filter.ts` — the core filter module with:

- **`runLookAheadFilter()`**: Main filter function. Fast-path skip when no filter/schema. Truncates upstream output at 8K token ceiling (32K chars). Checks Redis cache before LLM call. Calls cheapest available BYOK model. Caches result. Publishes `edge:filter:complete` SSE event.
- **`buildCacheKey()`**: SHA-256 hash of `userId + input + instruction + schema` → `lookahead:{userId}:{hex}`. No TTL — content hash guarantees correctness.
- **`buildFilterSystemPrompt()`**: Combines user filter instruction and downstream JSON schema into one system prompt. Handles instruction-only, schema-only, and combined cases.
- **`resolveCheapestModel()`**: Queries `encryptedCredentials` table (provider column only — no decryption). Prefers OpenAI (gpt-4o-mini) → Anthropic (claude-3-5-haiku-20241022) → fallback to gpt-4o-mini.

Extended `src/types/execution.ts`:
- Added `edge:filter:complete` variant to `ExecutionEvent` discriminated union with `edgeId`, `sourceNodeId`, `targetNodeId`, `rawInput`, `filteredOutput`, `tokens`, `fromCache` fields.
- Added optional `lookAheadTokens` field to `run:complete` event variant.
- Added `EdgeFilterLog` interface for persistence alongside `NodeLog`.

Extended `src/types/plugin.ts`:
- Added `inputSchema?: string | null` to `SkillDefinition` type.

Extended `src/lib/plugins/registry.ts`:
- `loadSkillContent()` now extracts `inputSchema` from skill YAML frontmatter.
- Validates extracted value is parseable JSON; silently sets `null` on invalid JSON.
- Supports both single-quoted and double-quoted YAML string literal formats.

### Task 2: Worker Integration (commit: 9d9b426)

Refactored `src/workers/execution.worker.ts`:

- **`nodeOutputs: Map<string, string>`** replaces linear `previousOutput: string | null`. Maps `nodeId → output text`. Supports fan-out topologies.
- **`filteredInputs: Map<string, string>`** stores look-ahead-filtered output per target node. Built by iterating outgoing edges after each node completes.
- **`totalLookAheadTokens`** counter tracks filter LLM costs separately — NOT fed to `checkTokenLimit()` (per Pitfall 7 in research).
- **`edgeFilterLogs: EdgeFilterLog[]`** accumulates per-edge filter activity.
- **Root node input**: `payload != null ? JSON.stringify(payload) : null` — supports webhook/chat trigger payloads.
- **Per-edge filter loop**: After each `runAgentNode()` call, iterates outgoing edges, resolves downstream `inputSchema`, calls `runLookAheadFilter()`, stores result in `filteredInputs`.
- **Join node handling**: Multiple incoming edges → concatenate filtered inputs with `\n\n` separator.
- **`lookAheadTokens` in `run:complete`**: Filter cost reported separately for monitor display.
- Added `getOutgoingEdges()` and `getIncomingEdges()` DAG topology helpers.

## Deviations from Plan

None — plan executed exactly as written.

## Self-Check

Files created:
- `src/lib/execution/look-ahead-filter.ts` — exists
- `.planning/phases/04-ai-look-ahead-system/04-01-SUMMARY.md` — this file

Files modified:
- `src/types/execution.ts` — edge:filter:complete present
- `src/types/plugin.ts` — inputSchema present
- `src/lib/plugins/registry.ts` — inputSchema extraction present
- `src/workers/execution.worker.ts` — runLookAheadFilter integrated, nodeOutputs Map present

TypeScript: compiles cleanly (npx tsc --noEmit — no errors)

Commits:
- 8909f85: feat(04-01): create look-ahead filter module with types and plugin inputSchema
- 9d9b426: feat(04-01): integrate look-ahead filter into execution worker
