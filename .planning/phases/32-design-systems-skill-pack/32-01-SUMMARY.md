---
phase: 32-design-systems-skill-pack
plan: "01"
subsystem: design-md-skills
tags: [skills, content-vendoring, build-tools, attribution]
dependency_graph:
  requires: []
  provides: [src/lib/plugins/skills/design-md/generated.ts, scripts/fetch-design-md.ts]
  affects: []
tech_stack:
  added: []
  patterns: [generated-ts-data-module, cdnjsdelivr-fetch, kebab-slug-transform]
key_files:
  created:
    - scripts/fetch-design-md.ts
    - src/lib/plugins/skills/design-md/generated.ts
    - src/lib/plugins/skills/design-md/README.md
  modified:
    - package.json
decisions:
  - "Used generated.ts data module (not fs.readFileSync) — custom-skills.ts is imported by 'use client' components; fs at module init breaks Next.js client bundle"
  - "All 31 sites fetched from cdn.jsdelivr.net/npm/getdesign@0.6.8/templates/ (not raw.githubusercontent.com) — GitHub repo only has 113-byte stub files"
  - "Kebab-slug transform: site.replace(/\\./g, '-') for all dots-in-names (mistral.ai→mistral-ai, linear.app→linear-app, x.ai→x-ai)"
metrics:
  duration_minutes: 2
  completed_date: "2026-04-24"
  tasks_completed: 2
  tasks_total: 2
  files_created: 3
  files_modified: 1
---

# Phase 32 Plan 01: Design-MD Fetch Script + Vendored Data Module Summary

**One-liner:** Build-time fetch script writes 534KB vendored `generated.ts` with 31 inline DESIGN_MD string constants from getdesign@0.6.8 via jsDelivr CDN, safe for client-bundle import.

## Tasks Completed

| # | Task | Commit | Key Files |
|---|------|--------|-----------|
| 1 | Create fetch script + generate vendored data module | `6b7255d` | scripts/fetch-design-md.ts, src/lib/plugins/skills/design-md/generated.ts, package.json |
| 2 | Write MIT attribution README | `fc42bed` | src/lib/plugins/skills/design-md/README.md |

## What Was Built

### `scripts/fetch-design-md.ts`
TypeScript fetch script (runnable via `tsx`) that:
- Fetches 31 DESIGN.md files from `cdn.jsdelivr.net/npm/getdesign@0.6.8/templates/<site>.md`
- Converts dot-containing site names to kebab slugs (`site.replace(/\./g, '-')`)
- Escapes template literal characters in fetched content
- Writes `src/lib/plugins/skills/design-md/generated.ts` as a pure data module
- Logs warnings for non-200 responses (graceful skip), exits 1 only if 0 sites succeed
- Idempotent — re-running overwrites generated.ts

### `src/lib/plugins/skills/design-md/generated.ts`
- 534 KB vendored data module with `DESIGN_MD: Record<string, string>` (31 entries)
- Exports: `GENERATED_AT`, `GETDESIGN_VERSION`, `DESIGN_MD`
- Zero Node.js built-in imports — pure string data safe for client bundle import
- Keys: kebab-slugified site names (`mistral-ai`, `linear-app`, `x-ai`, `opencode-ai`, `together-ai`, etc.)
- All 31 sites fetched successfully (31/31)

### `package.json`
- Added `"skills:refresh": "tsx scripts/fetch-design-md.ts"` script

### `src/lib/plugins/skills/design-md/README.md`
- Dual attribution: VoltAgent/awesome-design-md (curated index) + getdesign npm package (actual content)
- Full canonical MIT license text
- Documents why dual attribution is needed (GitHub has stubs, content is in npm package)
- Refresh procedure + edit policy

## Deviations from Plan

### Auto-fixed Issues

None — plan executed exactly as written.

### Key Corrections Applied (from RESEARCH.md, overriding CONTEXT.md)

**1. CDN URL (Pitfall 2):** Used `cdn.jsdelivr.net/npm/getdesign@0.6.8/templates/<site>.md` not `raw.githubusercontent.com/VoltAgent/...` (GitHub has 113-byte stubs only).

**2. Generated TS module (RESEARCH.md Section 2):** Used `generated.ts` with inline string constants instead of `fs.readFileSync` (DSP-D5 literal). `custom-skills.ts` is imported by `'use client'` components — `fs` at module init breaks Next.js client bundle.

## Verification Results

All acceptance criteria passed:

```
PASS: fetch script exists
PASS: generated.ts exists
PASS: skills:refresh in package.json
PASS: version pinned (GETDESIGN_VERSION = '0.6.8')
PASS: correct CDN URL (cdn.jsdelivr.net/npm/getdesign)
PASS: DESIGN_MD exported
PASS: no fs imports in generated.ts (client-bundle safe)
Entry count: 31 (need >=28) — PASS
PASS: mistral-ai key (dot→hyphen transform)
PASS: linear-app key
PASS: x-ai key
PASS: README exists
PASS: VoltAgent in README
PASS: getdesign in README
PASS: MIT license text in README
```

No TypeScript errors in new files (`tsc --noEmit` — pre-existing test type errors in `src/__tests__/` are out of scope and pre-date this plan).

## Foundation for Plan 32-02

`generated.ts` exports exactly the shape Plan 32-02 depends on:
```typescript
export const DESIGN_MD: Record<string, string> = {
  'claude': `...`,
  'mistral-ai': `...`,  // kebab-slug
  'linear-app': `...`,
  // ... 31 entries
}
```
Plan 32-02 imports `DESIGN_MD` from this module and builds 31 `CustomSkill` entries with `modifierPrompt: DESIGN_MD['<slug>'] ?? ''`.

## Self-Check: PASSED

- `scripts/fetch-design-md.ts` exists: FOUND
- `src/lib/plugins/skills/design-md/generated.ts` exists: FOUND
- `src/lib/plugins/skills/design-md/README.md` exists: FOUND
- `package.json` has `skills:refresh`: FOUND
- Commit `6b7255d`: FOUND
- Commit `fc42bed`: FOUND
