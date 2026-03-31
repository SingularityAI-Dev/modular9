---
phase: 05-docker-self-host-packaging-and-deployment
plan: 03
subsystem: ui
tags: [setup-gate, self-host, middleware, admin-creation, workflow-export, workflow-import, health-check, next-auth]

# Dependency graph
requires:
  - phase: 05-01
    provides: docker-compose.self-host.yml with SELF_HOST_MODE=true env var on app service, Dockerfile, setup.sh
  - phase: 05-02
    provides: /api/health endpoint with db/redis/worker status, VersionBanner component
  - phase: 01-foundation
    provides: users table schema, auth session utilities, bcrypt, drizzle db
  - phase: 02-canvas-plugin-system
    provides: canvas-toolbar.tsx, workflows server actions, CanvasStore
provides:
  - First-run setup gate: middleware redirects all routes to /setup until modular9-setup-complete cookie is set
  - src/app/(setup)/setup/page.tsx: server component checking isSetupComplete, renders SetupForm
  - src/app/(setup)/setup/setup-form.tsx: client component with live /api/health polling and admin creation form
  - src/actions/setup.ts: isSetupComplete, createAdminAccount, getHealthStatus server actions
  - Workflow export: version 1 JSON schema with structural data only (no credentials/IDs)
  - Workflow import: validates version 1 format, creates workflow with (imported) suffix
  - WorkflowImportDialog: file picker dialog with FileReader and inline error display
  - VersionBanner rendered above platform shell in (platform)/layout.tsx
affects:
  - phase: 06 (any future phase involving platform layout or workflow portability)

# Tech tracking
tech-stack:
  added: [shadcn/ui Dialog component]
  patterns:
    - Setup gate pattern: middleware checks SELF_HOST_MODE + cookie before NextAuth authorized callback
    - Cookie sentinel pattern: document.cookie sets non-HttpOnly modular9-setup-complete gate cookie after admin creation
    - Workflow portability schema: version 1 JSON with name + canvas (nodes/edges/viewport), NO user IDs or credentials
    - Dynamic export on server components querying DB: export const dynamic = "force-dynamic"

key-files:
  created:
    - src/actions/setup.ts
    - src/app/(setup)/setup/page.tsx
    - src/app/(setup)/setup/setup-form.tsx
    - src/components/canvas/workflow-import-dialog.tsx
    - src/components/ui/dialog.tsx
  modified:
    - middleware.ts
    - src/actions/workflows.ts
    - src/components/canvas/canvas-toolbar.tsx
    - src/app/(platform)/layout.tsx

key-decisions:
  - "[05-03]: Setup gate checks SELF_HOST_MODE env var — SaaS deployments (no env var) skip the gate entirely, zero middleware overhead"
  - "[05-03]: modular9-setup-complete is a non-HttpOnly cookie — middleware reads it directly (not session-based), intentional since it is a UI gate not a security token"
  - "[05-03]: Setup page uses export const dynamic = 'force-dynamic' — prevents build-time prerender failure when no DB is available at build time"
  - "[05-03]: Export schema version 1 includes only name + canvas (nodes/edges/viewport) — no user IDs, workflow IDs, API keys, or run history; locked portability decision"
  - "[05-03]: Import appends (imported) suffix to workflow name — prevents name collision, signals provenance to user"
  - "[05-03]: WorkflowImportDialog uses FileReader (not fetch) to read local file contents before calling server action"

patterns-established:
  - "Setup gate pattern: middleware wrapper around NextAuth auth() checks SELF_HOST_MODE + cookie first, then falls through to NextAuth authorized callback"
  - "Workflow export/import v1 schema: { version: 1, exportedAt: ISO, workflow: { name, canvas } } — version field enables future migration"

requirements-completed: [DEPL-02, DEPL-04]

# Metrics
duration: 5min
completed: 2026-03-01
---

# Phase 5 Plan 03: Setup Gate, Admin Creation, and Workflow Export/Import Summary

**First-run setup gate via middleware + cookie sentinel blocking all routes until admin account created, live health status indicators, and version 1 workflow export/import for cross-deployment portability with no credential leakage.**

## Performance

- **Duration:** 5 min
- **Started:** 2026-03-01T07:42:20Z
- **Completed:** 2026-03-01T07:47:27Z
- **Tasks:** 2
- **Files modified:** 9 (5 created, 4 modified)

## Accomplishments

- Built setup gate in middleware: SELF_HOST_MODE check + modular9-setup-complete cookie blocks all routes until admin exists, SaaS mode untouched
- Created setup page with live /api/health polling (3s interval) showing DB/Redis/Worker status indicators, plus admin account creation form with bcrypt hashing
- Added exportWorkflow and importWorkflow server actions to workflows.ts: v1 schema exports only structural canvas data, import validates and creates with "(imported)" suffix
- Created WorkflowImportDialog with FileReader-based file picking, inline validation, and error display
- Added Export (Download) and Import (Upload) buttons to canvas toolbar with visual separator, placed alongside Save button
- Wired VersionBanner into platform layout above sidebar/topbar

## Task Commits

Each task was committed atomically:

1. **Task 1: First-run setup page and middleware gate** - `d5faddb` (feat)
2. **Task 2: Workflow export/import for cross-deployment portability** - `18dffb5` (feat)

**Plan metadata:** (docs commit — in progress)

## Files Created/Modified

- `src/actions/setup.ts` - New: isSetupComplete (user count), createAdminAccount (bcrypt, unique guard), getHealthStatus (fetch /api/health)
- `middleware.ts` - Updated: setup gate wraps NextAuth auth(), checks SELF_HOST_MODE + modular9-setup-complete cookie
- `src/app/(setup)/setup/page.tsx` - New: server component with dynamic export, isSetupComplete check, redirects if complete
- `src/app/(setup)/setup/setup-form.tsx` - New: client component, polls /api/health every 3s, admin creation form, sets cookie on success
- `src/actions/workflows.ts` - Added exportWorkflow and importWorkflow at end of file
- `src/components/canvas/workflow-import-dialog.tsx` - New: Dialog with file input, FileReader, importWorkflow call, error display
- `src/components/canvas/canvas-toolbar.tsx` - Added Export/Import buttons with separator, WorkflowImportDialog render, handleExport/handleImported handlers
- `src/app/(platform)/layout.tsx` - Added VersionBanner above platform shell (flex-col wrapper added)
- `src/components/ui/dialog.tsx` - New: shadcn Dialog component (auto-installed)

## Decisions Made

- **Setup gate is cookie-based, not session-based:** The `modular9-setup-complete` cookie is a non-HttpOnly UI gate set via `document.cookie` on the client after admin creation. It is not a security token — the actual admin account is the real gate. This keeps the middleware simple (no DB lookup on every request).
- **SaaS mode skips gate entirely:** `if (process.env.SELF_HOST_MODE === "true")` — if the env var is absent or falsy, the entire gate block is skipped. Zero overhead for SaaS deployments.
- **`export const dynamic = "force-dynamic"` on setup page:** Without this, Next.js prerendering at build time queries the database and fails. Dynamic rendering ensures the check happens per-request.
- **Export v1 schema exclusions are locked:** Deliberately excludes workflow IDs, user IDs, API keys, execution history, and trigger configs. Only `name`, `nodes`, `edges`, `viewport` are portable.
- **Window navigation for imported workflow:** `window.location.href = /canvas?workflowId=...` on import success — simplest reliable navigation that loads the new workflow on the canvas.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Installed missing shadcn Dialog component**
- **Found during:** Task 2 (workflow-import-dialog.tsx)
- **Issue:** `@/components/ui/dialog` not present in project — TypeScript error `Cannot find module`
- **Fix:** Ran `npx shadcn@latest add dialog --yes`; component created at `src/components/ui/dialog.tsx`
- **Files modified:** `src/components/ui/dialog.tsx`
- **Verification:** `npx tsc --noEmit --skipLibCheck` passes cleanly
- **Committed in:** `18dffb5` (Task 2 commit)

**2. [Rule 1 - Bug] Added `export const dynamic = "force-dynamic"` to setup page**
- **Found during:** Task 2 verification (next build)
- **Issue:** Next.js build prerendered `/setup` as static, triggering DB query at build time (`getaddrinfo ENOTFOUND postgres`), causing build failure
- **Fix:** Added `export const dynamic = "force-dynamic"` to `src/app/(setup)/setup/page.tsx`
- **Files modified:** `src/app/(setup)/setup/page.tsx`
- **Verification:** `npx next build` completed successfully; `/setup` shown as `ƒ` (dynamic)
- **Committed in:** `18dffb5` (Task 2 commit)

---

**Total deviations:** 2 auto-fixed (1 blocking, 1 bug)
**Impact on plan:** Both fixes necessary for build-time correctness. No scope creep.

## Issues Encountered

None beyond the two auto-fixed deviations above.

## User Setup Required

None - this plan adds application-layer features that activate automatically based on the `SELF_HOST_MODE` environment variable set in `docker-compose.self-host.yml` (Plan 01).

## Next Phase Readiness

- Phase 5 is now complete: infrastructure (Plan 01), runtime safety (Plan 02), and application setup gate + portability (Plan 03) all shipped
- Self-host operators: run `setup.sh`, `docker compose -f docker-compose.self-host.yml up -d`, visit the domain — the setup gate will appear on first load
- Workflow export/import works on both SaaS and self-host deployments independently of SELF_HOST_MODE

## Self-Check: PASSED

All 5 created files verified present on disk. Both task commits (d5faddb, 18dffb5) verified in git history.

---
*Phase: 05-docker-self-host-packaging-and-deployment*
*Completed: 2026-03-01*
