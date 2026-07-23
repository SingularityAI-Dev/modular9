# Status

> Updated: 2026-07-23

## Where we are

The full Fable audit cycle (2026-07-22/23) is executed and pushed. A six-sweep audit (report local at `M9_FABLE_REPORT.md`, gitignored) fed an approved 9-phase improvement plan; phases 0-7 plus Brief 005 and the security riders are ALL on `origin/main`, sixteen commits from `8cca9d7` through `07ec610`. Suite fully green (471 passed / 2 todo; the 4 formerly stale/flaky test files were fixed, not quarantined), eslint 0 errors, build clean, CI now exists (`.github/workflows/ci.yml`).

Headlines: the WhatsApp session route is auth-gated with path-traversal validation; the FlagsStrip conditional-hooks crash is fixed and `rules-of-hooks` is an error again; Neon/Upstash no longer execute upstream LLM text by default; the dual-executor duplication is GONE (shared `runWorkflowDag` engine in `dag-runner.ts`, worker 1263 to 561 lines, inline 857 to 197); cancellation is correct end to end (reason-threaded aborts, cancel-before-pickup fixed, connector failure halts the run, retry caches ancestors only, the 8h20m claude-code timeout bug fixed); Docker/self-host actually builds (pnpm Dockerfile, BUILD_STANDALONE, pgvector image); the repo face is honest (LICENSE, real landing page, open-beta pricing with no fake tiers, README truths); webhooks have replay protection; every execution-start endpoint is rate-limited; hot-path DB indexes incl. HNSW are migrated; `src/middleware.ts` is now `src/proxy.ts`.

## Recent

- 2026-07-23: Phases 2/3/5/7 + hygiene + Brief 005 + security riders landed. Engine extraction `85b2937`; cancellation/retry correctness `dbd7be9`; streaming hardening `f338501`; deploy repair `6f0157b`; kb-verifier pack + kb-qa-verify template `27ca9ce`; webhook timestamped HMAC `613cc99`; exec rate limiting `07ec610`.
- 2026-07-22: Full audit + plan approval; Phases 0/1/4/6 landed (`8cca9d7`, `785a4fd`, `2e1d164`, `07404e9`, `2e750b5`).

## Next

- **Brief 004 (Smart Skill Router wiring)**: now single-site in `dag-runner.ts`; opt-in per-edge toggle, inject winner into `activeCustomSkills`, canvas UI, LOGIC.md selection contract.
- **OPERATOR, STILL OPEN: rotate the leaked Google credentials** (OAuth client secret + Gmail service-account key), fully recoverable from public git history at `a1226af`. Nothing in-repo can close this.
- Phase 9 remainder: connector-executor split into per-connector modules, dialog splits, white-block consolidation, look-ahead-filter model literal to SSOT, Google JWT base64url, KB-node failure policy (still soft-continues, inconsistent with connectors), lint warning burn-down (135), tsc-in-CI via test tsconfig, TS 7.0 upgrade, dependency majors.
- Legacy webhook body-only signatures: deprecation warning logs today; schedule the enforcement flip.
- Owed UATs carried: grounded-audit line-number re-run; utility-LLM fallback live run.
