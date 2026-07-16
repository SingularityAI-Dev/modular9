# Status

> Updated: 2026-07-16

## Where we are

Modular9 now runs under a two-Claude architect/executor loop (Fable5 plans in Claude Code, Opus 4.8 executes; artifacts in gitignored `loop/`). Brief 001 (skill patterns: self-critique modifier, kb-verifier plugin, debugger 4-phase upgrade) shipped at `bd23cbb`. Brief 002 (Smart Skill Router selection engine) is finalized after a grounding repair and operator fork decisions, and bounced once on a legitimate blocker: no plaintext `NVIDIA_API_KEY` exists anywhere on disk (keys live only as encrypted BYOK rows). Awaiting the operator to add the key to `.env.local`, then the resume prompt re-runs to green. A three-track deep audit (architecture, security, product) landed in `.planning/current-plan.md` with a ranked improvement backlog and an open-core strategy recommendation: open-source the engine now, keep hosted SaaS as a later layer; decision deferred until after the credibility pass.

## Recent

- 2026-07-16: Brief 002 revised by the Architect: three grounding defects fixed (embedding corpus must use `getModifierPrompt`, 32 of ~60 skills have no inline `modifierPrompt`; candidate gating must go through `getSkillsForPlugin`; worker path corrected to `src/workers/`). Forks settled by operator: CUSTOM_SKILLS-only corpus, exactly-one-or-none selection, committed JSON in-memory index. Executor (Opus 4.8) verified all five cited signatures then bounced correctly at the missing-key STOP condition; resume prompt ready in `loop/prompts/002-executor.md`.
- 2026-07-16: Deep audit findings: NotebookLM connector command injection is live (`connector-executor.ts:3946-4028`, unquoted param interpolation into `exec()`; queued as Brief 003, outranks router wiring); `LICENSE` file missing despite MIT badges (blocking any OSS release); pricing/quotas are a UI facade (no Stripe, no enforcement, no org tables); dual-executor ~500-line DAG duplication is the top structural debt; IDOR posture consistently good and BYOK crypto sound.
- 2026-06-17: Repo public-facing pass + deploy sync (README rewrite, ARCHITECTURE/CONTRIBUTING/SECURITY, asset hygiene); local == origin == Vercel prod confirmed in sync.

## Next

- Operator: append `NVIDIA_API_KEY` to `.env.local`, paste the Brief 002 resume block into Opus 4.8; Architect verifies the report against the repo on return (gates, diff scope, isolation grep, drift test, design-md embedding proof).
- Brief 003: NotebookLM `runCli` conversion to argv `execFile` with validated params; strip `{...process.env}` and user-controlled `permission_mode`/`add_dir` from the Claude Code executor; first `connector-executor.ts` tests.
- Brief 004: router wiring (opt-in per-edge Smart Skill Routing toggle, inject winner into `activeCustomSkills`, both executors + canvas UI, LOGIC.md selection contract).
- Brief 005: kb-verifier pack membership in `packs.ts` + "KB Q&A + Verify" template.
- Credibility pass (open-core path): `LICENSE` (MIT), CI running vitest + tsc + lint + build, root landing page (currently `redirect("/login")`), honest pricing copy.
- Operator security action, still open: rotate the leaked Google credentials (OAuth client secret + Gmail service-account key by `private_key_id`).
- Carried: refinement patch-protocol; 3 MEDIUM worker/inline parity gaps; `src/middleware.ts` to `src/proxy.ts` rename; grounded-audit line-number UAT re-run.
- Awaiting Rainier: sidebar trigger rows, keep state-color dot or brand-only?
