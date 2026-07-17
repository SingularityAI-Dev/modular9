# Status

> Updated: 2026-07-18

## Where we are

Modular9 runs under a two-Claude architect/executor loop (Fable5 plans in Claude Code, Opus 4.8 executes; artifacts in gitignored `loop/`). Brief 002 (Smart Skill Router selection engine) is DONE and accepted: after one legitimate bounce on the missing `NVIDIA_API_KEY`, the resume run shipped the offline index build, the pure selection engine, and 19 green tests at `8cbd852`. The Architect verified every Phase 2b acceptance item against the repo (build clean, no new test failures, diff scoped to 5 files, isolation grep clean, index 91 ids = CUSTOM_SKILLS dim 1024 no zero vectors, design-md proof 20202 chars, no key material anywhere). Three commits are held local awaiting operator push. Next unit is Brief 003, connector shell-out security, which outranks router wiring because the repo is public and deployed.

## Recent

- 2026-07-18: Brief 002 accepted. `8cbd852` adds `scripts/build-skill-router-index.ts`, `src/lib/execution/skill-router.ts` (`selectSkillForContext`: gate via `getSkillsForPlugin`, cosine top-K, relevance floor, one `resolveFilterModel` call, null-degrade on any failure), committed 91-vector index, 2 test files. Executor self-corrected one wrong test premise (wildcard `pluginIds: ['*']` matches any plugin id; only a null plugin id yields an empty gated set). Note: corpus is 91 skills, not the ~60 earlier estimated.
- 2026-07-17: Matt Pocock agent-skills config scaffolded at `8cec5ff` (CLAUDE.md `## Agent skills` section + `docs/agents/{issue-tracker,triage-labels,domain}.md`; GitHub Issues + gh, five canonical triage labels, single-context domain docs). Grounding checklist upgraded: assert env/credential presence by name during planning (lesson from the 002 bounce).
- 2026-07-16: Deep audit landed in `.planning/current-plan.md`: NotebookLM command injection live (`connector-executor.ts:3946-4028`); `LICENSE` missing despite MIT badges; pricing/quotas a UI facade; dual-executor DAG duplication top structural debt; open-core strategy recommended, decision deferred until after the credibility pass.

## Next

- Operator: review + push the held-local commits `204fdf1` (sync docs), `8cec5ff` (agent-skills scaffold), `8cbd852` (Brief 002). Push together or separately.
- Architect: draft Brief 003, NotebookLM `runCli` conversion to argv `execFile` with validated params; strip `{...process.env}` and user-controlled `permission_mode`/`add_dir` from the Claude Code executor; first `connector-executor.ts` tests.
- Brief 004: router wiring (opt-in per-edge Smart Skill Routing toggle, inject winner into `activeCustomSkills`, both executors + canvas UI, LOGIC.md selection contract).
- Brief 005: kb-verifier pack membership in `packs.ts` + "KB Q&A + Verify" template.
- Credibility pass (open-core path): `LICENSE` (MIT), CI running vitest + tsc + lint + build, root landing page (currently `redirect("/login")`), honest pricing copy.
- Operator security action, still open: rotate the leaked Google credentials (OAuth client secret + Gmail service-account key by `private_key_id`).
- Carried: refinement patch-protocol; 3 MEDIUM worker/inline parity gaps; `src/middleware.ts` to `src/proxy.ts` rename; grounded-audit line-number UAT re-run.
- Awaiting Rainier: sidebar trigger rows, keep state-color dot or brand-only?
