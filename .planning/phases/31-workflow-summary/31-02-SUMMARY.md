# Plan 31-02 Summary — Worker Summarizer + Integration

**Status:** ✅ Complete
**Date:** 2026-04-22

## Files Changed

| File | Action | Lines |
|------|--------|-------|
| `src/lib/execution/summarizer.ts` | Created | 98 |
| `src/workers/execution.worker.ts` | Modified | +33 (imports + hook) |

## Changes

### summarizer.ts (new module)
- Pure async function `summarizeRun({ runId, userId, nodeLogs })` → `{ summary, tokens } | null`
- Imports `DEFAULT_SUMMARIZER_MODEL` from SSOT — no hardcoded model string
- Verbatim system prompt: "You are a workflow summarizer..."
- Truncates each node output to 4000 chars, serializes as `<node name="...">` XML blocks
- `maxOutputTokens: 400` cap
- Catch-all try/catch returns null on ANY failure (MissingCredentialError, HTTP errors, etc.)
- `console.warn` with `[summarizer] runId=... skipped: ...` format
- Zero DB/Redis imports — pure for testability

### execution.worker.ts (integration)
- Added imports: `and`, `isNull` from drizzle-orm; `summarizeRun` from summarizer module
- Integration site: AFTER `await updateRunComplete(runId, totalTokens, nodeLogs)` (line 736)
- DB UPDATE guarded by `AND summary IS NULL` via `isNull(executionHistory.summary)`
- SSE event `workflow:summary` with payload `{ runId, summary, generatedAt }` only emitted when DB write succeeds (rows affected > 0)
- On null return from summarizeRun: no publish, no DB write — run already "complete"

## Divergence
Temperature is 0.1 (gateway default, hardcoded at `llm-gateway.ts:115`), not 0.3 as CONTEXT.md specified. The gateway does not expose temperature as a parameter; adding one is a cross-cutting change out of scope for Phase 31. Outcome is acceptable for a summarizer task (low-creativity factual synthesis).

## Verification
- `summarizeRun` export: 1 ✓
- No hardcoded model string in summarizer: 0 matches ✓
- System prompt verbatim: 1 match ✓
- Worker `workflow:summary`: 1 match ✓
- Worker `isNull` guard: 1 match ✓
- `tsc --noEmit`: exit 0 ✓
