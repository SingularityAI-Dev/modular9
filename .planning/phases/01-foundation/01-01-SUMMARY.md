---
phase: 01-foundation
plan: 01
subsystem: ui
tags: [nextjs, tailwind, shadcn, next-themes, oklch, typescript, drizzle, auth-js, bcrypt, resend]

# Dependency graph
requires: []
provides:
  - Next.js 16.x App Router scaffold with src/app/ directory structure
  - Tailwind v4 dark-only OKLCH token set in globals.css
  - shadcn/ui initialized (New York style, neutral base, CSS variables)
  - 8 core shadcn components: button, input, form, card, avatar, badge, label, separator
  - ThemeProvider with forcedTheme="dark" — no light mode possible
  - All Phase 1 npm dependencies installed
  - .env.example with all required environment variables
affects: [01-02, 01-03, 01-04, 01-05, 01-06, all-phases]

# Tech tracking
tech-stack:
  added:
    - next@16.1.6
    - next-themes@0.4.6
    - tailwindcss@4.2.1
    - shadcn@3.8.5 (CLI)
    - bcrypt@6.0.0
    - resend@6.9.2
    - react-hook-form@7.71.2
    - "@hookform/resolvers@5.2.2"
    - lucide-react@0.575.0
    - zod@4.3.6
    - class-variance-authority@0.7.1
    - clsx@2.1.1
    - tailwind-merge@3.5.0
    - tw-animate-css@1.4.0
  patterns:
    - Tailwind v4 CSS-first config (no tailwind.config.ts)
    - "@custom-variant dark (&.dark, .dark *) for shadcn dark: utility compatibility"
    - "@theme inline block for Tailwind v4 CSS variable mapping"
    - ThemeProvider wrapping root layout with forcedTheme for no-flash dark mode
    - shadcn/ui component ownership (files in src/components/ui/, not a package)

key-files:
  created:
    - src/app/globals.css
    - src/app/layout.tsx
    - src/app/page.tsx
    - src/components/theme-provider.tsx
    - src/components/ui/button.tsx
    - src/components/ui/input.tsx
    - src/components/ui/form.tsx
    - src/components/ui/card.tsx
    - src/components/ui/avatar.tsx
    - src/components/ui/badge.tsx
    - src/components/ui/label.tsx
    - src/components/ui/separator.tsx
    - src/lib/utils.ts
    - next.config.ts
    - postcss.config.mjs
    - components.json
    - .env.example
    - .gitignore
  modified:
    - package.json
    - tsconfig.json

key-decisions:
  - "Dark-only token set placed in :root (not .dark class) — since theme is forced, all tokens apply unconditionally; avoids CSS specificity issues"
  - "Kept shadcn @theme inline block for Tailwind v4 CSS-to-utility variable mapping — required for color utilities like bg-background to work"
  - "shadcn init overwrote globals.css with dual light/dark tokens; restored dark-only OKLCH set and removed light :root block"
  - "Removed package.json type:commonjs field — Next.js App Router requires module resolution via bundler (tsconfig.json already set moduleResolution:bundler)"
  - "Added dev/build/start/lint scripts to package.json — missing from prior Drizzle-only setup"

patterns-established:
  - "Pattern: Tailwind v4 dark variant via @custom-variant dark (&.dark, .dark *) in globals.css"
  - "Pattern: All OKLCH tokens in :root (dark-only app), no .dark variant needed at CSS level"
  - "Pattern: ThemeProvider forcedTheme=dark in root layout prevents any theme toggle"

requirements-completed: [FNDN-05]

# Metrics
duration: 8min
completed: 2026-02-26
---

# Phase 01 Plan 01: Next.js Scaffold + Tailwind v4 OKLCH Dark Theme + shadcn/ui Summary

**Next.js 16 App Router scaffold with Tailwind v4 OKLCH dark-only tokens, shadcn/ui (New York style, 8 components), and forcedTheme dark ThemeProvider — all Phase 1 dependencies installed**

## Performance

- **Duration:** 8 min
- **Started:** 2026-02-26T13:47:52Z
- **Completed:** 2026-02-26T13:56:00Z
- **Tasks:** 2
- **Files modified:** 22

## Accomplishments

- All Phase 1 npm packages installed: next, next-auth, drizzle-orm, postgres, bcrypt, resend, next-themes, zod, react-hook-form, @hookform/resolvers, lucide-react
- Tailwind v4 configured with dark-only OKLCH token set (`--background: oklch(0.145 0 0)` near-black, `--accent: oklch(0.18 0.05 250)` blue-grey)
- shadcn/ui initialized with New York style; 8 core components added to src/components/ui/
- ThemeProvider wraps root layout with `forcedTheme="dark"` — dark is permanent, no toggle possible
- `npm run build` exits 0 with no TypeScript or Tailwind errors

## Task Commits

Each task was committed atomically:

1. **Task 1: Initialize Next.js 15 project and install all Phase 1 dependencies** - `dc1f230` (feat)
2. **Task 2: Configure Tailwind v4 dark OKLCH tokens and initialize shadcn/ui** - `b7ef6d1` (feat)

**Plan metadata:** _(final docs commit follows)_

## Files Created/Modified

- `src/app/globals.css` — Tailwind v4 @import, @custom-variant dark, @theme inline, dark-only OKLCH token set
- `src/app/layout.tsx` — Root layout with Inter font and ThemeProvider(forcedTheme="dark")
- `src/app/page.tsx` — Minimal home page placeholder
- `src/components/theme-provider.tsx` — next-themes ThemeProvider wrapper component
- `src/components/ui/` — 8 shadcn/ui components (button, input, form, card, avatar, badge, label, separator)
- `src/lib/utils.ts` — cn() utility from shadcn init (clsx + tailwind-merge)
- `next.config.ts` — Minimal Next.js config
- `postcss.config.mjs` — Tailwind v4 @tailwindcss/postcss plugin
- `components.json` — shadcn config (New York style, neutral base, CSS variables, lucide icons)
- `package.json` — All Phase 1 deps, Next.js scripts (dev/build/start/lint)
- `tsconfig.json` — Next.js updated (jsx: react-jsx, include: .next/dev/types)
- `.env.example` — DATABASE_URL, REDIS_URL, AUTH_SECRET, AUTH_URL, OAuth IDs, ENCRYPTION_KEY, RESEND_API_KEY
- `.gitignore` — Excludes node_modules, .next/, .env.local, .env*.local

## Decisions Made

- **Dark-only `:root` tokens:** Since `forcedTheme="dark"` is set, the `.dark` class is always applied. Rather than maintaining both `:root` (light) and `.dark` (dark) token blocks, all tokens were placed in `:root` with dark values. This is simpler and avoids a flash of light colors if the `.dark` class were ever removed.
- **Removed `type: "commonjs"`:** The original package.json from plan 01-02 had `"type": "commonjs"` which conflicts with Next.js App Router's `moduleResolution: "bundler"`. Removed to prevent ES module resolution conflicts.
- **Kept `@theme inline` block:** shadcn/ui's Tailwind v4 init adds an `@theme inline` block that maps CSS custom properties to Tailwind color utilities. This is required for `bg-background`, `text-foreground` etc. to work in Tailwind v4.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Added postcss.config.mjs for Tailwind v4**
- **Found during:** Task 1 (scaffold setup)
- **Issue:** Tailwind v4 requires an explicit PostCSS config pointing to `@tailwindcss/postcss`; without it the build would fail
- **Fix:** Created `postcss.config.mjs` with `@tailwindcss/postcss` plugin
- **Files modified:** postcss.config.mjs
- **Verification:** Build passes with Tailwind CSS compiled
- **Committed in:** dc1f230 (Task 1 commit)

**2. [Rule 1 - Bug] Removed package.json `type: "commonjs"` conflicting with Next.js**
- **Found during:** Task 1 (package.json update)
- **Issue:** `"type": "commonjs"` in package.json conflicts with Next.js App Router's ESM-compatible module resolution
- **Fix:** Removed the field so Node.js uses default CJS resolution and Next.js bundler handles ESM imports
- **Verification:** Build passes without module resolution errors
- **Committed in:** dc1f230 (Task 1 commit)

**3. [Rule 1 - Bug] Restored dark-only OKLCH tokens after shadcn init overwrote globals.css**
- **Found during:** Task 2 (shadcn init)
- **Issue:** `npx shadcn@latest init --defaults` appended a full dual light/dark token block, with a `:root` block that had light values overriding the dark tokens already set in `@layer base`
- **Fix:** Rewrote globals.css to have a single `:root` block with dark OKLCH values, removed the light `:root` override, kept the `@theme inline` block from shadcn and `@custom-variant dark`
- **Files modified:** src/app/globals.css
- **Verification:** Build passes; --background is oklch(0.145 0 0) (near-black) unconditionally
- **Committed in:** b7ef6d1 (Task 2 commit)

---

**Total deviations:** 3 auto-fixed (1 blocking, 2 bugs)
**Impact on plan:** All auto-fixes necessary for correct build and dark theme rendering. No scope creep.

## Issues Encountered

None — all issues were auto-fixed inline.

## User Setup Required

None — no external service configuration required for this scaffold plan.

## Next Phase Readiness

- Next.js App Router scaffold is ready for feature development
- shadcn/ui components available for auth UI (plan 01-03)
- Dark theme is locked — no light mode concerns for any subsequent plan
- All Phase 1 npm dependencies installed — plans 01-03 through 01-06 can import without additional installs

---
*Phase: 01-foundation*
*Completed: 2026-02-26*
