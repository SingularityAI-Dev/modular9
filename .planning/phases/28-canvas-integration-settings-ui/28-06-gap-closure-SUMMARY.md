---
phase: 28
plan: "28-06"
name: gap-closure
subsystem: plugins, settings-auth
tags: [gap-closure, plugin-manifest, auth-redirect, uat]
dependency_graph:
  requires: [28-01, 28-02, 28-05]
  provides: [GAP-28-01-fix, GAP-28-02-fix]
  affects: [KB plugin registry loading, /settings/* auth redirect chain]
tech_stack:
  added: []
  patterns: [zod-validated plugin manifest, Next.js redirect()]
key_files:
  created: []
  modified:
    - src/plugins/knowledge-base/plugin.json
    - src/app/(platform)/settings/knowledge-bases/page.tsx
    - src/app/(platform)/settings/knowledge-bases/[id]/page.tsx
    - src/app/(platform)/settings/page.tsx
    - .planning/phases/28-canvas-integration-settings-ui/28-HUMAN-UAT.md
decisions:
  - "Placed version field immediately after id to match plugin manifest convention"
  - "Fixed all three /settings/* redirect sites in a single commit for consistency"
  - "UAT items #3/#4/#11 marked resolved-pending-reverify (not passed) — live prod verification still required"
metrics:
  duration: "~10 minutes"
  completed: "2026-05-11"
  tasks_completed: 3
  tasks_total: 3
  files_modified: 5
---

# Phase 28 Plan 06: Gap Closure Summary

**One-liner:** Added missing `version: 1.0.0` to KB plugin manifest (fixes silent Zod skip and missing Knowledge category in canvas) and corrected three `/settings/*` auth redirects from 404-returning `/auth/signin` to canonical `/login`.

## Tasks Completed

| Task | Description | Commit | Files |
|------|-------------|--------|-------|
| T1 | GAP-28-01: Add `version` field to KB plugin manifest | `011b836` | `src/plugins/knowledge-base/plugin.json` |
| T2 | GAP-28-02: Replace `/auth/signin` with `/login` at 3 redirect sites | `75533a1` | `settings/knowledge-bases/page.tsx`, `settings/knowledge-bases/[id]/page.tsx`, `settings/page.tsx` |
| T3 | UAT bookkeeping: mark tests #3/#4/#11 resolved, log gaps | `4ece1a0` | `.planning/.../28-HUMAN-UAT.md` |

## Root Causes Fixed

### GAP-28-01 — KB plugin manifest missing `version`
- `PluginManifestSchema` at `src/types/plugin.ts:92` requires `z.string().regex(/^\d+\.\d+\.\d+/)` 
- `registry.ts:152` called `PluginManifestSchema.safeParse(legacy)` — failed silently, caught at lines 55–57
- Effect chain: plugin skipped → `/api/plugins` returned 161 instead of 162 → `connectors-panel.tsx:115` filtered out Knowledge category (`g.connectors.length === 0`) → KB tile invisible in canvas sidebar → UAT #3 and #4 unverifiable
- Fix: one-line insert `"version": "1.0.0"` immediately after `"id"` in `plugin.json`

### GAP-28-02 — Wrong auth redirect target across `/settings/*`
- All three pages redirected unauthenticated users to `/auth/signin`
- `/auth/signin` returns 404 in production — canonical route is `/login` (confirmed by `src/app/page.tsx:4`)
- Fix: exact-string replace at lines 13, 18, 23 across the three affected files

## Verification

```bash
# T1
grep -F '"version": "1.0.0"' src/plugins/knowledge-base/plugin.json
# → "version": "1.0.0",  (exits 0)

node -e "const j=JSON.parse(require('fs').readFileSync('src/plugins/knowledge-base/plugin.json','utf8')); console.log(j.version)"
# → 1.0.0

# T2
grep -rE 'redirect\("/auth/signin"\)' "src/app/(platform)/settings/" | wc -l
# → 0

grep -rE 'redirect\("/login"\)' "src/app/(platform)/settings/" | wc -l
# → 3

# TypeScript
npx tsc --noEmit 2>&1 | grep -E "\(platform\)/settings"
# → (no output — no new errors in changed files)

# T3 UAT file
grep "^pending:" .planning/phases/28-canvas-integration-settings-ui/28-HUMAN-UAT.md
# → pending: 9

grep "passed_pending_reverify:" .planning/phases/28-canvas-integration-settings-ui/28-HUMAN-UAT.md
# → passed_pending_reverify: 3
```

All checks: PASS.

## Deviations from Plan

None — plan executed exactly as written. The `updated:` frontmatter in 28-HUMAN-UAT.md was already `2026-05-11` so that step was a no-op.

## Known Stubs

None — both fixes are concrete code changes with no placeholder values.

## Threat Flags

None — both changes are static textual replacements at trust boundaries already covered by existing auth middleware. No new network endpoints, auth paths, or schema changes introduced.

## Self-Check: PASSED

- `src/plugins/knowledge-base/plugin.json` — `"version": "1.0.0"` present
- `src/app/(platform)/settings/knowledge-bases/page.tsx` — `redirect("/login")` at line 13
- `src/app/(platform)/settings/knowledge-bases/[id]/page.tsx` — `redirect("/login")` at line 18
- `src/app/(platform)/settings/page.tsx` — `redirect("/login")` at line 23
- `.planning/phases/28-canvas-integration-settings-ui/28-HUMAN-UAT.md` — pending: 9, passed_pending_reverify: 3, 2 gaps logged
- Commits 011b836, 75533a1, 4ece1a0 all present in git log

## Addendum — Incomplete GAP-28-01 diagnosis caught on prod re-verification

After the gap-closure commits landed and Vercel redeployed, Cowork ran live verification against prod:

```js
fetch('/api/plugins').then(r => r.json()).then(p => ({ total: p.length, hasKB: !!p.find(x => x.id === 'knowledge-base') }))
// → { total: 161, hasKB: false }
```

The `version` fix landed but the registry still skipped the KB plugin. Adding `version` only un-blocked the first of two Zod constraints — parse then hit `category: z.enum(PLUGIN_CATEGORIES).optional()` at `src/types/plugin.ts:89`, and `"category": "build"` is not a member of `PLUGIN_CATEGORIES` (valid: `knowledge-work`, `financial-services`, `frontend-design`, `code-quality`, `backend-devops`, `integrations`, `content`, `social`, `agency`, `media`, `creator`, `security`, `data`, `web-development`).

Sample of sibling connector manifests (outlook, twitter, claude-code, upstash, webhook, semrush-connector) all use `"category": "integrations"`. KB falls in the same class.

**Fix:** changed `"category": "build"` → `"category": "integrations"` in `src/plugins/knowledge-base/plugin.json`.

**Lesson logged:** GAP-28-01 originally identified the proximate Zod failure (missing `version`) without walking the rest of the schema chain. When fixing manifest validation, every field in the manifest needs to be checked against the schema, not just the first one that errored. Future gap-closure diagnoses should grep `PluginManifestSchema` end-to-end before declaring root cause.

**Verify (post-redeploy):**

```bash
grep -F '"category": "integrations"' src/plugins/knowledge-base/plugin.json
# → "category": "integrations",  (exits 0)
```

Live prod check after Vercel redeploys: `/api/plugins` should return `total: 162` and include `id: "knowledge-base"`. UAT items #3 and #4 then unblock for end-to-end browser verification.
