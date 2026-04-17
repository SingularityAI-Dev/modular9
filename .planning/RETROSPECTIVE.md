# Modular9 Retrospective

Living record of what worked, what didn't, and lessons learned across milestones. Append new entries at the bottom; update cross-milestone trends on ship.

---

## Milestone: v1.3 — MCP Server

**Shipped:** 2026-04-14
**Phases:** 4 (17, 18, 19, 21) | **Plans:** 13 | **Deferred:** Phase 20

### What Was Built

Two MCP servers in one milestone — an unusual scope split that paid off:

- **@logic-md/mcp** (Phases 17-19): 7 tools, 2 resources, stdio + StreamableHTTP transports, 12 integration tests, path-traversal hardened. Completes the logic-md product family (core → CLI → MCP).
- **@modular9/mcp** (Phase 21): 8 HTTP-wrapper tools surfacing the Modular9 workflow engine to Claude Code. Thin wrapper over existing `/api/*` routes with new Bearer auth. Ships alongside 5 slash commands and a natural-language skill.

### What Worked

- **Wave-based parallel execution on Phase 21.** Three waves (2 || 2 || 1) with worktree-isolated subagents landed all 5 plans in ~25 minutes of wall-clock time vs estimated 60-90 if serialized. File-overlap detection caught no collisions — planner pre-separated concerns correctly.
- **Dual-auth as additive change.** Adding Bearer token support to existing session-authed routes without breaking browser sessions was a clean diff — `resolveApiKeyUserId(req) ?? getSessionUserId()`. No regressions reported in verifier.
- **SSOT discipline from v1.6.0-dev carried forward.** No new hardcoded URLs or model strings introduced in Phase 21. `MODULAR9_BASE_URL` and `MODULAR9_API_KEY` flow cleanly from env to every tool.
- **Referencing `packages/mcp/` as a structural template.** Phase 21 scaffold (21-02) mirrored LOGIC.md MCP's dual-transport layout exactly — zero architectural decisions, just copy-paste-adapt.

### What Was Inefficient

- **Phase 20 was never planned.** Milestone shipped with a known gap (4 unchecked PUB-* requirements). The team pivoted to Phase 21 (Modular9 MCP) mid-milestone without formally deferring Phase 20 first. Result: v1.3 ships with `@logic-md/mcp` functional but not on npm.
- **Worktree merge conflicts from pre-existing uncommitted changes.** `package.json`/`package-lock.json` edits on main blocked fast-forward merges from worktree branches during Wave 1 and Wave 2. Required `git stash` dance each wave. Root cause: orchestrator started phase without a clean working tree.
- **Dropped 21-02 scaffold commit during first merge.** Cherry-pick range `A..B` excludes A — missed the package scaffold commit, had to recover via reflog and re-cherry-pick. Commit order is slightly scrambled in final history but functionally correct.
- **M9-* requirement IDs referenced but never defined.** Phase 21 plan frontmatter cites `M9-AUTH-01..05`, `M9-API-01..04`, etc. — these exist in ROADMAP but not REQUIREMENTS.md. Doc hygiene gap.

### Patterns Established

- **MCP server structural template.** Future MCP servers in this repo should follow the `packages/mcp/` shape: `src/index.ts` (CLI args + transport selection), `src/server.ts` (McpServer factory), `src/transport/{stdio,http}.ts`, `src/tools/` (one file per tool + `index.ts` barrel registering into McpServer). tsup for ESM bundling with shebang, `bin` entry in package.json.
- **Thin wrapper MCP servers for existing APIs.** When the target product has a working REST API, the MCP server is a fetch wrapper + zod schema, not a re-implementation. Auth layer added to the API routes, not the MCP server. 8 Modular9 tools total ~200 lines of TypeScript.
- **API key auth alongside session auth.** `resolveApiKeyUserId` + `getSessionUserId` with `??` fallback. Middleware-free — each route handler resolves user id itself. Keys stored hashed (SHA-256), shown once, revokable.

### Key Lessons

- **Mid-milestone scope changes need formal deferral.** When Phase 21 was inserted to eat Phase 20's slot, the unchecked requirements weren't flagged. Standard practice now: `/gsd-remove-phase` or `/gsd-insert-phase` to keep ROADMAP honest.
- **Start phases from a clean working tree.** Worktree merges are smoother when `git status` is empty. Stash/commit pre-existing changes before running `/gsd-execute-phase`.
- **Worktree cwd leak.** After an Agent with `isolation="worktree"` returns, the orchestrator's effective cwd is the worktree path, not main. Always `cd /path/to/main-repo` explicitly before running merge ops.
- **Package-lock drift on parallel worktree merges.** Multiple worktrees running `npm install` can produce conflicting `package-lock.json` updates. Prefer not installing deps in executor worktrees unless the plan requires a build.

### Cost Observations

- ~5 gsd-executor agent runs (~87k-102k tokens each, 5-10 min each) for Phase 21 alone
- gsd-verifier: 154k tokens, ~16 min — heavy read-only verification with live MCP handshake
- Model mix: sonnet executors, sonnet verifier, opus orchestrator
- Biggest wins: parallelization on wave boundaries; pre-computed file-overlap analysis avoided retry cycles

---

## Milestone: v1.4 — Connector Hardening

**Shipped:** 2026-04-17
**Phases:** 4 (22, 23, 24, 24.1) | **Plans:** 10 | **Tasks:** 17
**Timeline:** 3 days (2026-04-15 → 2026-04-17)

### What Was Built

Production stabilization milestone — no new features, all bug fixes and verification:

- **Phase 22:** Applied migration 0004 to prod (api_keys table live), built daily orphan execution reaper, hardened `getSessionUserId()` to fail-closed in production (OPS-03)
- **Phase 23:** Fixed StoryForge connector auth (render_url source mismatch), added `failed_node_id` error attribution column, verified MCP clean-room build + UI carryover fixes
- **Phase 24:** Human UAT — MCP round trip PASS, API keys UI PASS (after fix), dual-auth regression PASS (after fix)
- **Phase 24.1 (INSERTED):** Discovered during UAT that auth middleware wasn't enforcing. Created shared `resolveAuthenticatedUserId`/`resolveSessionUserId` helpers, migrated 14 API routes, deployed and verified

### What Worked

- **UAT-driven bug discovery.** Phase 24's structured human verification caught a critical auth gap that no automated test would have found — the code was correct locally but prod was running stale pre-OPS-03 code, and `/api/workflows` was publicly accessible. Without the 9-cell auth matrix, this would have shipped unnoticed.
- **Rapid phase insertion.** `/gsd-insert-phase 24.1` + discuss + plan + execute in a single session. The decimal-numbering system kept the roadmap clean. From UAT failure to verified fix in ~2 hours.
- **Discriminated union auth pattern.** The `{ userId: string } | { response: NextResponse }` return type from the shared helpers makes forgetting the auth check a compile-time error. Structural fix, not just a patch.
- **Evidence-based UAT document.** The pre-filled runbook with exact curl commands made re-verification trivial after the Phase 24.1 fix. Just re-run the same commands.

### What Was Inefficient

- **Agent timeouts on large file migrations.** The 14-route migration in Plan 24.1-02 killed two worktree agents before I completed it inline. Large batch edits across many files exceed agent context/time budgets. Should split into smaller plans or use `--interactive` mode.
- **Stale deployment not caught until UAT.** Phase 22/23 code was committed and pushed but Vercel auto-deploy was not triggering (disconnected Git integration). The entire auth fix was deployed to prod only via manual `vercel --prod`. Should verify deployment status as a gate before UAT.
- **Cron schedule blocked deploy.** The `*/5 * * * *` reaper cron from Phase 22 failed on Vercel Hobby plan. Had to downgrade to daily. Plan should have accounted for the deployment tier.
- **Settings page 500 after auth fix.** The OPS-03 fail-closed change cascaded to server actions in `credentials.ts` — settings page threw `UnauthenticatedError` during SSR without a session. Needed an auth guard redirect added after the fact.

### Patterns Established

- **Shared auth helpers as the canonical pattern.** All API routes now use `resolveAuthenticatedUserId(request)` (dual Bearer+session) or `resolveSessionUserId()` (session-only) from `api-key-auth.ts`. `/api/plugins` is the sole exception (optional-auth, public endpoint). New routes MUST use these helpers.
- **Human UAT as a GSD phase.** `autonomous: false` plans with `checkpoint:human-verify` tasks, pre-filled runbooks, and evidence tables in `24-HUMAN-UAT.md`. The pattern works for verification that can't be automated.
- **Auth guard on server component pages.** Pages calling `getSessionUserId()` via server actions need `const session = await auth(); if (!session?.user?.id) redirect("/auth/signin")` at the top, before any server action calls.

### Key Lessons

- **Deploy verification is a prerequisite for UAT.** Never assume code is live because it was pushed. Add a deployment status check (Vercel dashboard or curl probe) as pre-flight gate.
- **Auth changes cascade to SSR.** When hardening auth to fail-closed, audit not just API routes but also server components that call server actions using `getSessionUserId()`.
- **Batch route migrations need smaller plans.** 14 files in one plan is too many for a single agent. Cap at 5-7 files per plan, or use `--interactive` for inline execution.
- **Vercel Hobby plan limits.** Crons are limited to daily frequency. Account for deployment tier in plan constraints.

### Cost Observations

- 10 plans across 4 phases, ~17 tasks
- Phase 24 (human UAT): minimal token cost — executor creates runbook, human does the work
- Phase 24.1: 3 plans, most token-intensive was Plan 02 (14 route files — two agent timeouts before inline completion)
- Model mix: opus planner + checker, sonnet executors, opus orchestrator
- Settings page fix was a quick inline patch, not a planned task

---

## Cross-Milestone Trends

| Metric | v1.1 | v1.2 | v1.3 | v1.4 |
|--------|------|------|------|------|
| Phases | 4 | 5 | 4 (+1 deferred) | 4 (+1 inserted) |
| Plans | 9 | 13 | 13 | 10 |
| Timeline | 2 days | 2 days | ~10 days | 3 days |
| Inserted phases | 0 | 0 | 0 | 1 (24.1) |
| Human UAT items | 0 | 0 | 0 | 3 |

**Recurring patterns:**
- Worktree agent reliability degrades on large file sets (v1.3: merge conflicts, v1.4: agent timeouts). Consider `--interactive` for migrations.
- Requirements not formally checked off in REQUIREMENTS.md — verification happens in phase summaries and UAT docs instead. The traceability table drifts.
- Mid-milestone insertions are now routine. Decimal numbering handles them cleanly.
