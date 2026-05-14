---
phase: 29-template-hardening-launch
plan: 05
subsystem: ui
tags: [templates, knowledge-base, feature-flags, next-js, react]

# Dependency graph
requires:
  - phase: 29-01
    provides: isKnowledgeBaseEnabled() feature-flag helper and KB execution guards
  - phase: 28
    provides: KB canvas node component (KnowledgeBaseNode), KBRetrievalConfig type, knowledge-base plugin

provides:
  - knowledgeBaseNode() helper producing Phase-28-compatible kbConfig (type knowledgeBase, contextPosition before)
  - Two new WORKFLOW_TEMPLATES entries: knowledge-qa-assistant and research-with-memory
  - getEnabledTemplates() exported getter — filters KB templates when ENABLE_KNOWLEDGE_BASE is false
  - Both consumer routes (templates/route.ts, workflows/route.ts) swapped to getEnabledTemplates()
  - Empty-KB helper banner on KB canvas node when knowledgeBaseId is empty (D-05)

affects:
  - 29-07 (UAT — manual smoke of templates in canvas)
  - Any future template additions (follow the knowledgeBaseNode() helper pattern)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "knowledgeBaseNode() helper alongside trigger()/specialist()/edge() in src/lib/templates/index.ts"
    - "getEnabledTemplates() as the single filter point for KB-aware template consumers"
    - "Muted helper banner (text-xs text-muted-foreground) gated on empty kbConfig.knowledgeBaseId"

key-files:
  created: []
  modified:
    - src/lib/templates/index.ts
    - src/app/api/templates/route.ts
    - src/app/api/workflows/route.ts
    - src/components/canvas/nodes/knowledge-base-node.tsx

key-decisions:
  - "selectedModel left as null (specialist() helper default) not undefined per D-07 discretion — null coalesces identically to undefined in the SSOT chain (selectedModel ?? user.defaultModel ?? DEFAULT_MODEL)"
  - "contextPosition: 'before' as const set as knowledgeBaseNode() default (RESEARCH Pitfall 1 — contextPosition is REQUIRED in KBRetrievalConfig)"
  - "getEnabledTemplates() filter applied at both consumers (templates and workflows routes) to close T-29-05-01 elevation-of-privilege vector (RESEARCH Pitfall 5)"
  - "Banner insertion point: after topK/threshold display, before source Handle — stays visually within node card body"

patterns-established:
  - "knowledgeBaseNode(): canonical helper for producing type=knowledgeBase nodes in templates"
  - "getEnabledTemplates(): single egress point for all template consumers — never use raw WORKFLOW_TEMPLATES in route handlers"

requirements-completed: [KB-LAUNCH-01, KB-LAUNCH-02, KB-LAUNCH-06]

# Metrics
duration: ~15min (continuation agent — tasks 1+2 from prior executor, task 3 new)
completed: 2026-05-14
---

# Phase 29 Plan 05: KB Templates + Node UI Summary

**Two KB-grounded discoverable templates (knowledge-qa-assistant, research-with-memory) with feature-flag filter and empty-KB helper banner on the KB canvas node**

## Performance

- **Duration:** ~15 min (continuation agent — tasks 1+2 committed by prior executor, task 3 new)
- **Started:** 2026-05-14T12:15:00Z
- **Completed:** 2026-05-14T12:32:25Z
- **Tasks:** 3
- **Files modified:** 4

## Accomplishments
- Added `knowledgeBaseNode()` helper producing a Phase-28-compatible `type: 'knowledgeBase'` node with `contextPosition: 'before' as const` (required by `KBRetrievalConfig` — RESEARCH Pitfall 1 guard)
- Added two new `WORKFLOW_TEMPLATES` entries: `knowledge-qa-assistant` (chat → KB → Enterprise Search) and `research-with-memory` (chat → Firecrawl → KB → Enterprise Search)
- Exported `getEnabledTemplates()` and swapped both consumer routes (`/api/templates` and `/api/workflows`) off the raw `WORKFLOW_TEMPLATES` array — T-29-05-01 mitigation (RESEARCH Pitfall 5)
- Added D-05 empty-KB helper banner to `KnowledgeBaseNode` — shows when `knowledgeBaseId` is empty, links to `/settings/knowledge-bases`

## Task Commits

Each task was committed atomically:

1. **Task 1: knowledgeBaseNode() helper, two KB templates, getEnabledTemplates()** - `262c5f5` (feat)
2. **Task 2: Switch both consumer routes to getEnabledTemplates()** - `f715ceb` (feat)
3. **Task 3: Empty-KB helper banner on KB canvas node (D-05)** - `baaacf0` (feat)

**Plan metadata:** (docs commit follows)

## Files Created/Modified
- `src/lib/templates/index.ts` — added `KBRetrievalConfig` import, `isKnowledgeBaseEnabled` import, `knowledgeBaseNode()` helper, `knowledge-qa-assistant` template, `research-with-memory` template, `getEnabledTemplates()` exported getter
- `src/app/api/templates/route.ts` — swapped `WORKFLOW_TEMPLATES` import+usage to `getEnabledTemplates()`
- `src/app/api/workflows/route.ts` — swapped `WORKFLOW_TEMPLATES` import+usage to `getEnabledTemplates()`
- `src/components/canvas/nodes/knowledge-base-node.tsx` — added `Link` import from `next/link`, added conditional empty-KB helper banner

## Template Node Positions

Using constants TX=60, S1=380, GAP=320, Y=200:

**knowledge-qa-assistant** (3-node chain):
- trigger t1: (60, 200)
- knowledgeBase kb1: (380, 200)
- enterprise-search s1: (700, 200)

**research-with-memory** (4-node chain):
- trigger t1: (60, 200)
- firecrawl fc1: (380, 200)
- knowledgeBase kb1: (700, 200)
- enterprise-search s1: (1020, 200)

## selectedModel Confirmation (D-07 Discretion)

Both templates' specialist terminal nodes leave `selectedModel` at the `specialist()` helper's default (`null`). No `selectedModel` override is passed. This resolves identically to `undefined` in the SSOT fallback chain: `selectedModel ?? user.defaultModel ?? DEFAULT_MODEL`. No hardcoded model strings exist — verified with `! grep -E "selectedModel: ['\"]"` against `src/lib/templates/index.ts`.

## contextPosition Default Confirmation

`knowledgeBaseNode()` sets `contextPosition: 'before' as const` as the required default. `KBRetrievalConfig.contextPosition` is NOT optional — RESEARCH Pitfall 1 identified this risk and the helper's default guards it.

## Empty-KB Banner Copy (Verbatim)

```
Pick a knowledge base or create one in Settings
```

Where "create one in Settings" is a `<Link href="/settings/knowledge-bases">` anchor.
Banner appears only when `!data.kbConfig?.knowledgeBaseId` is truthy (empty string or undefined).
Styled: `text-xs text-muted-foreground border-t border-border/40 px-3 py-2`.
Run button remains enabled (worker fail-fast handles empty `knowledgeBaseId`).

## Verification Outcomes

```
pnpm tsc --noEmit  — pre-existing errors only (stale .next/types validator refs to deleted
                     /api/knowledge-base singular routes + untyped __tests__/security/ files);
                     zero errors in any file touched by this plan.

pnpm vitest run    — 10 pre-existing failures in sse.test.ts, access-control.test.ts,
                     and correctness/token-limit.test.ts; 202 passed, 1 skipped, 2 todo.
                     No regressions introduced by this plan.
```

## Decisions Made
- Adopted `selectedModel: null` (existing `specialist()` helper default) over D-07's literal `undefined` — both coalesce identically, null avoids two divergent defaults in the same file
- `contextPosition: 'before' as const` set in `knowledgeBaseNode()` helper per RESEARCH Pitfall 1 (field is required, not optional)
- Banner insertion placed after topK/threshold row and before the source `<Handle>` — keeps it inside the node card body without disrupting the existing heading/label/stats layout
- Pre-existing TS and test failures left in-place per deviation rules scope boundary (out-of-scope pre-existing issues logged, not fixed)

## Deviations from Plan

None — plan executed exactly as written. This was a continuation agent run; tasks 1 and 2 were committed by the prior executor and merged to main via fast-forward. Task 3 was executed fresh on main.

## Issues Encountered
- Prior executor left tasks 1+2 committed in a worktree branch but did not complete task 3 or write SUMMARY.md. Continuation agent merged the worktree branch via `git merge` (fast-forward) and continued from task 3.
- Pre-existing TypeScript errors in `.next/types/validator.ts` (stale refs to deleted singular `/api/knowledge-base` routes) and `__tests__/security/` (untyped vitest globals) — out-of-scope, not fixed.

## User Setup Required

None — no external service configuration required by this plan. Template load is a pure-read operation; no new env vars introduced.

## Next Phase Readiness
- Both KB templates are live in `WORKFLOW_TEMPLATES` and visible behind `getEnabledTemplates()` filter
- KB node component shows the D-05 empty-KB banner on first template load
- Ready for wave 3 plans (29-06: feature flag gate hardening across remaining surfaces)
- PLAN 07 UAT: manual smoke of both templates in canvas, confirm empty-KB banner shows before KB is picked, confirm running with no KB produces the canonical disabled-message error

---
*Phase: 29-template-hardening-launch*
*Completed: 2026-05-14*
