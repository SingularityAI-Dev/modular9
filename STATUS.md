# Status

> Updated: 2026-08-25

## Where we are

Postgres Row-Level Security is shipped end to end (`f6de580`), a real database-level backstop where before there was only application-level `WHERE userId = ...` discipline. Every direct-DB call site in the app, actions, all 21 API routes, 7 knowledge-base/billing/queue helpers, and the full worker execution chain, now runs through a `withUserScope` session-scoped transaction; the two operations that legitimately can't (API-key/webhook identity resolution, the cross-tenant stale-run reaper) route through three narrow `SECURITY DEFINER` Postgres functions instead of a bypass role. Verified against a live docker-compose stack, not just unit tests: real API-key auth, KB ingest, a full workflow execution with real NVIDIA LLM calls through summary generation, an HMAC-signed webhook trigger, and the reaper cron endpoint all confirmed working. Two real bugs found and fixed along the way (`src/actions/triggers.ts` was never actually wrapped; the standalone worker process has apparently never been runnable outside Next's own bundler due to a `server-only` package quirk, now fixed with `--conditions=react-server`).

**Production is not yet on the new role.** Migration `0013` (RLS policies) is live on Neon and confirmed inert; migration `0014` (the `SECURITY DEFINER` functions), the `modular9_app` low-privilege role, and the Vercel `DATABASE_URL` rotation are staged locally and deliberately paused pending explicit go-ahead, same credential/production-change gate as everything else in this repo.

Production sign-in was fully restored 2026-08-24 (`e8fde5c`) after two stacked bugs (`AUTH_URL` corruption + an unjournaled migration). The 2026-08-20 code-health remediation cycle (19 commits, audit score 82 to 93) is executed and pushed, GitHub Actions is disabled account-wide by operator decision (CI gates local-only), and local dev is healthy after the 2026-08-23 Turbopack workspace-root fix.

## Recent

- 2026-08-25: RLS shipped end to end (Phase 1-3), verified live via docker-compose; production rollout staged and paused.
- 2026-08-24: Production sign-in outage fixed (`e8fde5c`): corrupted `AUTH_URL` env var + unjournaled migration 0012; verified via live browser login.
- 2026-08-23: Dev-server freeze root-caused and fixed; `turbopack.root` pinned.
- 2026-08-22: GitHub Actions disabled on all 8 owned repos (billing moot); production URL is `modular9.vercel.app`.
- 2026-08-20: Remediation phases 0-9 (see CHANGELOG): hotspot decompositions, ratchets, coverage, perf pass, evidence report re-scored 93.

## Next

- **Production RLS rollout (paused, waiting on explicit go-ahead)**: apply migration `0014` to Neon, create `modular9_app` there, rotate Vercel's `DATABASE_URL` to it, redeploy, smoke-check. Exact commands already worked out; nothing touches production without a separate confirm.
- **R4/R5 browser profiling session (still queued behind the above)**: React Profiler on `/canvas/stress-test` during a streamed run + network first-load reading. Dev server works; deployed `modular9.vercel.app` is the zero-machine-load alternative.
- **OPERATOR, OPEN: rotate the leaked Google credentials.** Confirmed still live 2026-08-01. Nothing in-repo can close it.
- Brief 004 (Smart Skill Router wiring): engine shipped, still unused; single wiring site in `dag-runner.ts`.
- TypeScript 7 still blocked upstream (`typescript-eslint` peer range + Next TS integration).
- Owed UATs carried: grounded-audit line-number re-run; utility-LLM fallback live run.
- Long tail: white-block consolidation, look-ahead-filter model literal to SSOT, dependency majors (`next-auth` beta, Baileys RC), self-host smoke CI, docs site.
