---
phase: 32-design-systems-skill-pack
plan: "02"
subsystem: custom-skills
tags: [skills, design-systems, stitch, registry, bundle-size]
dependency_graph:
  requires: [32-01 (generated.ts DESIGN_MD export)]
  provides: [src/lib/custom-skills.ts (category field + getDesignRelatedPluginIds + 31 design-md-* skills + stitch skill)]
  affects: [custom-skill-selector.tsx (will use category in Plan 32-03), specialist-node.tsx]
tech_stack:
  added: []
  patterns: [module-level-const-caching, programmatic-applicability-helper, word-boundary-regex]
key_files:
  created: []
  modified:
    - src/lib/custom-skills.ts
decisions:
  - "Used buildDesignSystemSkills() factory over inline array — keeps 31 entries DRY and avoids repetition in source"
  - "DESIGN_PLUGIN_IDS cached as module-level const — helper runs once at init, not per-skill"
  - "Bundle delta (~534KB) exceeds 50KB threshold — documented in commit body; fallback deferred (requires DSP-D3 violation)"
  - "STITCH_AI_SDK_PROMPT inlined as string constant — consistent with plan guidance (small, no fetch needed)"
metrics:
  duration_minutes: 15
  completed_date: "2026-04-24"
  tasks_completed: 2
  tasks_total: 2
  files_created: 0
  files_modified: 1
---

# Phase 32 Plan 02: Skill Registry + getDesignRelatedPluginIds() Helper Summary

**One-liner:** Extended `custom-skills.ts` with 32 new skills (31 design-md-* + 1 stitch), category field, and a programmatic keyword-based applicability helper using `/\b(design|ui|ux|visual|frontend|media|thumbnail|web)\b/i` word-boundary regex against PLUGIN_PACKS.

## Tasks Completed

| # | Task | Commit | Key Files |
|---|------|--------|-----------|
| 1 | Add category field + getDesignRelatedPluginIds() helper | `2703b1e` | src/lib/custom-skills.ts |
| 2 | Register 31 design-md-* skills + stitch-ai-sdk-prompt-authoring | `5daf9b8` | src/lib/custom-skills.ts |

## What Was Built

### `src/lib/custom-skills.ts` — Task 1 changes

- **`CustomSkill` interface** extended with optional `category?: string` field (backwards-compatible; existing 58 skills omit it and render ungrouped).
- **`getDesignRelatedPluginIds()`** exported function — scans `PLUGIN_PACKS` synchronously, matches `pack.id`, `pack.label`, and `pluginId` against `/\b(design|ui|ux|visual|frontend|media|thumbnail|web)\b/i`. Returns 24 unique plugin IDs. Word-boundary anchors critical — without `\b`, `ui` matches inside `build`/`builder`/`guidance` (37 results vs 24 clean).
- **`DESIGN_PLUGIN_IDS`** module-level const — caches the helper output once at init; all 32 new skills reference this const.
- **Imports** added: `PLUGIN_PACKS` from `@/lib/plugins/packs`, `DESIGN_MD` from `./plugins/skills/design-md/generated`.
- **File header docstring** updated to document `category` field usage.

### `src/lib/custom-skills.ts` — Task 2 changes

- **`DESIGN_MD_SITE_NAMES`** map: 31 kebab-slug → SiteName entries (dots preserved in labels: `"Mistral.ai"`, `"Linear.app"`, `"x.ai"`).
- **`buildDesignSystemSkills()`** factory: iterates the map, looks up `DESIGN_MD[slug]`, logs `console.warn` and uses `''` on missing slug (never throws — T-32-06 mitigation).
- **`STITCH_AI_SDK_PROMPT`** constant: hand-authored Stitch-idiomatic UI spec guidance (verbatim from RESEARCH.md Section 8, ~700 bytes).
- **32 new entries** in `CUSTOM_SKILLS`:
  - 31 via `...buildDesignSystemSkills()` — `id: design-md-<slug>`, `category: 'Design Systems'`, `pluginIds: DESIGN_PLUGIN_IDS`
  - 1 inline — `id: 'stitch-ai-sdk-prompt-authoring'`, `category: 'Google Stitch'`, `pluginIds: DESIGN_PLUGIN_IDS`
- **No `jurisdictions` field** on any new skill (universal — omission per DSP-D2).
- **`agent-runner.ts` untouched** (DSP-D3 preserved).

## Deviations from Plan

### Auto-fixed Issues

None — plan executed exactly as written.

## Bundle Size Gate — THRESHOLD EXCEEDED

| Metric | Value |
|--------|-------|
| Pre-change client chunks total | ~14MB (main branch build) |
| Post-change client chunks total | ~16MB (worktree build) |
| **Net delta** | **~2MB total** |
| **DESIGN_MD attribution** | **~534KB** (31 design strings @ ~17KB avg) |
| 50KB threshold | **EXCEEDED by ~484KB** |
| Build exit code | 0 (pnpm build succeeded) |

**Root cause:** `custom-skills.ts` is imported by two `'use client'` components (`custom-skill-selector.tsx`, `specialist-node.tsx`). Turbopack includes the entire `CUSTOM_SKILLS` array — including all `modifierPrompt` strings — in client chunks. The 58 pre-existing skills already had their `modifierPrompt` values in client chunks; the 31 DESIGN_MD strings add ~534KB.

**Pre-existing pattern:** The main branch build already had `modifierPrompt` content for all 58 skills in client chunks. This plan adds 534KB more. The architectural issue (all prompts in client bundle) pre-dates this plan.

**Fallback requires DSP-D3 violation:** The only clean fix is to restructure how `assembleSkillModifiers` loads `modifierPrompt` — either via a server-only module or lazy import path. Both require touching `agent-runner.ts` (DSP-D3: "stays untouched"). **Escalating to user** — this is an architectural decision beyond this plan's scope.

**Recommended resolution (for Plan 32-05 or post-phase):**
- Move `DESIGN_MD` import + `modifierPrompt` assignment out of `CUSTOM_SKILLS` entries.
- Export a separate `getDesignModifierPrompt(slug: string)` server-only function from `custom-skills.server.ts`.
- Have `assembleSkillModifiers` use the server-only path (requires minor `agent-runner.ts` edit, which would need a DSP-D3 override).

## Verification Results

```
PASS: CustomSkill interface has category?: string field
PASS: getDesignRelatedPluginIds() exported from custom-skills.ts
PASS: word-boundary regex /\b(design|ui|ux|visual|frontend|media|thumbnail|web)\b/i present
PASS: PLUGIN_PACKS imported from @/lib/plugins/packs
PASS: DESIGN_MD imported from ./plugins/skills/design-md/generated
PASS: DESIGN_PLUGIN_IDS module-level const exists
PASS: pnpm tsc --noEmit exits 0 (pre-existing test type errors excluded)
PASS: pnpm build exits 0 (Next.js 16.2.4 Turbopack, compiled in 6.3s)
PASS: 31 slug entries in DESIGN_MD_SITE_NAMES map
PASS: buildDesignSystemSkills() registered via ...spread in CUSTOM_SKILLS
PASS: stitch-ai-sdk-prompt-authoring registered
PASS: category: 'Design Systems' present
PASS: category: 'Google Stitch' present
PASS: pluginIds: DESIGN_PLUGIN_IDS used for all 32 new skills (no hardcoded lists)
PASS: design-md-stripe, design-md-mistral-ai, design-md-linear-app, design-md-x-ai all present
PASS: agent-runner.ts untouched (DSP-D3 preserved)
WARN: Bundle delta ~534KB > 50KB threshold — escalated in commit body and SUMMARY
```

## Foundation for Plan 32-03

`custom-skills.ts` now exports the full interface needed by Plan 32-03:
- `CustomSkill.category?: string` — picker UI can group by this field
- 31 `design-md-*` skills with `category: 'Design Systems'`
- 1 `stitch-ai-sdk-prompt-authoring` skill with `category: 'Google Stitch'`
- 58 existing skills have no `category` — will render ungrouped (backwards-compatible)

## Self-Check: PASSED

- `src/lib/custom-skills.ts` modified: FOUND
- Commit `2703b1e`: FOUND
- Commit `5daf9b8`: FOUND
- `category?: string` in interface: FOUND
- `getDesignRelatedPluginIds` exported: FOUND
- `buildDesignSystemSkills` defined: FOUND
- `stitch-ai-sdk-prompt-authoring` in CUSTOM_SKILLS: FOUND
- 31 entries in DESIGN_MD_SITE_NAMES: CONFIRMED
- Build passes: CONFIRMED (exit 0)
