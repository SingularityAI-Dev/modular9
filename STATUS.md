# Status

> Updated: 2026-08-22

## Where we are

The 2026-08-20 code-health remediation cycle is executed and pushed: 19 commits, `0f46768`..`f4d461d`, audit score 82 to 93 (evidence with per-row verification commands in `docs/audits/2026-08-refactor-evidence.md`). Every god-file and god-function from the audit is decomposed under an enforced eslint complexity/max-lines ratchet; real line coverage is wired and threshold-enforced; the per-token canvas re-render is fixed by SSE chunk coalescing; the canvas bundle dropped 17%. All four gates plus coverage are green locally with verified exit codes: `pnpm lint`, `pnpm typecheck`, `pnpm test:coverage` (577 passed / 2 todo, 66/66 files), `pnpm build`.

GitHub Actions has been dead org-wide since 2026-07-23 (every run `startup_failure` before job creation; Actions billing/spending limit on the private repo). Geez is fixing billing now; the pipeline including the coverage step is already committed and will run unchanged once restored.

## Recent

- 2026-08-22: Production URL is now `modular9.vercel.app` (`m9.vercel.app` unavailable, claimed elsewhere); deployment protection narrowed to preview-only so production is public without the Vercel SSO wall.
- 2026-08-20: Remediation phases 0-9 (see CHANGELOG entry): hotspot decompositions, auth-test registry, composer pure modules, canvas hooks, engine handler split with golden traces, perf pass, canonical helpers, coverage + complexity ratchets, evidence report re-scored 93.
- 2026-08-20: Health audit written and committed (82/100, `docs/audits/code-health-2026-08-20.md`), which produced the remediation plan.

## Next

- **OPERATOR, IN PROGRESS: GitHub Actions billing** (startup_failure since 2026-07-23). Once restored, confirm one green run of ci.yml incl. the new coverage step.
- **OPERATOR, OPEN: rotate the leaked Google credentials.** Confirmed still live 2026-08-01: service-account key `45386b24…` minted a real token; OAuth client secret still accepted. Recoverable from public history at `a1226af`. Nothing in-repo can close it.
- **OPERATOR, OPEN: apply migration `0012_usage_metering.sql`** (idempotent; blocked before by full Docker disk).
- 93 to 99 gap, remaining two items: one authenticated browser session (React Profiler on `/canvas/stress-test` during a streamed run + network first-load reading, closes R4/R5), then the RTL coverage lift across ~20 canvas components + route tests (closes R3; multi-day, separate effort).
- Brief 004 (Smart Skill Router wiring): engine shipped, still unused; single wiring site in `dag-runner.ts`.
- TypeScript 7 still blocked upstream (`typescript-eslint` peer range + Next TS integration); re-check `npm view typescript-eslint@latest peerDependencies --json`.
- Owed UATs carried: grounded-audit line-number re-run; utility-LLM fallback live run.
- Long tail: white-block consolidation, look-ahead-filter model literal to SSOT, dependency majors (`next-auth` beta, Baileys RC), self-host smoke CI, docs site. (Dialog splits: done 2026-08-20.)
