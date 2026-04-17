---
gsd_state_version: 1.0
milestone: v1.4
milestone_name: Connector Hardening
status: completed
stopped_at: Phase 24.1 context gathered
last_updated: "2026-04-17T09:19:18.219Z"
last_activity: 2026-04-16 -- Phase 24.1 inserted after UAT failures
progress:
  total_phases: 4
  completed_phases: 3
  total_plans: 7
  completed_plans: 7
  percent: 100
---

# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-04-14)

**Core value:** Users can build sophisticated multi-agent AI workflows by wiring together specialist nodes on a visual canvas — each node is a complete AI agent with domain skills, commands, and tool connections — without touching code.
**Current focus:** Phase 23 — Connector Fixes + Carryover Verification

## Current Position

Milestone: v1.4 Connector Hardening
Phase: 24.1 (Fix API Route Auth Enforcement) — NOT PLANNED
Plan: Not started
Status: Phase 24 UAT complete (1 PASS, 2 FAIL); Phase 24.1 inserted for auth fix
Last activity: 2026-04-16 -- Phase 24.1 inserted after UAT failures

Progress: [░░░░░░░░░░] 0% (v1.4)

## Performance Metrics

**Velocity:**

- Total plans completed: 65 (v1.0: 31, M2: 1, v1.1: 9, v1.2: 13)
- Average duration: ~5.5 minutes
- Total execution time: ~5 hours

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| v1.0 (1-6) | 31 | ~2.8h | ~5.5 min |
| M2 (7) | 1 | ~5 min | ~5 min |
| v1.1 (8-11) | 9 | ~50 min | ~5.5 min |
| v1.2 (12-16) | 13 | ~1.2h | ~5.5 min |
| 21 | 5 | - | - |
| 22 | 3 | - | - |
| 23 | 3 | - | - |

**Recent Trend:**

- Last 5 plans: v1.2 Phase 16 (shell completion, packaging) — stable
- Trend: Stable

| Phase 17-package-scaffold-and-server-skeleton P01 | 3 | 2 tasks | 10 files |
| Phase 17 P02 | 8min | 3 tasks | 4 files |
| Phase 18-security-read-only-tools-and-resources P01 | 8 | 2 tasks | 15 files |
| Phase 18-security-read-only-tools-and-resources P02 | 3 | 2 tasks | 8 files |
| Phase 18-security-read-only-tools-and-resources P03 | 4 | 2 tasks | 3 files |
| Phase 19 P02 | 5 | 1 tasks | 2 files |
| Phase 19 P01 | 3min | 2 tasks | 2 files |

## Accumulated Context

### Decisions

- [Phase 16]: Bundle @logic-md/core via tsup noExternal — private workspace package not on npm registry
- [Phase 16]: Static completion scripts over omelette — simpler, no ESM interop risk
- [Phase 16]: gray-matter and ajv-formats as explicit runtime dependencies — CJS createRequire interop
- [v1.3 Roadmap]: ESM-only format locked — SDK must NOT be in noExternal (causes duplicate Zod, w._parse errors)
- [v1.3 Roadmap]: StreamableHTTP transport selected over deprecated SSE — SSEServerTransport has confirmed SDK bug #1405
- [v1.3 Roadmap]: Content-processing tools accept content string (not file_path) — eliminates path traversal from 5 of 7 tools
- [v1.3 Roadmap]: Two-step path security (path.resolve + fs.realpath) required for init tool — string-only normalization is bypassable via symlink (CVE-2025-53109/53110)
- [v1.3 Roadmap]: Lint rules strategy unresolved — copy runAllRules() from CLI or move to core; decide before Phase 18
- [Phase 18-01]: Copy runAllRules from CLI into MCP src/rules/lint-rules.ts — acceptable for v1.3, avoids premature extraction to @logic-md/core
- [Phase 18-01]: LintIssue inlined into packages/mcp/src/types.ts — keeps MCP self-contained without cross-package runtime dep
- [Phase 17]: Use '*' instead of 'workspace:*' for @logic-md/core dep — npm workspace:* protocol unsupported; '*' is the monorepo's existing pattern
- [Phase 17]: Transport stubs (stdio.ts, http.ts) created in plan 17-01 alongside index.ts entry point — build cannot succeed without them
- [Phase Phase 17]: Eager handler initialization via McpServer private method cast — setToolRequestHandlers/setResourceRequestHandlers called in createServer() so empty server responds to tools/list and resources/list
- [Phase 18-02]: Lint tool parses first then returns isError on parse failure — prevents running rules on invalid AST
- [Phase 18-02]: list_templates returns empty list (not isError) on missing templates dir — graceful fallback
- [Phase 18-02]: schema.ts calls getSchema() at module load time — schema is static, no per-request recomputation needed
- [Phase 18-03]: Externalize gray-matter and yaml in tsup — CJS packages using require('process') fail in __require shim; externalizing preserves native Node.js module resolution
- [Phase 18-03]: Copy schema.json in postbuild — getSchema() uses import.meta.url relative path that resolves to mcp/dist after bundling, not core/dist
- [Phase 18-03]: Set LOGIC_MD_TEMPLATES_DIR in test file — hermetic template path resolution regardless of invocation cwd
- [Phase 19]: Template names validated against readdirSync listing — no guardPath needed since template dir is server-controlled config
- [Phase 19]: registerInitTool added to tools/index.ts inline with task — required for tool to be discoverable via MCP tools/list
- [Phase 19-01]: validate() takes raw source string (not LogicSpec) — both compile tools pass source string to validate, then parseResult.data to compile functions
- [Phase 19-01]: WorkflowContext totalSteps defaults to computed step count from parsed spec when caller omits context
- [Phase 19-03]: z.record(z.string(), z.unknown()) required in Zod v4 — z.record(schema) sets the KEY type (breaking change from v3 where it set value type)

### Roadmap Evolution

- Phase 24.1 inserted after Phase 24: Fix API Route Auth Enforcement (URGENT) — discovered during Phase 24 UAT that auth middleware is not enforcing token validation on prod routes

### Pending Todos

None.

### Quick Tasks Completed

| # | Description | Date | Commit | Directory |
|---|-------------|------|--------|-----------|
| 1 | M6 Claude Code Plugin — slash commands, MCP integration, LOGIC.md templates | 2026-04-05 | 78e5a66 | [1-m6-claude-code-plugin-slash-commands-mcp](./quick/1-m6-claude-code-plugin-slash-commands-mcp/) |
| 2 | StoryForge Renderer connector — submit render job, poll for completion, return video_url | 2026-04-05 | 1e928fa | [2-build-a-storyforge-renderer-connector-no](./quick/2-build-a-storyforge-renderer-connector-no/) |
| 4 | Fix SSE workflow execution stream getting killed when browser tab is backgrounded | 2026-04-08 | eddfd4b | [4-fix-sse-workflow-execution-stream-gettin](./quick/4-fix-sse-workflow-execution-stream-gettin/) |
| 5 | Deploy BullMQ worker to Render free tier (code + docs complete; human deploy pending) | 2026-04-08 | 6fff368 | [5-deploy-bullmq-worker-to-render-free-tier](./quick/5-deploy-bullmq-worker-to-render-free-tier/) |
| 260412-kct | Scaffold WebDevPack v1 as the 5th Modular9 plugin pack | 2026-04-12 | 158e229 | [260412-kct-scaffold-webdevpack-v1-as-the-5th-modula](./quick/260412-kct-scaffold-webdevpack-v1-as-the-5th-modula/) |
| 260412-m18 | Fix WebDevPack not rendering — add web-development category to Zod enum | 2026-04-12 | 2303c96 | — |

### Blockers/Concerns

- [Phase 18 pre-work]: WorkflowContext minimum required fields for compile tools — inspect packages/logic-md-core/dist/index.d.ts before Phase 19

## Session Continuity

Last session: 2026-04-17T09:19:18.212Z
Stopped at: Phase 24.1 context gathered
Resume file: .planning/phases/24.1-fix-api-route-auth-enforcement/24.1-CONTEXT.md
