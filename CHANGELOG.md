# Changelog

> Last 20 changes. Full history in git.

- 2026-05-24 — LogicMD visibility surface shipped (`b0c99b4..9b1fa18`, 17 commits via Superpowers subagent-driven-development with two-stage review per task): 4-state `LogicBadge` on every Specialist node, `LoadExampleDropdown` with 5 bundled `.logic.md` scaffolds (build-time pre-parsed via `scripts/build-logic-examples.ts` → `specs.generated.ts` so registry stays isomorphic, no `node:fs` in client bundle), `lastGateFailures` Zustand slice + canvas-shell wiring for the badge's `failed` state, `UserIdContext` threaded from canvas page Server Component for real userIds in telemetry, sonner toaster, `docs/logic.md` operator guide. 47 new tests pass; `pnpm build` clean; lint 5 errors all pre-existing at baseline `4ed982e`. Surface 3 (TraceInspector deep-link) cut with rationale in plan Appendix A. Code review caught two real bugs mid-train: Task 1's `node:fs` server-only import would have broken the client bundle once Task 5 imported the registry; Task 3's `reset()` hand-listed fields would have persisted stale failed-badge state across workflow switches. Plan at `docs/superpowers/plans/2026-05-24-logicmd-visibility-surface.md`. Browser smoke test still pending.
- 2026-05-24 — LogicMD spec approved-for-planning (`79a6c0c`): resume marker added to STATUS.md "Next action" + spec frontmatter `status: approved-for-planning` so fresh-session resumes straight into `superpowers:writing-plans` without re-running brainstorming
- 2026-05-24 — LogicMD visibility surface spec (`a368f34`): production-grade Option 2 at `docs/superpowers/specs/2026-05-24-logicmd-visibility-surface-design.md`. All 3 design caveats resolved upstream — all 5 reasoning strategies compile in `@logic-md/core@1.5.0` (runtime spike), `TraceInspector` already exists at `trace-inspector.tsx:63` mounted in `execution-card.tsx:253` (no new trace UI), no Playwright infra so Vitest integration tests. Scope revised to ~5-7 days at production rigor
- 2026-05-24 — Damage control (`603d188`): GSD soft-deprecated for modular9, Superpowers default workflow. `STATUS.md` at repo root rewritten as canonical project state replacing GSD's split `.planning/STATE.md` + `.planning/ROADMAP.md`. `.planning/STATE.md` frozen as historical archive with deprecation banner (was silently rewound to "0 of 6 phases" by `/gsd:execute-phase 29` mid-session). Two durable behavioral rules saved: `feedback_push_back_harder.md`, `feedback_no_quick_smallest.md`
- 2026-05-16 — `scripts/test-claude-code-connector.ts` (`0a5e575`): localhost validation script for the claude-code connector. Hermetic — no Upstash, no DB, no env beyond `claude` on PATH. Pass: `success:true`, `raw:"OK"` against CLI v2.1.143
- 2026-05-14 — Phase 29 closed in code (PR #1, `3056e45`): template hardening + KB launch readiness, 7 plans across 4 waves
- 2026-05-14 — `isKnowledgeBaseEnabled()` flag + worker/inline-executor guards + bare-404 gates on 9 KB routes, 2 RSC settings pages, MCP tools, plugin registry
- 2026-05-14 — `@upstash/ratelimit` ingest gates: 20 uploads/h, 100 ingests/d, fail-OPEN on Redis error, canonical 429 body shape
- 2026-05-14 — `kb.retrieve` structured observability log (single JSON line per call, try/finally captures `durationMs` on throw)
- 2026-05-14 — Two KB-grounded templates (`knowledge-qa-assistant`, `research-with-memory`) + `knowledgeBaseNode()` helper + empty-KB banner on canvas node
- 2026-05-14 — `docs/knowledge-base.md` operator guide (121 lines) + README KB teaser
- 2026-05-14 — `29-ROLLOUT-RUNBOOK.md` + `29-UAT.md` evidence ledger scaffold
- 2026-05-14 — EVIDENCE_5 captured (`84ac14d`): prod curl matrix via Vercel Automation Bypass, 13/14 surfaces pass flag-OFF
- 2026-05-14 — Fix: `templates/index.ts` server-only RSC boundary leak split into `templates/server.ts` (`d209764`) — first clean prod build in 10h
- 2026-05-14 — Fix: restored 5 Wave-1 sources silently reverted by stale-base worktree merge `262c5f5` (`bc85b21`, `9e8ea54`)
- 2026-05-14 — Fix: TS 5.9.3 JSDoc `**` glob parse error in `feature-flags.ts` (`ac2a866`)
- 2026-05-13 — Phase 28 closed: dedicated `KnowledgeBaseNode` canvas type + `/settings/knowledge-bases` RSC + detail page with SSE consumer + chunk drawer
- 2026-05-13 — KB defaults SSOT in `src/lib/knowledge-base/constants.ts` (`DEFAULT_KB_TOP_K=5`, `DEFAULT_KB_SIMILARITY_THRESHOLD=0.7`); replaced 6 hardcoded literals
- 2026-05-13 — `GET /api/knowledge-bases/[id]/documents/[docId]/chunks?limit=N` with `resolveAuthenticatedUserId` IDOR guard
- 2026-05-13 — Fix: GAP-28-01 KB plugin Zod validation (added `version`, corrected category `build` → `integrations`)
