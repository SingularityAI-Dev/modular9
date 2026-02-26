---
phase: 01-foundation
plan: 06
subsystem: ui
tags: [nextjs, tailwindcss, shadcn, byok, settings, shell, sidebar, radix-ui]

# Dependency graph
requires:
  - phase: 01-04
    provides: credentials server actions (saveApiKey, getApiKeys, deleteApiKey, testConnection, saveDefaultModel, getDefaultModel)
  - phase: 01-03
    provides: auth() function, session handling, middleware route protection
provides:
  - Authenticated platform shell: left sidebar + top bar wrapping all platform routes
  - Sidebar with Plugin Library, Workflows (placeholders), Settings nav links
  - TopBar with wordmark and gear icon linking to /settings
  - UserMenu avatar dropdown with sign-out
  - /settings page with full BYOK credential management UI
  - ApiKeyRow, ApiKeyForm, TestConnectionButton, DefaultModelSelector components
affects: [phase-2-canvas, all-future-platform-routes]

# Tech tracking
tech-stack:
  added:
    - shadcn dropdown-menu (radix-ui DropdownMenu)
    - shadcn select (radix-ui Select)
  patterns:
    - Platform shell: left sidebar (w-56) + flex-col content area with TopBar + main
    - Server Component settings page loading data server-side, client components for interactivity
    - router.refresh() after server action mutations to trigger RSC re-render
    - useTransition for non-blocking server action calls with pending state
    - DropdownMenuItem uses variant="destructive" prop (not className override) for shadcn v3

key-files:
  created:
    - src/app/(platform)/settings/page.tsx
    - src/components/shell/sidebar.tsx
    - src/components/shell/top-bar.tsx
    - src/components/shell/user-menu.tsx
    - src/components/settings/api-key-row.tsx
    - src/components/settings/api-key-form.tsx
    - src/components/settings/test-connection-button.tsx
    - src/components/settings/default-model-selector.tsx
    - src/components/ui/dropdown-menu.tsx
    - src/components/ui/select.tsx
  modified:
    - src/app/(platform)/layout.tsx
    - src/app/(platform)/canvas/page.tsx

key-decisions:
  - "Sidebar uses bg-sidebar (not bg-sidebar-background) — CSS token in globals.css is --sidebar not --sidebar-background; matched actual token"
  - "DropdownMenuItem uses variant=destructive prop instead of className text-destructive — shadcn v3 DropdownMenuItem exposes variant prop for destructive styling"
  - "shadcn dropdown-menu and select installed via npx shadcn@latest add — both use radix-ui unified package (matching existing avatar, separator patterns)"

patterns-established:
  - "Platform shell pattern: layout.tsx calls auth(), redirects if no session, renders <Sidebar><TopBar user={session.user}><main>{children}</main></TopBar></Sidebar>"
  - "Settings mutation pattern: client component calls server action in startTransition, calls router.refresh() on success for RSC re-render"
  - "Shadcn components installed with npx shadcn@latest add — automatically uses radix-ui unified package pattern"

requirements-completed: [SETT-01, FNDN-04]

# Metrics
duration: 10min
completed: 2026-02-26
---

# Phase 1 Plan 6: Platform Shell and Settings UI Summary

**Authenticated platform shell (sidebar + top bar) with /settings page wiring BYOK credential UI to AES-256-GCM server actions — masking, testing, and deleting API keys per provider with persistence.**

## Performance

- **Duration:** ~10 min
- **Started:** 2026-02-26T14:09:59Z
- **Completed:** 2026-02-26T14:21:00Z
- **Tasks:** 2
- **Files modified:** 12

## Accomplishments

- Platform layout.tsx replaced from one-line placeholder to real authenticated shell with Sidebar + TopBar, auth gate redirecting unauthenticated users to /login
- Left sidebar with three labelled nav items: Plugin Library (placeholder/disabled), Workflows (placeholder/disabled), Settings (active link)
- TopBar with Vulpin Modular wordmark, gear icon (href=/settings), and UserMenu avatar dropdown with sign-out
- Full /settings page: OpenAI and Anthropic provider sections each with masked key display, TestConnectionButton, delete, ApiKeyForm, and DefaultModelSelector — all wired to credentials server actions

## Task Commits

Each task was committed atomically:

1. **Task 1: Platform shell layout — sidebar + top bar** - `986ff65` (feat)
2. **Task 2: Settings page with full BYOK credential UI** - `95f5cad` (feat)

**Plan metadata:** (docs commit after SUMMARY creation)

## Files Created/Modified

- `src/app/(platform)/layout.tsx` - Authenticated platform shell with auth gate, Sidebar + TopBar composition
- `src/app/(platform)/canvas/page.tsx` - Updated to empty state with "Start by adding your first node" hint
- `src/app/(platform)/settings/page.tsx` - Server Component loading keys + defaultModel, renders two provider sections
- `src/components/shell/sidebar.tsx` - Left sidebar with Plugin Library/Workflows (placeholder), Settings nav links
- `src/components/shell/top-bar.tsx` - Top bar with wordmark, gear icon (/settings), UserMenu
- `src/components/shell/user-menu.tsx` - Avatar dropdown menu with sign-out via next-auth/react
- `src/components/settings/api-key-row.tsx` - Shows masked key, TestConnectionButton, delete button wired to deleteApiKey
- `src/components/settings/api-key-form.tsx` - Password input form calling saveApiKey, router.refresh() on success
- `src/components/settings/test-connection-button.tsx` - Calls testConnection, shows inline CheckCircle/XCircle + message
- `src/components/settings/default-model-selector.tsx` - Select dropdown calling saveDefaultModel, router.refresh() on success
- `src/components/ui/dropdown-menu.tsx` - shadcn DropdownMenu (installed via npx shadcn@latest add)
- `src/components/ui/select.tsx` - shadcn Select (installed via npx shadcn@latest add)

## Decisions Made

- **CSS token correction:** Plan specified `bg-sidebar-background` but the actual CSS variable defined in globals.css is `--sidebar` (not `--sidebar-background`). Used `bg-sidebar` to match the real token.
- **DropdownMenuItem destructive styling:** Plan used `className="text-destructive focus:text-destructive"` but shadcn v3's DropdownMenuItem exposes a `variant="destructive"` prop that handles styling properly. Used the prop-based approach.
- **shadcn v3 component installation:** Both dropdown-menu and select installed via `npx shadcn@latest add`. They correctly use the `radix-ui` unified package (same pattern as avatar, separator, card already in the project).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Corrected sidebar CSS token from bg-sidebar-background to bg-sidebar**
- **Found during:** Task 1 (Platform shell layout)
- **Issue:** Plan spec used `bg-sidebar-background` but globals.css defines `--sidebar` (not `--sidebar-background`). Using a non-existent token would produce no background styling.
- **Fix:** Used `bg-sidebar` to match the actual CSS custom property defined in globals.css.
- **Files modified:** `src/components/shell/sidebar.tsx`
- **Verification:** Build passes; sidebar background token resolves correctly.
- **Committed in:** `986ff65` (Task 1 commit)

**2. [Rule 1 - Bug] Used DropdownMenuItem variant prop instead of className for destructive styling**
- **Found during:** Task 1 (UserMenu component)
- **Issue:** Plan specified `className="text-destructive focus:text-destructive"` for the sign-out item, but shadcn v3 DropdownMenuItem exposes a `variant="destructive"` prop that is the correct API for this pattern.
- **Fix:** Used `variant="destructive"` prop on DropdownMenuItem.
- **Files modified:** `src/components/shell/user-menu.tsx`
- **Verification:** Build passes with no TypeScript errors.
- **Committed in:** `986ff65` (Task 1 commit)

---

**Total deviations:** 2 auto-fixed (both Rule 1 - bug, CSS token mismatch and shadcn prop API)
**Impact on plan:** Both fixes ensure correct runtime behaviour. No scope creep.

## Issues Encountered

None beyond the two auto-fixed styling discrepancies above.

## User Setup Required

None - all components use existing server actions and auth infrastructure. No new environment variables or external service configuration required.

## Next Phase Readiness

- Platform shell is complete — all Phase 2 canvas routes will automatically receive the Sidebar + TopBar from the platform layout
- /settings page is fully functional — SETT-01 requirement fully addressed
- Credentials server actions are now wired to a real UI — authenticated users can manage BYOK API keys
- Phase 2 can focus on the canvas and plugin system; platform infrastructure is in place

---
*Phase: 01-foundation*
*Completed: 2026-02-26*

## Self-Check: PASSED

- [x] `src/app/(platform)/layout.tsx` exists and imports Sidebar + TopBar
- [x] `src/app/(platform)/settings/page.tsx` exists and calls getApiKeys + getDefaultModel
- [x] `src/components/shell/sidebar.tsx` exists
- [x] `src/components/shell/top-bar.tsx` exists with href="/settings"
- [x] `src/components/shell/user-menu.tsx` exists
- [x] `src/components/settings/api-key-row.tsx` exists
- [x] `src/components/settings/api-key-form.tsx` exists
- [x] `src/components/settings/test-connection-button.tsx` exists
- [x] `src/components/settings/default-model-selector.tsx` exists
- [x] `.planning/phases/01-foundation/01-06-SUMMARY.md` exists
- [x] Task 1 commit: `986ff65` verified in git log
- [x] Task 2 commit: `95f5cad` verified in git log
