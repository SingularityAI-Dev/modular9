# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-04-04)

**Core value:** Users can build sophisticated multi-agent AI workflows by wiring together specialist nodes on a visual canvas — each node is a complete AI agent with domain skills, commands, and tool connections — without touching code.
**Current focus:** v1.3 MCP Server — Phase 18 (Tools and Resources)

## Current Position

Milestone: v1.3 MCP Server
Phase: 18 of 20 (Security, Read-Only Tools and Resources) — In Progress
Plan: 1 of 3 complete
Status: In Progress — 18-01 complete, ready for 18-02
Last activity: 2026-04-05 — 18-01 complete (path-guard, lint rules, types, templates)

Progress: [███░░░░░░░] 25% (v1.3)

## Performance Metrics

**Velocity:**
- Total plans completed: 54 (v1.0: 31, M2: 1, v1.1: 9, v1.2: 13)
- Average duration: ~5.5 minutes
- Total execution time: ~5 hours

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| v1.0 (1-6) | 31 | ~2.8h | ~5.5 min |
| M2 (7) | 1 | ~5 min | ~5 min |
| v1.1 (8-11) | 9 | ~50 min | ~5.5 min |
| v1.2 (12-16) | 13 | ~1.2h | ~5.5 min |

**Recent Trend:**
- Last 5 plans: v1.2 Phase 16 (shell completion, packaging) — stable
- Trend: Stable
| Phase 17-package-scaffold-and-server-skeleton P01 | 3 | 2 tasks | 10 files |
| Phase 17 P02 | 8min | 3 tasks | 4 files |
| Phase 18-security-read-only-tools-and-resources P01 | 8 | 2 tasks | 15 files |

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

### Pending Todos

None.

### Blockers/Concerns

- [Phase 18 pre-work]: WorkflowContext minimum required fields for compile tools — inspect packages/logic-md-core/dist/index.d.ts before Phase 19

## Session Continuity

Last session: 2026-04-05
Stopped at: Completed 18-01-PLAN.md
Resume file: None
