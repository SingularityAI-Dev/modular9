# Plan 31-03 Summary — API Payload + SSE Hook + UI Card

**Status:** ✅ Complete
**Date:** 2026-04-22

## Files Changed

| File | Action | Lines |
|------|--------|-------|
| `src/types/execution.ts` | Modified | +7 (workflow:summary variant) |
| `src/app/api/executions/[runId]/route.ts` | Modified | +2 |
| `src/app/api/executions/[runId]/state/route.ts` | Modified | +4 (2 per branch) |
| `src/hooks/use-execution-stream.ts` | Modified | +16 |
| `src/components/canvas/workflow-summary-card.tsx` | Created | 57 |
| `src/components/canvas/workflow-output-renderer.tsx` | Modified | +7 |
| `src/components/canvas/canvas-shell.tsx` | Modified | +5 |

## Changes

### ExecutionEvent Union
New variant:
```ts
| {
    event: "workflow:summary"
    runId: string
    summary: string
    generatedAt: string  // ISO-8601
  }
```

### API Routes
- `GET /api/executions/[runId]`: added `summary: run.summary ?? null`, `summaryGeneratedAt: run.summaryGeneratedAt?.toISOString() ?? null`
- `GET /api/executions/[runId]/state`: same two fields added to BOTH response branches
- `summaryTokens` deliberately NOT exposed (internal cost metric)

### useExecutionStream
- State fields: `summary: string | null`, `summaryGeneratedAt: string | null`
- INITIAL_STATE: both null
- dispatchEvent: `case 'workflow:summary'` updates summary + summaryGeneratedAt
- addEventListener: `es.addEventListener('workflow:summary', applyEvent)` — does NOT close stream
- StateSnapshot: extended with summary fields
- mergeSnapshot: null-coalescing merge (`snapshot.summary ?? prev.summary`)

### WorkflowSummaryCard
- Client component (`'use client'`)
- Null-guard: returns null when summary is null/empty/whitespace
- Tailwind: `rounded-md border border-border bg-card p-3 border-l-2 border-l-primary/60`
- Label: "Workflow Summary" (uppercase-tracked 10px)
- Body: `text-sm leading-relaxed text-foreground whitespace-pre-wrap`
- Footer: relative-time via `formatRelativeTime(generatedAt)`
- `data-testid="workflow-summary-card"` for E2E verification

### Output Renderer + Canvas Shell
- `WorkflowOutputData` extended with `summary` + `summaryGeneratedAt`
- `<WorkflowSummaryCard>` rendered at TOP of scrollable area, BEFORE `orderedLogs.map`
- `canvas-shell.tsx` executionOutput memo propagates both fields with deps updated

## SSE Transport Files
`stream/route.ts` and `events/route.ts` were NOT modified — they forward events unchanged by name. Verified with `git diff --stat`: 0 lines changed.

## Verification
- Types: 1 workflow:summary variant ✓
- API route: 1 summary field ✓
- State route: 2 summary fields (both branches) ✓
- summaryTokens in API: 0 matches ✓
- Hook dispatch: 1 case ✓
- Hook listener: 1 addEventListener ✓
- Card exists, exported ✓
- Card render site: 1 match ✓
- Canvas shell propagation: 1 match each ✓
- `tsc --noEmit`: exit 0 ✓
