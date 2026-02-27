---
phase: 03-execution-engine-llm-gateway-and-triggers
plan: 02
subsystem: api
tags: [llm, streaming, byok, openai, anthropic, vercel-ai-sdk, execution]

# Dependency graph
requires:
  - phase: 01-foundation
    provides: "decryptApiKey() in src/lib/crypto.ts and encryptedCredentials schema for BYOK key storage"
  - phase: 03-01
    provides: "ai@6, @ai-sdk/openai, @ai-sdk/anthropic packages installed; Phase 3 schema extensions"
provides:
  - "callLLM() unified gateway function in src/lib/execution/llm-gateway.ts"
  - "inferProvider() routing gpt-*/o1-*/o3-* to OpenAI and claude-* to Anthropic"
  - "LLMCallParams and LLMCallResult interfaces for agent runner consumption"
affects:
  - 03-execution-engine-agent-runner
  - 03-execution-engine-worker

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Per-call provider instantiation — createOpenAI/createAnthropic called inside callLLM body, never at module level (EXEC-05)"
    - "BYOK credential resolution — DB query inside callLLM, decryptApiKey server-side only (LLMG-02)"
    - "AI SDK v6 onChunk callback — chunk.type === 'text-delta' uses chunk.text field (not chunk.textDelta)"
    - "AI SDK v6 token fields — inputTokens/outputTokens mapped to promptTokens/completionTokens in returned interface"

key-files:
  created:
    - src/lib/execution/llm-gateway.ts
  modified: []

key-decisions:
  - "AI SDK v6 text-delta chunk uses chunk.text (not chunk.textDelta as documented in older versions) — verified against installed types"
  - "AI SDK v6 token fields are inputTokens/outputTokens — mapped to plan-interface names promptTokens/completionTokens in LLMCallResult"
  - "onFinish callback uses totalUsage (not usage) for aggregated token count across multi-step generations"
  - "result.text (PromiseLike) and result.usage (PromiseLike) awaited via Promise.all — auto-consumes the stream"

patterns-established:
  - "Per-call LLM isolation: callLLM creates fresh provider per invocation, AbortSignal passed through for cancellation"
  - "BYOK server-side only: credential lookup + decryption inside server function, plaintext key never returned"

requirements-completed: [LLMG-01, LLMG-02, LLMG-03, EXEC-05]

# Metrics
duration: 8min
completed: 2026-02-27
---

# Phase 3 Plan 02: LLM Gateway Summary

**Unified callLLM() gateway over Vercel AI SDK v6 with BYOK key decryption, per-call provider isolation, streaming text deltas, and token usage reporting**

## Performance

- **Duration:** 8 min
- **Started:** 2026-02-27T00:00:00Z
- **Completed:** 2026-02-27
- **Tasks:** 1
- **Files modified:** 1

## Accomplishments

- Single `callLLM()` function handles both OpenAI (gpt-*, o1-*, o3-*) and Anthropic (claude-*) via one interface
- BYOK credential resolved server-side per-call from `encryptedCredentials` table — plaintext key never leaves server
- Fresh `createOpenAI` / `createAnthropic` instance created per invocation — no shared state between concurrent runs (EXEC-05)
- Streaming text deltas forwarded via `onChunk` callback; token usage reported via `onFinish` callback
- `AbortSignal` propagated to `streamText` for workflow cancellation support

## Task Commits

Each task was committed atomically:

1. **Task 1: Create unified LLM gateway with BYOK key resolution and streaming** - `684bebe` (feat)

**Plan metadata:** (combined with 03-01 Phase 3 setup commit)

## Files Created/Modified

- `src/lib/execution/llm-gateway.ts` — Unified LLM gateway: `inferProvider()`, `callLLM()`, `LLMCallParams`, `LLMCallResult`

## Decisions Made

- **AI SDK v6 field names:** The `text-delta` chunk type uses `chunk.text` field in v6 (not `chunk.textDelta` as in earlier research notes). Verified against installed `@types` before writing.
- **Token field mapping:** AI SDK v6 uses `inputTokens`/`outputTokens` on `LanguageModelUsage` (not `promptTokens`/`completionTokens`). The `LLMCallResult` interface maintains the plan-specified names and maps them from v6 fields.
- **`totalUsage` in onFinish:** Used `totalUsage` (aggregated across all steps) rather than `usage` (last step only) in the `onFinish` callback — important for multi-step generations.
- **`Promise.all([result.text, result.usage])`:** Both properties are `PromiseLike` on the streamText result; awaited together for efficiency. The promises auto-consume the underlying stream.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] AI SDK v6 text-delta chunk field is `chunk.text` not `chunk.textDelta`**
- **Found during:** Task 1 (create llm-gateway.ts) during `npx tsc --noEmit` verification
- **Issue:** Plan research showed `chunk.textDelta` but AI SDK v6 changed this to `chunk.text` — TypeScript error TS2339
- **Fix:** Changed `onChunk?.(chunk.textDelta)` to `onChunk?.(chunk.text)` with comment noting the v6 field name
- **Files modified:** src/lib/execution/llm-gateway.ts
- **Verification:** `npx tsc --noEmit` passes cleanly after fix
- **Committed in:** `684bebe` (part of task commit)

---

**Total deviations:** 1 auto-fixed (Rule 1 - bug: API field name change in AI SDK v6)
**Impact on plan:** Required fix for compilation. No scope creep. All plan requirements met.

## Issues Encountered

- The `llm-gateway.ts` file and supporting schema changes were already committed as part of the `03-01` plan execution commit (`684bebe: feat(03-01): install Phase 3 deps and extend database schema`). The file was authored correctly with the AI SDK v6 fix applied. No re-implementation was needed — task verification confirmed all success criteria met.

## Next Phase Readiness

- `callLLM()` is ready for the agent runner to consume in plan 03-03
- `inferProvider()` exported for any future routing logic
- `LLMCallParams` and `LLMCallResult` interfaces provide the type contract for the agent runner
- No blockers — TypeScript compiles cleanly, all imports resolved

---
*Phase: 03-execution-engine-llm-gateway-and-triggers*
*Completed: 2026-02-27*
