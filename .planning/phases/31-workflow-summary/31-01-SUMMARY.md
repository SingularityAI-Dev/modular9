# Plan 31-01 Summary — Migration 0008 + Schema + Constant

**Status:** ✅ Complete
**Date:** 2026-04-22

## Files Changed

| File | Action | Lines |
|------|--------|-------|
| `drizzle/migrations/0008_execution_summary.sql` | Created | 6 |
| `src/lib/db/schema.ts` | Modified | +4 |
| `src/lib/execution/default-model.ts` | Modified | +3 |

## Changes

### Migration 0008
Three nullable `ADD COLUMN` statements:
- `summary text` — workflow-level LLM summary
- `summary_generated_at timestamp` — when summary was generated
- `summary_tokens integer` — token count for cost tracking

All nullable, no `NOT NULL`, no `DEFAULT`. Comment header cites WFS-01.

### Drizzle Schema
Three camelCase fields appended to `executionHistory` pgTable:
- `summary: text("summary")`
- `summaryGeneratedAt: timestamp("summary_generated_at")`
- `summaryTokens: integer("summary_tokens")`

### SSOT Constant
```ts
export const DEFAULT_SUMMARIZER_MODEL = "meta/llama-3.3-70b-instruct"
```
Provider inference: `meta/` prefix is recognized as NVIDIA in `llm-gateway.ts:31` — no gateway changes needed.

## Migration Collision Note
Claimed `0008_execution_summary.sql` for Phase 31 (v1.6). Phase 26 roadmap tentatively named `0008_kb_documents.sql` but has not yet been planned. When Phase 26 is planned, it will claim the next free number (0009 at time of writing).

## Verification
- Migration: 3 ADD COLUMN, 0 NOT NULL, 0 DEFAULT, 2 statement-breakpoints ✓
- Schema: all three fields present in executionHistory ✓
- Constant: 1 match in default-model.ts ✓
- `tsc --noEmit`: exit 0 ✓
