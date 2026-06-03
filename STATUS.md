# Status

> Updated: 2026-06-03

## Where we are

Modular9 is a Next.js 15 visual workflow orchestrator (canvas + plugins + execution engine). Composer (AI workflow builder) correctness pass is shipped and stable: trigger invariant enforced in code, new-workflow overwrite data-loss fixed, complex-card truncation fixed. Latest session shipped the brand refresh (new m9 grid-mark logo as favicon + sidebar mark), including a Vercel image-optimizer cache bust via asset rename. Build green throughout.

## Recent

- 2026-06-03: Brand refresh: new m9 grid-mark logo live as favicon + sidebar brand; asset renamed to `m9-logo.png` to bust Vercel's cross-deploy image-optimizer cache. User confirmed live.
- 2026-06-01: `repairTriggerInvariant` post-parse repair (trigger invariant: one trigger + all roots wired). Live 7-card UAT caught an orphan-trigger case unit tests missed.
- 2026-06-01: New-workflow overwrite data-loss fixed (Composer resets workflow id → Save creates; AI bar refines current id) + "New workflow" toolbar button.
- 2026-06-01: Composer output slimmed (drop pluginColor/icon/skills) + agent `maxOutputTokens:8192`; pluginColor now resolved from registry by pluginId.
- 2026-05-31: Plugin registry memoized; Composer catalog pre-filtered/slimmed per request; auth enforced on /canvas + /settings.

## Next

- In-browser 7-card Composer UAT for the truncation fix (`413e179`): confirm first-attempt JSON parse (no truncation/retry) per card and correct node colors. Regression target: 4-email nurture. User runs this (has a login; `/canvas` is auth-guarded with no dev bypass).
- Follow-up: rename `src/middleware.ts` to `src/proxy.ts` (Next 16 deprecates the "middleware" convention; works with a warning today).
- Minor: logged-in `/login` does not always bounce to `/canvas` (pre-existing isAuthRoute branch); low priority.
