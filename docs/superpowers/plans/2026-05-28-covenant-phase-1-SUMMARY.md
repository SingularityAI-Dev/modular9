# Covenant Phase 1 — Federation Foundation: SUMMARY

**Date:** 2026-05-28 → 2026-05-29
**Plan:** `docs/superpowers/plans/2026-05-28-covenant-phase-1-federation-foundation.md`
**Spec:** `docs/superpowers/specs/2026-05-28-covenant-logic-stack-design.md`
**Status:** **Phase 1 CLOSED on local-gates basis (2026-05-29).** Tasks 1–12 complete and locally verified. Task 13 (CI proof + demo PRs) deferred — see "Task 13 deferred" below.

## Task 13 deferred

Task 13 deferred. CI verification gated on GitHub Actions billing on this private repo. Local gates are authoritative: `pnpm covenant:validate` ✓162 plugins, `pnpm covenant:test` ✓ fixtures, pre-commit hook blocks bad covenants, lint clean, build green. The `workflow_dispatch:` trigger and full CI workflow remain in `.github/workflows/covenant.yml` and will activate automatically when (a) a contributor is onboarded, (b) covenant-md is published as a public package, or (c) the GitHub Actions billing window changes. No code change required to enable.

## What shipped (commits on `main`)

| Task | Commit(s) | Deliverable |
|---|---|---|
| 1 | `c06dcc8` | Pin `@covenant-md/core` + `@covenant-md/cli` `^1.0.0` (devDeps) |
| 2 | `1799c61` | Optional `covenant` field on `PluginManifestSchema` + test |
| 3 | `5454c9e`, `1f2231a` | `scripts/covenant-validate.ts` gating validator (imports core; CLI `validate` is a no-op) + test |
| 4 | `434399f`, `e8ab9ff` | `scripts/covenant-scaffold.ts` (plugin.json → minimal covenant) |
| 5 | `1049e7a` | 162 generated `COVENANT.md` (one per plugin) |
| 6 | `865e872` | `data-analyst` fixture exemplar |
| 7 | `d6de1d2` | `scripts/covenant-test.ts` fixture-aggregating gate |
| 8 | `44b8045` | `.github/workflows/covenant.yml` (validate gate + lint advisory + test gate) |
| 9 | `b1c2a1c` | Husky pre-commit validates staged covenants |
| 10 | `86f1924` | `docs/covenant.md` author guide + `covenant:generate`/`covenant:lint` scripts |
| 11 | `dc346d5` | `docs/adr/0001-covenant-md-adoption.md` |
| 12 | `e4d50be` | README "Plugin contracts" section + CHANGELOG entry |
| — | `072d01b`, `6cf9c44` | Corrections: expect_failure lever, lint polish |

## Deviations from the spec (evidence-backed, decided during execution)

1. **`covenant validate` CLI never gates.** `@covenant-md/cli@1.0.0` `cli.js:25-27` ignores `validateCovenant`'s result; core `validator.js` returns `{valid,errors}` and never exits. → We gate via `scripts/covenant-validate.ts` importing core directly.
2. **Fixture `expect` output is never compared.** `@covenant-md/core` `test.js:377` gates output validation on an unset instance property; `executeFixture` never destructures `expect`. `covenant test` checks only `success === expectedPass`. → The reliable failure lever is `expect_failure: true` (simulator always returns `success:true`). Plan Tasks 7/13 and docs corrected; both bugs recorded in ADR 0001 (file upstream).
3. **No pre-existing Husky / `.github/workflows`.** Both created from scratch.
4. **`covenant generate` is interactive.** Bulk authoring done by `covenant-scaffold.ts`.
5. **core ships no TypeScript types.** Phase 2 concern (registry imports core into `src/**`); not needed in Phase 1 (scripts excluded from tsconfig).

## Verification — LOCAL (all green)

| Command | Result |
|---|---|
| `pnpm covenant:validate` | `✓ 162 COVENANT.md file(s) valid` (exit 0) |
| `pnpm covenant:test` | `✓ 1 plugin(s) passed fixtures` (exit 0) |
| `pnpm vitest run src/__tests__/covenant/` | 5/5 pass (2 files) |
| `pnpm lint` | **0 new errors, 0 new warnings** from Phase 1. Baseline pre-Phase-1 (`e5c67fc`) already had 5 errors + 122 warnings, all in files Phase 1 never touched (`agent.ts`, `advanced-settings-dialog.tsx`, `execution.worker.redis-budget.test.ts`). |
| `pnpm build` | exit 0 (full route manifest produced) |
| Pre-commit hook | Blocks a malformed staged covenant (verified: commit-exit=1, "Missing required field: covenant_version") |
| Forced-failure fixture | `covenant:test` exits 1 with `Execution failed: success=true` (verified, then restored) |

Acceptance criteria A1, A4, A5, A8 fully verified locally. A3 (failing-fixture gate) verified locally via the `expect_failure` lever.

## Verification — CI (BLOCKED, environmental)

- `.github/workflows/covenant.yml` is registered and `active`; GitHub accepts it as valid.
- **Every run is an instant 0s `startup_failure` with no log** (run IDs incl. `26620467700`).
- Repo Actions: `enabled`, `allowed_actions: all`. Workflow YAML validated (parses to `{name, on:{pull_request, push.branches:[main]}, jobs.covenant{runs-on: ubuntu-latest, 7 well-formed steps}}`).
- Diagnosis **confirmed environmental** (2026-05-29): a minimal probe workflow (`_diag.yml`: `runs-on: ubuntu-latest` + a single `run: echo` step, zero external actions) ALSO startup_failed (run `26624391633`, 2s). Since even a no-action echo job cannot start, the block is account-level GitHub Actions **billing/quota** (private-repo free minutes exhausted with no spending limit / payment method), not `covenant.yml` or any action. `covenant.yml` is valid as-is. Probe workflow removed after the test (`ea71d28`).
- **Consequence:** A2 (PR fails on invalid covenant) and the CI side of A3 cannot be demonstrated until Actions can execute. Demo PRs (plan Task 13 Steps 3–4) were intentionally NOT pushed — they would reproduce the same startup_failure and demonstrate nothing.

## To unblock CI (owner action required)

1. GitHub → `SingleSourceStudios` org → Settings → Billing → check Actions spending limit / payment method.
2. Settings → Actions → General → ensure GitHub-hosted runners are permitted.
3. Re-run: `gh workflow run covenant.yml` (or push any commit) and confirm the job reaches the steps.
4. Then run plan Task 13 Steps 3–4 (demo PRs) to evidence A2 and A3 via CI.

## Outstanding (deferred, no code change required)

- CI green (A2, CI-side A3) + demo-PR evidence — deferred per "Task 13 deferred" above; activates automatically once Actions can run.
- Upstream bug reports to `SingularityAI-Dev/covenant-md`: (1) `validate` CLI exit code, (2) fixture `expect` not compared.
