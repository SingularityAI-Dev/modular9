# Status

> Updated: 2026-06-04

## Where we are

Modular9 is a Next.js 15 visual workflow orchestrator (canvas + plugins + execution engine). Composer correctness pass is stable (trigger invariant, overwrite data-loss, truncation all fixed). Latest session hardened the NVIDIA path: llm-gateway now retries transient 429/5xx with backoff and caps in-flight NVIDIA calls at 2 per process, and Composer error cards classify by HTTP status so 503s no longer blame the API key. Current user focus is localhost (:3001) working end-to-end; cloud deploy is secondary for now.

## Recent

- 2026-06-04: NVIDIA resilience (`cc02547`): gateway retry (429/502/503/504, 3 attempts, 2s/4s) + per-process concurrency cap of 2; status-aware agent error cards (429/5xx = "key is fine, retry", only 401/403 point at Settings). Root cause of the parallel security-sweep 503 while the Settings key test passed.
- 2026-06-03: Brand refresh: new m9 grid-mark logo live as favicon + sidebar brand; asset renamed to `m9-logo.png` to bust Vercel's cross-deploy image-optimizer cache. User confirmed live.
- 2026-06-01: `repairTriggerInvariant` post-parse repair; new-workflow overwrite data-loss fixed; Composer output slimmed + `maxOutputTokens:8192`.
- 2026-05-31: Plugin registry memoized; Composer catalog pre-filtered/slimmed per request; auth enforced on /canvas + /settings.

## Next

- User re-runs the parallel security-sweep prompt on localhost :3001 to confirm 503s self-heal under the retry + concurrency cap. If the new "NIM Unavailable" card still appears, the endpoint is saturated: wait or switch model, not a key problem.
- In-browser 7-card Composer UAT for the truncation fix (`413e179`): confirm first-attempt JSON parse per card and correct node colors. Regression target: 4-email nurture. User runs this.
- Follow-up: rename `src/middleware.ts` to `src/proxy.ts` (Next 16 deprecates the "middleware" convention; works with a warning today).
- Minor: logged-in `/login` does not always bounce to `/canvas` (pre-existing isAuthRoute branch); low priority.
