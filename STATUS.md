# Status

> Updated: 2026-05-31

## Where we are

Modular9 is a Next.js 15 visual workflow orchestrator (canvas + plugins + execution engine). The Composer (AI workflow builder) perf saga is resolved: both root causes of the 2-3 min / OOM generations are fixed. The full 162-plugin/90-skill catalog is no longer serialized into every system prompt, and the plugin registry is now memoized instead of re-read on every call. Auth is now actually enforced on platform routes. Local dev runs against dockerized Postgres+Redis on port 3001; cloud untouched.

## Recent

- 2026-05-31: Registry memoized (module-level singleton, dev mtime-bust + resetPluginCache); warm plugin-load ~70s to ~0.
- 2026-05-31: Composer pre-filters + slims catalog per request; system prompt ~72KB to ~85% smaller (avg).
- 2026-05-31: Auth guard re-enabled on /canvas + /settings; middleware relocated to src/middleware.ts (root copy was ignored by Next 16).
- 2026-05-31: /security DPA + SOC 2 copy reconciled to roadmap language (no held-cert claims).
- 2026-05-29: Local-infra cutover (.env.local local services, FORCE_INLINE_EXECUTION=true).

## Next

- Composer live-generation UAT (trigger/fan-out/destination/JSON across all 7 example cards) still needs the local stack up + a guest NIM key; blocked on that, not code.
- Follow-up: rename src/middleware.ts to src/proxy.ts (Next 16 deprecates the "middleware" convention; works with a warning today).
- Minor: logged-in /login does not always bounce to /canvas (pre-existing isAuthRoute branch); low priority.
