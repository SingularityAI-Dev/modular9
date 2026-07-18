# Status

> Updated: 2026-07-18

## Where we are

Modular9 runs under a two-Claude architect/executor loop (Fable5 plans, Opus 4.8 builds; artifacts in gitignored `loop/`). Brief 003 (connector shell-out security hardening) is ACCEPTED: the Architect re-ran every Phase 3b item against the repo (build clean; full suite 436 passed, only the 6 known stale/flaky failures, zero new; diff exactly the 2 files; NotebookLM argv-only; `buildClaudeEnv()` at both Claude sites; 14 tests exercising real injection/env cases; no em-dash or model strings in added lines). NotebookLM went from shell `exec` to argv `execFile` with `notebook_id`/`style`/`difficulty` validation; the Claude child env is scoped to an allow-list (server secrets + `NODE_OPTIONS` withheld); `--permission-mode` allow-listed (`bypassPermissions` rejected); `--add-dir` constrained to `CLAUDE_CODE_WORKSPACE_ROOT`. Held local now: `e7e797a` (the fix) plus a docs commit (this STATUS accept + the now-corrected CLAUDE.md security gotcha). `origin/main` is at `1023f14`; both are push-ready.

## Recent

- 2026-07-18: Brief 003 accepted by the Architect after full repo verification; NotebookLM injection closed, Claude env scoped. Executor's build gate caught a real `ProcessEnv`/`NODE_ENV` type error tsc/vitest miss; fixed. Test-path note: the pasted `/goal` prompt's `src/__tests__/` rendered as bold in chat and reached the Executor as `src/tests/`; the Executor correctly used the brief's path (vitest only collects `src/__tests__/**`). Report `loop/reports/003-connector-shell-hardening.md`.
- 2026-07-17: Brief 002 Smart Skill Router selection engine delivered green (`8cbd852`), now pushed. Offline 91-vector 1024-dim index + `selectSkillForContext` (gating, floor, filter-model selection, null-degrade), 19 tests, isolated from the execution path (wiring is Brief 004). Matt Pocock skills per-repo config scaffolded (`8cec5ff`), also pushed.
- 2026-07-16: Three-track deep audit in `.planning/current-plan.md` (ranked backlog + open-core recommendation, undecided): NotebookLM injection (now fixed), `LICENSE` missing, billing a UI facade, dual-executor duplication the top structural debt.

## Next

- Operator: review + `git push` the two held-local commits (`e7e797a` Brief 003 fix, plus the docs accept commit); held by loop convention.
- Brief 004 (next Architect unit): router wiring (opt-in per-edge Smart Skill Routing toggle, inject winner into `activeCustomSkills`, both executors + canvas UI, LOGIC.md selection contract) built on `selectSkillForContext`.
- Brief 005: kb-verifier pack membership in `packs.ts` + "KB Q&A + Verify" template.
- Credibility pass (open-core path): `LICENSE` (MIT), CI running vitest + tsc + lint + build, root landing page, honest pricing copy.
- Operator security action, still open: rotate the leaked Google credentials (OAuth client secret + Gmail service-account key by `private_key_id`).
- Carried: 3 MEDIUM worker/inline parity gaps; `src/middleware.ts` to `src/proxy.ts` rename; grounded-audit line-number UAT re-run.
- Awaiting Rainier: sidebar trigger rows, keep state-color dot or brand-only?
