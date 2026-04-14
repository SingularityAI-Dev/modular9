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

## Cross-Milestone Trends

*To be populated after v1.4 ships.*
