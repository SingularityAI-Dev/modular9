# Changelog

> Last 20 changes. Full history in git.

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
- 2026-05-13 — Fix: GAP-28-02 `/settings/*` auth redirects 404 → `redirect("/login")` at 3 sites (`75533a1`)
- 2026-05-10 — Phase 27 closed: REST API + MCP + slash command + UAT PASS (11-route surface, `modular9_list_knowledge_bases`, `modular9_get_knowledge_base`, `/modular9:knowledge-bases`)
- 2026-05-10 — Fix: URL ingest `source_type` taxonomy (`bf2a21d`)
- 2026-05-10 — Fix: chunker char budget for dense markdown (`0b2bc3e`)
