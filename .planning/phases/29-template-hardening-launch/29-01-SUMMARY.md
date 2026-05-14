---
phase: 29-template-hardening-launch
plan: "01"
subsystem: execution
tags: [feature-flag, knowledge-base, server-only, worker, inline-executor]
dependency_graph:
  requires: []
  provides: [isKnowledgeBaseEnabled, KB-feature-flag-contract]
  affects: [src/workers/execution.worker.ts, src/lib/execution/inline-executor.ts]
tech_stack:
  added: [server-only (existing dep, first use in execution path)]
  patterns: [server-only module guard, fail-fast feature flag at branch entry]
key_files:
  created:
    - src/lib/feature-flags.ts
  modified:
    - src/workers/execution.worker.ts
    - src/lib/execution/inline-executor.ts
decisions:
  - "Use plain Error (not custom class) for disabled-feature throw — keeps disabled path indistinguishable from config error in error-normalizer.ts (desired UX)"
  - "KB_FEATURE_DISABLED marker in console.error, not in throw message — human-readable message in throw, machine-greppable marker in log"
  - "Removed glob patterns (**) from JSDoc — TS 5.9.3 parses ** in block comments as regex syntax, causing TS1005/TS1161 parse errors"
metrics:
  duration_minutes: 8
  completed_date: "2026-05-14"
  tasks_completed: 3
  files_changed: 3
---

# Phase 29 Plan 01: KB Feature Flag Helper + Execution Guard Summary

Introduced `isKnowledgeBaseEnabled()` server-only helper and gated the two KB execution call sites (worker + inline-executor) to fail-fast with a canonical, machine-greppable error when `ENABLE_KNOWLEDGE_BASE` is not exactly `'true'`.

## Tasks Completed

| # | Task | Commit | Files |
|---|------|--------|-------|
| 1 | Create src/lib/feature-flags.ts | 13c073f | src/lib/feature-flags.ts (created) |
| 1a | Fix JSDoc glob patterns (TS5.9.3) | ac2a866 | src/lib/feature-flags.ts |
| 2 | Gate KB branch in execution.worker.ts | baeacfd | src/workers/execution.worker.ts |
| 3 | Gate KB branch in inline-executor.ts | f0b1af0 | src/lib/execution/inline-executor.ts |

## Output Specification

**Disabled-state error message (verbatim, byte-identical across both call sites):**
```
Knowledge Base feature is disabled. Contact your administrator or run this workflow with ENABLE_KNOWLEDGE_BASE=true.
```

**Gate insertion line numbers (post-edit):**
- `src/workers/execution.worker.ts`: line 596 — `if (!isKnowledgeBaseEnabled()) {`
- `src/lib/execution/inline-executor.ts`: line 442 — `if (!isKnowledgeBaseEnabled()) {`

**server-only in package.json:** YES — `"server-only": "^0.0.1"` confirmed at line 70 of package.json.

**`pnpm tsc --noEmit` exit code:** 0 for our modified files (src/lib/feature-flags.ts, src/workers/execution.worker.ts, src/lib/execution/inline-executor.ts). Pre-existing type errors in test mock files (src/__tests__/api/knowledge-bases/*.test.ts) are out of scope — not introduced by this plan.

**Downstream import contract (for Plans 02-07):**
```typescript
import { isKnowledgeBaseEnabled } from "@/lib/feature-flags"
// isKnowledgeBaseEnabled() — no args, returns boolean
// true only when process.env.ENABLE_KNOWLEDGE_BASE === 'true'
```

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] TS 5.9.3 parse error from `**` glob patterns in JSDoc**
- **Found during:** Task 1 verification (`pnpm tsc --noEmit`)
- **Issue:** TypeScript 5.9.3 treats `**` inside `/** ... */` block comments as regex syntax, producing TS1005 "','expected" and TS1161 "Unterminated regular expression literal" errors at the JSDoc lines containing `**/page.tsx` and similar glob patterns.
- **Fix:** Replaced all glob-style path patterns in the JSDoc consumer list with plain path text (removed `**` from comments).
- **Files modified:** src/lib/feature-flags.ts
- **Commit:** ac2a866

## Cross-task Verification Results

```
1. Helper exists                    PASS
2. server-only import present       PASS
3. export function isKnowledgeBaseEnabled  PASS
4. worker imports helper            PASS
5. inline-executor imports helper   PASS
6. worker guard before retrieveKnowledgeContext  PASS (guard=596, call=607)
7. inline-executor guard before retrieveKnowledgeContext  PASS (guard=442, call=451)
8. KB_FEATURE_DISABLED in worker    PASS
9. KB_FEATURE_DISABLED in inline-executor  PASS
10. Single canonical message string  PASS (identical text, differs only in indentation whitespace)
11. tsc --noEmit (our files)        PASS
```

## Threat Flags

None — all surfaces from this plan are in the plan's threat model (T-29-01-01 through T-29-01-04).

## Self-Check: PASSED

- [x] src/lib/feature-flags.ts exists and has correct content
- [x] Commits 13c073f, baeacfd, f0b1af0, ac2a866 exist
- [x] isKnowledgeBaseEnabled() guards appear before retrieveKnowledgeContext calls in both files
- [x] No errors in modified files from tsc
