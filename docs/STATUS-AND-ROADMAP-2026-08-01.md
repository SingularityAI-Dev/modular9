# Modular9: Status Report and Roadmap

> Date: 2026-08-01. Repo: `SingleSourceStudios/modular9`, branch `main` at `db6c29e`, working tree clean, local and `origin/main` in sync.
> Every number below was re-derived from the tree today with the command shown, not read from prior docs.

---

## 1. Executive snapshot

Modular9 is a visual, node-based AI workflow builder: describe a workflow in plain English, the Composer designs the graph, places specialist nodes, wires the edges, and runs it. It is the production runtime where LOGIC.md contract enforcement was first proven.

The platform is architecturally healthy and, since the July audit cycle, honest about itself. The two things standing between the current state and a defensible product are both outside the code: an overdue credential rotation, and the absence of any billing or metering layer under a live pricing page.

Current shape, measured today:

| Dimension | Value | How to re-derive |
|---|---|---|
| Product source | 52,966 lines TS/TSX (excluding tests) | `find src -name '*.ts' -o -name '*.tsx' \| grep -v __tests__ \| xargs wc -l` |
| Specialist plugins | 165 | `ls src/plugins \| wc -l` |
| Packs | 13 | `grep -n "id: '" src/lib/plugins/packs.ts` |
| Connectors | 46 | `CONNECTOR_PLUGIN_IDS` in `src/lib/execution/connector-executor.ts:37` |
| Templates | 30 | `grep -c "id:" src/lib/templates/index.ts` |
| API routes | 33 | `find src/app/api -name route.ts \| wc -l` |
| Test files / tests | 56 files, 473 tests | `vitest run` |
| DB tables | 12 | `grep -n "pgTable(" src/lib/db/schema.ts` |
| Migrations | 12 (`0000`..`0011`) | `ls drizzle/migrations` |
| Stack | Next.js 16.2.4 (Turbopack), React 19, TS 5.9.3, Drizzle + Postgres/pgvector, BullMQ + Redis, NextAuth (Google, GitHub, credentials) | `package.json` |

---

## 2. Verification gates, run 2026-08-01

| Gate | Command | Result |
|---|---|---|
| Tests | `vitest run` | **PASS**. 470 passed, 1 skipped file, 2 todo, 0 failed (57 files). The skip is `execution.worker.redis-budget.test.ts`, self-gated on Docker availability. |
| Lint (errors) | `eslint src/` | **0 errors**, 135 warnings. |
| Lint (repo gate) | `pnpm lint` = `eslint src/ --max-warnings 0` | **RED** purely on the 135 warnings. Zero errors, so this is a burn-down, not a break. |
| Build | `next build` | **PASS**. Next.js 16.2.4 Turbopack, ~50 routes, proxy compiled, no RSC boundary violations. |
| Live site | `curl -o /dev/null -w '%{http_code}' https://singlesource.co.za/m9/` and `/m9/pricing` | **200** on both. Vercel production is serving the post-audit landing and pricing pages. |

### Host toolchain caveat, important

The first run of the test and build gates on this machine today failed, and the failures were **not** repo regressions:

- `pnpm` is no longer resolvable on this machine at all. `which pnpm` returns nothing; `~/Library/pnpm` holds only a `store` directory; proto has only `bun` and `node` under `~/.proto/tools`. Every documented command in `CLAUDE.md` (`pnpm test`, `pnpm dev`, `pnpm build`) currently fails at the shell with `command not found: pnpm`. Gates above were run through `./node_modules/.bin/*` instead.
- Any child process that spawns `node` (the covenant validate test, and Turbopack's PostCSS worker) died with:
  `proto::commands::run::fallback_loop: Unable to run node, as the global executable found at /opt/homebrew/bin/node is a proto shim, which would trigger a recursive execution loop.`
  With `PATH` reduced to `/opt/homebrew/opt/node/bin:/opt/homebrew/bin:/usr/bin:/bin`, both the covenant test and `next build` pass immediately. Root cause is `~/.proto/shims` sitting ahead of the real node on `PATH` with a store/HOME mismatch, so the shim recurses.

Consequence: the repo is green, the workstation is not. Until proto and pnpm are repaired, local gate runs need a cleaned `PATH`, and any claim of a local failure has to be re-tested that way before being believed.

---

## 3. Architecture state

**Execution.** One engine, two transports, since `85b2937` (2026-07-23). `runWorkflowDag` in `src/lib/execution/dag-runner.ts` (872 lines) owns all execution behavior. `src/workers/execution.worker.ts` (561 lines) is BullMQ/Redis/health/KB-ingest infrastructure only; `inline-executor.ts` (197 lines) is the SSE adapter only. The 76 percent duplication and the parity drift that came with it are gone. Adding execution behavior to either transport re-creates the problem the extraction killed.

**Cancellation and failure semantics.** Correct end to end since `dbd7be9`. Aborts carry a reason through `mergedSignal` (which returns `{ signal, cleanup }`, and every call site must `cleanup()` in `finally`), the normalizer distinguishes cancel from timeout by reason rather than response text, cancel-before-pickup is caught at the unified probe, retry caches completed ancestors only via a cycle-safe `collectAncestors`, and connector failure halts the run with `failedNodeId` attribution.

**Reasoning layer.** LOGIC.md contracts per specialist, quality gates with a fixed client-visible action vocabulary (`pass|retry|escalate|fallback|circuit-open`), look-ahead edge filters, evidence-grounded citation filtering with deterministic line-number recomputation.

**Knowledge base.** pgvector RAG with HNSW indexing (migration `0011`), document ingestion queue, KB Q&A plus a grounded `kb-qa-verify` template and the `kb-verifier` plugin in the data pack (Brief 005, `27ca9ce`).

**Security posture after the audit.** WhatsApp session route auth-gated with per-user ownership and a `sessionId` regex closing a `rmSync` path traversal; Neon and Upstash connectors no longer execute upstream LLM text unless `allow_upstream_command` is set; NotebookLM and Claude Code connectors spawn through argv `execFile` with allow-listed flags and a scrubbed child env; webhooks carry timestamped HMAC with 300s skew; all four execution-start surfaces are rate-limited at 60/hour per user; `assertProductionNodeEnv` guards boot.

**Deploy.** Vercel (web) plus Render (worker) is the proven path and is live. Docker self-host builds from a clean context since `6f0157b` (pnpm Dockerfile, `BUILD_STANDALONE`, pgvector image, init mount), but has never been validated end to end as a running product by a third party.

**Commercial layer.** There is none. `grep -ri stripe src` returns only the Stripe *connector*. The pricing page is honest open-beta copy with no fake tiers precisely because no billing code exists. Metering primitives do exist: `execution_history` persists `tokenCeiling`, `tokenUsed`, and per-node token counts in `nodeLogs`, and `src/lib/execution/limits.ts` enforces a per-run ceiling. Aggregation, plans, and payment are absent.

---

## 4. What landed in the last cycle (2026-07-22/23)

Seventeen commits, `8cca9d7` through `db6c29e`, all pushed. A six-sweep Fable audit (report local at `M9_FABLE_REPORT.md`, gitignored) produced a nine-phase plan; phases 0 through 7 plus Brief 005 and two security riders shipped. Headlines: dual-executor debt eliminated, cancellation correctness, streaming re-render amplification killed, save/dirty correctness cluster, Docker path repaired, LICENSE and CI added, the four rotted test files fixed rather than quarantined, honest pricing and a real landing page, webhook replay protection, execution rate limiting, hot-path and HNSW indexes, `src/middleware.ts` renamed to `src/proxy.ts` for Next 16.

---

## 5. Open risks, ranked

**P0, operator action, still open.** The Google OAuth client secret and the Gmail service-account private key committed at `a1226af` remain recoverable from public git history in every clone and fork. `git show --stat a1226af` still lists `docs/keys/modular9-gmail-connector-json.json`. Untracking did not revoke anything. Rotation in Google Cloud Console is the only fix; history rewrite is optional cleanup afterwards. Nothing in the repo can close this item, and it has now been open across three cycles.

**P1, workstation.** pnpm missing and the proto shim recursion described in section 2. Every documented workflow command is currently broken on this machine. This silently produces false "the repo is broken" signals.

**P2, gate honesty.** `pnpm lint` is red on 135 warnings. Warnings are dominated by `security/detect-object-injection` and fs-filename flags in the WhatsApp session manager. CI runs eslint on errors only, so the zero-warning gate is aspirational rather than enforced. Similarly, `tsc --noEmit` cannot gate CI: roughly 239 errors, all inside `src/__tests__/`, caused by a missing `vitest/globals` type reference and drizzle mock builder types. Product source is type-clean; `next build` is the effective type gate today.

**P3, structural debt.** `connector-executor.ts` is 5,038 lines carrying all 46 connectors and their SSOT id list in one module. KB node failure still soft-continues while connector failure halts, an inconsistency documented but not resolved. Legacy body-only webhook signatures are accepted with a deprecation warning and no scheduled enforcement flip. `look-ahead-filter.ts:370` still holds a model literal outside the `default-model.ts` SSOT. Google connector JWT still uses non-base64url encoding. TypeScript is on 5.9.3 against a stated TS 7.0-on-touch policy. `next-auth` beta and Baileys RC pins remain unreviewed.

**P4, product and go-to-market.** No billing, no usage aggregation, no plan enforcement, so there is no revenue path and no defense against a heavy user on the hosted instance beyond the 60/hour rate limit. Self-host is buildable but unvalidated. The open-core versus full-OSS question raised in the audit is still undecided, and it gates how the next twelve months of feature work should be partitioned.

**P5, documentation drift.** `.planning/ROADMAP.md` still lists v1.5 Knowledge Base as in progress and v1.6 Workflow Summary as planned, though both shipped (KB tables, HNSW, and the `summary`/`summaryGeneratedAt`/`summaryTokens` columns are all live in `schema.ts`). Per the soft-deprecation of GSD in this repo, `.planning/` is a historical archive and `STATUS.md` is canonical, but the stale roadmap file is the first thing a new reader opens.

---

## 6. Roadmap

Sequenced by dependency and risk, not by appetite. Each item names its completion check.

### Now: unblock (days, not weeks)

1. **Rotate the leaked Google credentials.** Operator-only, Google Cloud Console. Done when the old client secret and service-account key are revoked and the connectors still authenticate with new material.
2. **Repair the workstation toolchain.** Reinstall pnpm (`proto install pnpm` or corepack), and fix the proto shim ordering so child `node` spawns resolve. Done when `pnpm test`, `pnpm lint`, and `pnpm build` all run from a fresh shell with no `PATH` surgery.
3. **Burn the 135 lint warnings to zero and put the real gate in CI.** Done when `pnpm lint` exits 0 and `.github/workflows/ci.yml` runs it without an error-only escape hatch.
4. **Test-scoped tsconfig so `tsc --noEmit` can gate.** Add `vitest/globals` types and fix the drizzle mock typings. Done when a `typecheck` script exists, passes, and runs in CI.
5. **Schedule and announce the legacy webhook signature cutoff.** Done when a date is in `SECURITY.md` and the enforcement flip is a queued commit.

### v1.6 Intelligence (the differentiator)

6. **Brief 004: Smart Skill Router wiring.** The selection engine (`selectSkillForContext`, committed 1024-dim index, relevance floor, null-degrade) has shipped and is unused. Wiring is now a single site in `dag-runner.ts`: opt-in per-edge toggle, inject the winner into `activeCustomSkills`, canvas UI affordance, LOGIC.md selection contract. Done when a run with the toggle on demonstrably swaps the skill and the trace shows the winner and candidates.
7. **Unify node failure policy.** Make KB node failure halt-or-continue an explicit per-node policy rather than an accident of which branch it lives in. Done when connector and KB nodes share one documented policy path with tests for both.
8. **Owed UATs.** Grounded-audit line-number re-run and the utility-LLM fallback live run, both carried since June. Done when both are executed against a deployed URL with commands and status codes recorded.

### v1.7 Structure (make the next year cheap)

9. **Split `connector-executor.ts` into per-connector modules** behind a registry, keeping `CONNECTOR_PLUGIN_IDS` as SSOT. Done when no single connector module exceeds a few hundred lines and the executor test suite still passes unchanged.
10. **Dialog splits and the white-block consolidation** in the canvas UI, the last two named frontend debts.
11. **TypeScript 7.0 upgrade** per the standing on-touch policy, then the dependency major sweep (`next-auth` beta, Baileys RC) with pins reviewed deliberately.
12. **Observability.** Structured run telemetry beyond `nodeLogs`: per-run cost, per-provider latency, failure taxonomy. This is the prerequisite for both metering and support.

### v1.8 Commercial (the revenue path)

13. **Usage aggregation.** Roll `tokenUsed` and per-node token counts into a per-user, per-period ledger. The columns already exist; the aggregation does not.
14. **Plans and enforcement.** Free/paid tiers expressed as token ceilings and concurrency limits enforced in `limits.ts` and the rate limiter, not in copy.
15. **Billing integration** once 13 and 14 are real, and only then does the pricing page change from open-beta copy to actual tiers. The order matters: the current honesty is an asset, and shipping tiers before enforcement re-creates the facade the audit called out.

### v1.9 Team and enterprise

16. Workspaces and RBAC over the existing per-user scoping, audit logging on credential and workflow mutations, SSO. Gated on 13 through 15 proving there is demand worth building for.

### Continuous

17. **Self-host validation.** A published image plus a CI smoke test that boots the compose stack, runs a migration, and executes one workflow. Until that exists, self-host stays labelled community-supported.
18. **Docs and demo surface.** A docs site over `docs/`, a template gallery, and one recorded end-to-end demo. Cheapest credibility per hour available to this project.
19. **Roadmap hygiene.** Retire or clearly mark `.planning/ROADMAP.md` as archive so `STATUS.md` is unambiguously the canonical state.

---

## 7. Decisions needed from Rainier

1. **Open core versus full OSS.** Undecided since the July audit. It determines whether v1.8 commercial work lands in this repo or in a private overlay, and it should be settled before item 13 starts.
2. **Billing timing.** Build metering now (items 13 to 15 in sequence) or defer until there is usage worth metering, and accept the hosted instance running uncapped beyond rate limits in the meantime.
3. **Self-host support level.** Supported product, or community-supported artifact. This changes how much of item 17 is mandatory.
4. **Priority between v1.6 Intelligence and v1.8 Commercial.** They are independent. Brief 004 makes the product smarter; metering makes it sellable. Doing both at once halves the pace of each.
