# Status

> Updated: 2026-08-24

## Where we are

Production sign-in is fully restored as of today (`e8fde5c`), after two stacked bugs had it completely broken (GitHub, Google, and credentials login, not just GitHub): a corrupted `AUTH_URL` Vercel env var, and migration `0012_usage_metering` never applied because it was never registered in the drizzle migration journal, leaving prod's `users` table without the `plan` column every auth query needs. Both fixed, migration applied to production, verified via a real end-to-end browser login. Anyone hitting sign-in errors before today, this is why.

The 2026-08-20 code-health remediation cycle is executed and pushed: 19 commits, `0f46768`..`f4d461d`, audit score 82 to 93 (evidence with per-row verification commands in `docs/audits/2026-08-refactor-evidence.md`). Every god-file and god-function from the audit is decomposed under an enforced eslint complexity/max-lines ratchet; real line coverage is wired and threshold-enforced; the per-token canvas re-render is fixed by SSE chunk coalescing; the canvas bundle dropped 17%. All four gates plus coverage are green locally with verified exit codes: `pnpm lint`, `pnpm typecheck`, `pnpm test:coverage` (577 passed / 2 todo, 66/66 files), `pnpm build`.

GitHub Actions is now DISABLED account-wide by operator decision (2026-08-22): the 2026-07-23 billing failure hit every private repo on the shared minutes pool, and rather than raise the $0 spending limit, Actions was switched off via API on all 8 owned repos (verified `enabled=false`). CI gates are local-only for now; `ci.yml` stays committed and runs unchanged if Actions is ever re-enabled.

Local dev is healthy again (2026-08-23): a stray `~/package-lock.json` had been making Turbopack treat the whole home directory as workspace root (machine freeze + broken resolution). Fixed by pinning `turbopack.root` in `next.config.ts` (`d910286`) and quarantining the home-dir strays to `.stray-20260823`.

## Recent

- 2026-08-24: Production sign-in outage fixed (`e8fde5c`): corrupted `AUTH_URL` env var + unjournaled migration 0012 (missing `users.plan`); verified via live browser login.
- 2026-08-23: Dev-server freeze root-caused and fixed; `turbopack.root` pinned; verified Ready 484ms / `GET / 200` / 0 resolve errors.
- 2026-08-22: GitHub Actions disabled on all 8 owned repos (billing moot); production URL is `modular9.vercel.app`, deployment protection preview-only.
- 2026-08-20: Remediation phases 0-9 (see CHANGELOG): hotspot decompositions, ratchets, coverage, perf pass, evidence report re-scored 93.

## Next

- **R4/R5 browser profiling session (unblocked, next up)**: one authenticated session, React Profiler on `/canvas/stress-test` during a streamed run + network first-load reading. Dev server now works; deployed `modular9.vercel.app` is the zero-machine-load alternative.
- **OPERATOR, OPEN: rotate the leaked Google credentials.** Confirmed still live 2026-08-01: service-account key `45386b24…` minted a real token; OAuth client secret still accepted. Recoverable from public history at `a1226af`. Nothing in-repo can close it.
- R3 coverage lift across ~20 canvas components + route tests (multi-day, separate effort; agreed 2026-08-23 to skip unless a concrete need arises, 93 with enforced gates is the accepted resting point).
- Brief 004 (Smart Skill Router wiring): engine shipped, still unused; single wiring site in `dag-runner.ts`.
- TypeScript 7 still blocked upstream (`typescript-eslint` peer range + Next TS integration); re-check `npm view typescript-eslint@latest peerDependencies --json`.
- Owed UATs carried: grounded-audit line-number re-run; utility-LLM fallback live run.
- Long tail: white-block consolidation, look-ahead-filter model literal to SSOT, dependency majors (`next-auth` beta, Baileys RC), self-host smoke CI, docs site.
