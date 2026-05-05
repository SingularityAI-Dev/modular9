---
phase: 33-composer-catalog-skill-aware-dag
plan: "01"
subsystem: composer
tags: [composer, custom-skills, dag-generation, heuristics, observability]
dependency_graph:
  requires: []
  provides: [COMP-CAT-01, COMP-CAT-02-server, COMP-CAT-03, COMP-CAT-04-server]
  affects: [src/actions/agent.ts]
tech_stack:
  added: []
  patterns: [dynamic-catalog-injection, principle-based-heuristics, refinement-mode-surface]
key_files:
  modified:
    - src/actions/agent.ts
decisions:
  - "Inject CUSTOM_SKILLS catalog as flat JSON array (id/label/description/pluginIds/category) — no modifierPrompt, no grouped-by-category format. Flat array is simpler to produce and the LLM can filter by category field itself."
  - "modifierPrompt appears in one comment in agent.ts (explaining exclusion) — not injected into catalog. Boundary is preserved."
  - "Heuristics use design-md-{brand} placeholder pattern (not a hardcoded brand list) to keep the principle generic and D-04 compliant."
metrics:
  duration: "~8 minutes"
  completed: "2026-05-05"
  tasks_completed: 2
  tasks_total: 2
  files_modified: 1
---

# Phase 33 Plan 01: Composer Catalog & Skill-Aware DAG (Server Side) Summary

**One-liner:** Injected the full CUSTOM_SKILLS catalog (id/label/description/pluginIds/category) + principle-based plugin selection heuristics into the Composer system prompt, extended CompressedNode interface and NODE STRUCTURES schema with `activeCustomSkills`, surfaced active skill stacks in refinement-mode nodesSummary, and wired D-11 observability log.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Inject CUSTOM_SKILLS catalog + extend CompressedNode interface | c69d2da | src/actions/agent.ts |
| 2 | Extend NODE STRUCTURES schema + PLUGIN SELECTION HEURISTICS + refinement nodesSummary | c69d2da | src/actions/agent.ts |

Both tasks were committed in a single atomic commit since all changes targeted one file.

## Changes Made to src/actions/agent.ts

### Lines added/changed (relative to pre-plan baseline)

- **Line 7** (new): `import { CUSTOM_SKILLS } from "@/lib/custom-skills"`
- **Line 32** (new): `activeCustomSkills?: string[]` — added to `CompressedNode.data` interface between `selectedSkill` and `connectorConfig`
- **Lines 63-71** (new): `customSkillCatalog` build — maps CUSTOM_SKILLS to `{id, label, description, pluginIds, category}` at request time
- **Lines 81-85** (updated): refinement-mode `nodesSummary` — now surfaces `+ skillId1 + skillId2` inline
- **Lines 113-114** (new): `AVAILABLE CUSTOM SKILLS` injection block in system prompt
- **Lines 122-127** (new): `PLUGIN SELECTION HEURISTICS` block with 5 principles
- **Line 131** (updated): Specialist schema line extended with `activeCustomSkills: string[] (default [])`
- **Line 149** (new): observability log — `[Agent] System prompt: N plugins, N custom skills, N bytes`

### Verbatim new blocks in system prompt

**AVAILABLE CUSTOM SKILLS block** (injected after AVAILABLE PLUGINS, before CRITICAL RULES):
```
AVAILABLE CUSTOM SKILLS (stack on a specialist node via "activeCustomSkills"; pluginIds:["*"] means universal):
${JSON.stringify(customSkillCatalog)}
```
The `customSkillCatalog` array contains every skill in `CUSTOM_SKILLS` with exactly: `id`, `label`, `description`, `pluginIds`, `category` (null when absent). No `modifierPrompt` content.

**PLUGIN SELECTION HEURISTICS block** (injected after CRITICAL RULES rule 4, before NODE STRUCTURES):
```
PLUGIN SELECTION HEURISTICS:
1. Match specialist to task semantics, not surface keywords. Prefer the most specialized plugin whose description aligns with the user's intent.
2. For UI / component / landing-page / hero / form work, pick a frontend specialist (frontend-developer, senior-frontend, frontend-design). Do NOT default to artifacts-builder for UI work.
3. For brand-styled UI (e.g. "like Stripe", "Linear-inspired", "Vercel-style"), stack the matching design-md-{brand} skill in activeCustomSkills on the frontend specialist. Discover available brands from the AVAILABLE CUSTOM SKILLS catalog above (skills with category "Design Systems").
4. For multi-step content / data pipelines (research → strategy → writing → publish; transcript → summary → thumbnail; etc.), decompose into one specialist per logical step. Do NOT collapse into a single Artifacts Builder.
5. artifacts-builder is for one-off interactive HTML / visualization output. It is not a default fallback for "build a [thing]".
```

## Token-Budget Data Point

The observability log `[Agent] System prompt: N plugins, N custom skills, N bytes` will emit on every Composer call. A sample value from a production call is not available (requires a live run with a configured NVIDIA API key). Estimate: CUSTOM_SKILLS has ~80 skills × ~150 chars/skill ≈ ~12 KB catalog addition. nemotron-super-49b-v1 has a ~200K context window, so this is well within budget.

## Boundary Preservation

- `modifierPrompt` content is NOT injected into `customSkillCatalog` — only a comment in the source explains its exclusion
- `DEFAULT_NVIDIA_MODEL` / `AGENT_MODEL` are unchanged
- `src/lib/composer/constants.ts` was not touched (D-07 honored)
- No hardcoded skill IDs or subset lists anywhere in agent.ts (D-08 honored)
- `grep -E '"hero"\s*->|"hero"\s*=>' src/actions/agent.ts` returns 0 hits — no keyword-to-plugin lookup table (D-04 honored)

## Deviations from Plan

None — plan executed exactly as written.

## Verification Status

Static checks passed:
- `pnpm tsc --noEmit` (via `npx tsc --noEmit`): only pre-existing test framework errors in `src/__tests__/` — zero errors introduced by this plan's changes
- All 7 acceptance criteria for Task 1: PASS
- All 8 acceptance criteria for Task 2: PASS

**Behavioral UAT deferred to Plan 03** per CLAUDE.md verification protocol — no PASS declaration based on static checks alone. UAT requires a live Composer call against the deployed endpoint with the D-10 sample prompts.

## Known Stubs

None. The catalog is dynamically injected from the live `CUSTOM_SKILLS` export. No hardcoded placeholders.

## Threat Flags

None. This plan modifies only the server action's system prompt string construction and adds a read-only import. No new network endpoints, auth paths, file access patterns, or schema changes at trust boundaries.

## Self-Check: PASSED

- `src/actions/agent.ts` exists and contains all required patterns
- Commit `c69d2da` exists in git log
- Only file modified is `src/actions/agent.ts` (matches plan's `files_modified` constraint)
