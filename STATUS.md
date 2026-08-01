# Status

> Updated: 2026-08-01

## Where we are

The ranked-risk cycle (P0 through P5, from `docs/STATUS-AND-ROADMAP-2026-08-01.md`) is executed and pushed: eight commits, `350dd57` through `7fc9d17`. All four gates are green and all four now run in CI: `pnpm lint` (zero-warning, previously decorative at 135 warnings), `pnpm typecheck` (`tsc --noEmit`, previously 246 errors and ungateable), `pnpm test` (492 passed / 2 todo), `pnpm build`.

Headlines: the workstation toolchain is pinned and reproducible (`.prototools`, node 22.23.2 + pnpm 10.33.0, matching CI and the Docker image) after proto shim recursion was manufacturing phantom test and build failures; lint triage found and closed a real path traversal in `getDocBySlug` (URL segments joined into a filesystem path unvalidated); every `catch (e: any)` is narrowed through `src/lib/error-message.ts`, which immediately exposed a latent bug where `agent.ts` read only `err.status` and missed the AI SDK's `statusCode`; connector and knowledge-base failures now share one policy path (`recordNodeFailure`, halt by default, KB can opt into `continue`); legacy body-only webhook signatures have a real cutoff date (2026-11-01) instead of an open-ended deprecation; `connector-executor.ts` went from 5,038 lines to 56 with the bodies split across 16 domain modules and a type-checked registry replacing the 100-line switch, verified as a pure move (65 of 69 declarations byte-identical, the 4 differences all intended); usage metering exists end to end (plan SSOT, period aggregation, quota gate on all four execution-start surfaces, `/api/usage`, settings card).

## Recent

- 2026-08-01: P1 toolchain pins (`f37a99f`); P2 lint gate green + docs traversal fix (`fbbea13`) and typecheck gate in CI (`e724cec`); P3 node failure policy + webhook cutoff (`e6a2a68`), gotchas (`5ebbbb1`), connector split (`9842ead`); P4 metering (`7fc9d17`).
- 2026-07-23: Fable audit cycle phases 0-7 + Brief 005 + security riders, seventeen commits `8cca9d7`..`db6c29e`.

## Next

- **OPERATOR, OPEN: rotate the leaked Google credentials.** Confirmed still live on 2026-08-01: the service-account key `45386b24…` (never expires) minted a real access token, and the OAuth client secret is still accepted by Google's token endpoint. Both remain recoverable from public history at `a1226af`. The user is handling this directly; nothing in-repo can close it.
- **OPERATOR, OPEN: apply migration `0012_usage_metering.sql`.** Not applied to any database. It could not be applied locally because Docker's disk is full (host at 99%, ~34GB reclaimable via `docker system prune -a --volumes`, destructive, operator's call). SQL is idempotent.
- **TypeScript 7 is blocked upstream, not by this codebase.** `tsc` 7.0.2 typechecks the repo with 0 errors in ~0.6s, but `typescript-eslint@8.65` pins peer `typescript >=4.8.4 <6.1.0` and `next build` 16.2.4 rejects the TS7 package shape. Re-check with `npm view typescript-eslint@latest peerDependencies --json`.
- **Brief 004 (Smart Skill Router wiring)**: the selection engine has shipped and is still unused; wiring is now a single site in `dag-runner.ts`.
- Owed UATs carried: grounded-audit line-number re-run; utility-LLM fallback live run.
- Remaining long tail: dialog splits, white-block consolidation, look-ahead-filter model literal to SSOT, Google JWT base64url, dependency majors (`next-auth` beta, Baileys RC), self-host smoke CI, docs site.
