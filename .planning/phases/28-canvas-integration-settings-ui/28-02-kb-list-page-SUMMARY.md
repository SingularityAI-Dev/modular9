---
phase: 28-canvas-integration-settings-ui
plan: "02"
name: KB list page + create modal + nav entry
subsystem: settings-ui
tags: [knowledge-base, settings, rsc, client-components]
dependency_graph:
  requires: [Phase 27 KB REST API]
  provides: [/settings/knowledge-bases route, KbList component, CreateKbDialog, DeleteKbDialog, settings nav entry]
  affects: [src/app/(platform)/settings/page.tsx]
tech_stack:
  added: []
  patterns: [RSC + router.refresh (D-21), server-only helper, shadcn Dialog + AlertDialog]
key_files:
  created:
    - src/lib/knowledge-base/list.ts
    - src/app/(platform)/settings/knowledge-bases/page.tsx
    - src/components/settings/kb/kb-list.tsx
    - src/components/settings/kb/create-kb-dialog.tsx
    - src/components/settings/kb/delete-kb-dialog.tsx
  modified:
    - src/app/(platform)/settings/page.tsx
decisions:
  - D-07 (3-col card grid), D-09 (cascade-count delete copy), D-11 (no-KBs empty state), D-12 (settings nav), D-21 (RSC + direct DB read + router.refresh)
metrics:
  duration_minutes: 12
  completed: "2026-05-11T10:44:14Z"
  tasks_completed: 2
  files_changed: 6
---

# Phase 28 Plan 02: KB List Page + Create Modal + Nav Entry Summary

**One-liner:** `/settings/knowledge-bases` RSC page with server-side DB helper, 3-column card grid, Create-KB Dialog (POST /api/knowledge-bases), Delete-KB AlertDialog with locked cascade-count copy (?confirm=true), and Knowledge Bases nav link on /settings.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 28-02-T1 | Server-side list helper + RSC list page + nav entry | 7a58235 | src/lib/knowledge-base/list.ts, src/app/(platform)/settings/knowledge-bases/page.tsx, src/app/(platform)/settings/page.tsx |
| 28-02-T2 | KbList client + empty state + create + delete dialogs | 8783f9f | src/components/settings/kb/kb-list.tsx, src/components/settings/kb/create-kb-dialog.tsx, src/components/settings/kb/delete-kb-dialog.tsx |

## Artifacts

### src/lib/knowledge-base/list.ts
- `import "server-only"` enforces server-only constraint at compile time
- `listKnowledgeBasesForUser(userId)` queries `knowledgeBases` table directly (per D-21), scoped by `userId` with `eq(knowledgeBases.userId, userId)` — no IDOR leakage
- Returns `KnowledgeBaseListRow[]` with `{ id, name, description, documentCount, chunkCount, updatedAt, createdAt }`
- Ordered by `desc(knowledgeBases.updatedAt)` — most recently updated first

### src/app/(platform)/settings/knowledge-bases/page.tsx
- `export const dynamic = "force-dynamic"` — opt out of static rendering
- `await auth()` + `redirect("/auth/signin")` if no session (T-28-02-03 mitigated)
- `await listKnowledgeBasesForUser(session.user.id)` — direct DB read per D-21
- `max-w-5xl` layout (wider than api-keys' 2xl to accommodate 3-col grid)
- Delegates all client interactivity to `<KbList bases={bases} />`

### src/components/settings/kb/kb-list.tsx
- `'use client'` — handles all interactive state
- Empty state (D-11 locked copy verbatim):
  - Heading: **"No knowledge bases yet"**
  - Helper: **"Create one to ground specialist outputs in your own documents."**
  - CTA: "Create knowledge base" → opens CreateKbDialog
  - Icon: `lucide/Database` at h-8 w-8 muted
- Grid: `grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4` (D-07 responsive 3-col)
- Each card: KB name (Link to detail page), description (truncated), documentCount + chunkCount badges, relative date
- Per-card Delete button → opens DeleteKbDialog with that KB as target
- Header Create button when KBs exist
- `router.refresh()` after create and delete mutations (no SWR per D-21)

### src/components/settings/kb/create-kb-dialog.tsx
- `'use client'` + shadcn Dialog
- Form with name (required, max 120) + description (optional, max 500, Textarea)
- `POST /api/knowledge-bases` with `{ name, description? }` JSON body
- Error display from API response `body.error`
- `onCreated()` → triggers `router.refresh()` in parent

### src/components/settings/kb/delete-kb-dialog.tsx
- `'use client'` + shadcn AlertDialog
- Locked D-09 cascade-count copy (verbatim):
  **`Delete "{KB name}"? This will permanently remove {N} documents and {M} chunks. This cannot be undone.`**
- `DELETE /api/knowledge-bases/${target.id}?confirm=true` (Phase 27 D-17 required param)
- Destructive red Delete button; Cancel as default action
- `onDeleted()` → triggers `router.refresh()` in parent

### src/app/(platform)/settings/page.tsx (modified)
- Added "Knowledge Bases" section before existing "API Keys (headless)" section (D-12)
- `href="/settings/knowledge-bases"` link: "Manage Knowledge Bases →"
- Surgical: only new section + Separator inserted; no other changes

## Locked Copy Verified

### D-11 Empty state (no KBs)
- Heading: `No knowledge bases yet` — VERBATIM in kb-list.tsx
- Helper: `Create one to ground specialist outputs in your own documents.` — VERBATIM in kb-list.tsx
- Icon: `lucide/Database`

### D-09 Delete confirmation template
- `Delete "${target.name}"? This will permanently remove ${target.documentCount} documents and ${target.chunkCount} chunks. This cannot be undone.` — VERBATIM in delete-kb-dialog.tsx (interpolated at runtime)

## Security Verified

| Threat | Disposition | Evidence |
|--------|-------------|---------|
| T-28-02-01 XSS | Mitigated | No `dangerouslySetInnerHTML` in any kb/ component; all user strings via JSX interpolation |
| T-28-02-02 IDOR | Mitigated | `listKnowledgeBasesForUser(userId)` WHERE-scoped; DELETE ownership enforced server-side (Phase 27) |
| T-28-02-03 Unauth access | Mitigated | `redirect("/auth/signin")` if `!session?.user?.id` |
| T-28-02-05 DELETE without confirm | Accept | Server enforces `?confirm=true`; UI always sends it |

## Verification

TypeScript: `npx tsc --noEmit` — zero errors in new files (pre-existing test mock errors in `src/__tests__/` are out of scope; introduced before this plan).

ESLint: `npm run lint` — zero errors or warnings in new files.

File existence checks:
- `src/lib/knowledge-base/list.ts` — exists, exports `listKnowledgeBasesForUser`
- `src/app/(platform)/settings/knowledge-bases/page.tsx` — exists, contains `redirect("/auth/signin")` + `dynamic = "force-dynamic"`
- `src/components/settings/kb/kb-list.tsx` — exists
- `src/components/settings/kb/create-kb-dialog.tsx` — exists
- `src/components/settings/kb/delete-kb-dialog.tsx` — exists
- `src/app/(platform)/settings/page.tsx` — contains `href="/settings/knowledge-bases"`

## Deviations from Plan

None — plan executed exactly as written.

## Known Stubs

None — no placeholder data or hardcoded empty values. All data flows from server-fetched `listKnowledgeBasesForUser` which reads real DB rows.

## Self-Check: PASSED
