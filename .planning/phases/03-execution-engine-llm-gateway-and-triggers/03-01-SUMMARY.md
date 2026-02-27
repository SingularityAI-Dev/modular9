---
phase: 03-execution-engine-llm-gateway-and-triggers
plan: 01
subsystem: database, execution
tags: [bullmq, ioredis, ai-sdk, drizzle-orm, typescript, postgres, dag, topological-sort]

# Dependency graph
requires:
  - phase: 02-canvas-plugin-system
    provides: React Flow canvas with nodes and edges — DAG input for topologicalSort
  - phase: 01-foundation
    provides: encryptedCredentials, decryptApiKey, db schema stub for executionHistory

provides:
  - Extended executionHistory table with source, tokenCeiling, tokenUsed, nodeLogs, errorMessage columns
  - New workflowTriggers table (id, workflowId, userId, type, config, enabled)
  - workflows table with tokenCeiling and timeoutMinutes columns
  - topologicalSort (Kahn's BFS algorithm) — deterministic DAG traversal, throws on cycles
  - checkTokenLimit + TokenLimitExceededError — per-run token ceiling enforcement
  - normalizeError — maps provider errors to safe user-readable strings
  - ExecutionEvent, NodeLog, RunStatus, ExecutionJobData shared TypeScript types
  - All Phase 3 npm packages installed (bullmq, ioredis, ai v6, @ai-sdk providers, react-markdown, fuse.js, nanoid)

affects:
  - 03-02-worker (needs topologicalSort, checkTokenLimit, normalizeError, ExecutionJobData)
  - 03-03-llm-gateway (needs ExecutionEvent types, llm-gateway.ts already created)
  - 03-04-api-routes (needs workflowTriggers schema, ExecutionJobData type)
  - 03-05-monitor-ui (needs ExecutionEvent union type for SSE consumption)
  - 03-06-triggers (needs workflowTriggers table, nanoid for webhook secret generation)

# Tech tracking
tech-stack:
  added:
    - bullmq ^5.70.1 — queue-backed execution, cron scheduling, job cancellation
    - ioredis ^5.10.0 — Redis client for BullMQ, peer dependency
    - ai ^6.0.104 — Vercel AI SDK v6, unified streamText for OpenAI + Anthropic
    - "@ai-sdk/openai" ^3.0.36 — OpenAI provider adapter (gpt-4o, gpt-4o-mini)
    - "@ai-sdk/anthropic" ^3.0.49 — Anthropic provider adapter (claude-3-5 series)
    - react-markdown ^10.1.0 — render LLM output as formatted markdown in monitor
    - remark-gfm ^4.0.1 — GitHub Flavored Markdown tables, code blocks
    - fuse.js ^7.1.0 — fuzzy matching for chat trigger workflow routing
    - nanoid ^5.1.6 — webhook secret token generation
    - react-resizable-panels ^4.6.5 — via shadcn resizable, for monitor bottom panel
  patterns:
    - Kahn's BFS topological sort for deterministic DAG execution ordering
    - TokenLimitExceededError custom error class with human-readable message pass-through
    - Error normalizer pattern — all errors consumed through single normalizeError function
    - ExecutionEvent discriminated union on 'event' field for SSE type safety
    - AI SDK v6 installed (v4 deprecated) — streamText API stable across versions

key-files:
  created:
    - src/types/execution.ts — RunStatus, NodeStatus, NodeLog, ExecutionEvent, ExecutionJobData
    - src/lib/execution/dag.ts — topologicalSort exports
    - src/lib/execution/limits.ts — checkTokenLimit, TokenLimitExceededError exports
    - src/lib/execution/error-normalizer.ts — normalizeError export
    - src/lib/execution/llm-gateway.ts — callLLM, inferProvider, LLMCallParams (auto-committed with Task 1)
    - src/components/ui/resizable.tsx — shadcn resizable component
    - drizzle/migrations/0001_safe_excalibur.sql — schema migration
  modified:
    - src/lib/db/schema.ts — extended executionHistory, added workflowTriggers, extended workflows
    - package.json — added all Phase 3 dependencies

key-decisions:
  - "AI SDK v6 installed (npm show ai version confirmed 6.0.104) — v4 was current in research but v6 shipped before execution; AI SDK v6 uses totalUsage.inputTokens/outputTokens (not usage.promptTokens) and chunk.text (not chunk.textDelta) — llm-gateway.ts accounts for v6 field names"
  - "llm-gateway.ts auto-committed with Task 1 due to git staging — no functional difference; included in schema commit because it was already present in execution/ dir from prior work"
  - "normalizeError covers both status-based and message-based provider detection — fallback message detection handles cases where Vercel AI SDK wraps errors without HTTP status code"

patterns-established:
  - "Pattern: All raw LLM provider errors consumed exclusively via normalizeError — never surface err.message directly (MNTR-05)"
  - "Pattern: topologicalSort is the single source of truth for execution order — worker and any future retry logic both call this function (EXEC-06)"
  - "Pattern: checkTokenLimit called before each node — allows execution to stop before a node starts, not after (prevents partial LLM calls that still cost tokens)"

requirements-completed: [EXEC-01, EXEC-04, EXEC-06, MNTR-05]

# Metrics
duration: 5min
completed: 2026-02-27
---

# Phase 3 Plan 1: Foundation Summary

**Drizzle schema extended with executionHistory (5 new cols) + workflowTriggers table; DAG topological sort, token ceiling enforcement, and provider error normalizer utilities shipped; all Phase 3 npm packages installed with AI SDK v6**

## Performance

- **Duration:** 5 min
- **Started:** 2026-02-27T21:13:08Z
- **Completed:** 2026-02-27T21:18:00Z
- **Tasks:** 2
- **Files modified:** 8

## Accomplishments

- Extended executionHistory with source, tokenCeiling, tokenUsed, nodeLogs, errorMessage columns and created workflowTriggers table with migration applied — all subsequent Phase 3 plans have their required schema
- Created `topologicalSort` using Kahn's BFS algorithm — converts React Flow nodes+edges to deterministic execution order, throws on cycles, zero LLM involvement (pure deterministic code for EXEC-06)
- Created `checkTokenLimit` + `TokenLimitExceededError` with human-readable messages, and `normalizeError` covering OpenAI 401/429, Anthropic 401/429, AbortError timeout, network errors, and unknown fallback
- Installed all Phase 3 npm packages including AI SDK v6 (latest), bullmq v5.70, ioredis v5.10

## Task Commits

Each task was committed atomically:

1. **Task 1: Install dependencies and extend database schema** - `684bebe` (feat)
2. **Task 2: Create execution types, DAG sort, token limits, and error normalizer** - `7111876` (feat)

**Plan metadata:** (this commit) (docs: complete plan)

## Files Created/Modified

- `src/lib/db/schema.ts` - Extended executionHistory + workflowTriggers + workflows with Phase 3 columns
- `drizzle/migrations/0001_safe_excalibur.sql` - Migration for all schema changes
- `src/types/execution.ts` - Shared types: RunStatus, NodeStatus, NodeLog, ExecutionEvent union, ExecutionJobData
- `src/lib/execution/dag.ts` - topologicalSort with Kahn's BFS algorithm
- `src/lib/execution/limits.ts` - checkTokenLimit function + TokenLimitExceededError class
- `src/lib/execution/error-normalizer.ts` - normalizeError mapping 8+ error patterns
- `src/lib/execution/llm-gateway.ts` - callLLM with BYOK resolution and AI SDK v6 streaming
- `src/components/ui/resizable.tsx` - shadcn resizable component for monitor panel
- `package.json` - All Phase 3 dependencies added

## Decisions Made

- AI SDK v6 installed (confirmed via `npm show ai version` returning 6.0.104). v6 uses `totalUsage.inputTokens/outputTokens` instead of v4's `usage.promptTokens/completionTokens`, and `chunk.text` instead of `chunk.textDelta`. The llm-gateway.ts was written with v6 field names.
- normalizeError uses dual detection: HTTP status code (when available from Vercel AI SDK error objects) and message-based pattern matching as fallback — handles cases where SDK wraps errors without exposing HTTP status.
- checkTokenLimit uses `>=` comparison (not `>`) so the ceiling is enforced when reached, not after exceeding — prevents one additional LLM call from being made after limit is technically reached.

## Deviations from Plan

None - plan executed exactly as written. Docker containers were started locally to run the migration (expected operational step not blocking).

## Issues Encountered

- DATABASE_URL in .env.local uses container hostname `postgres` (not `localhost`) — migration was run with `DATABASE_URL=postgresql://vulpin:vulpin_dev@localhost:5432/vulpin_modular` directly since Docker containers were not running at execution start. Containers were started with `docker compose up -d postgres redis` as part of execution.

## User Setup Required

None - no external service configuration required. Docker Compose handles database automatically.

## Next Phase Readiness

- 03-02 (BullMQ worker) can now use topologicalSort, checkTokenLimit, normalizeError, and ExecutionJobData type
- 03-03 (LLM gateway completion) has the callLLM function and all AI SDK packages installed
- 03-04 (API routes) has workflowTriggers schema and ExecutionJobData type
- 03-05 (monitor UI) has ExecutionEvent discriminated union for SSE type-safe consumption
- 03-06 (triggers) has workflowTriggers table and nanoid installed for webhook secrets

---
*Phase: 03-execution-engine-llm-gateway-and-triggers*
*Completed: 2026-02-27*
