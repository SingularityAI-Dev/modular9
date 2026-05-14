# Progress

> Last updated: 2026-05-14

## Current Status

Phase 29 (Template + Hardening + Launch) **closed in code** — 7/7 plans complete across 4 waves. PR #1 squash-merged to main (`3056e45`), prod build succeeded (first clean prod deploy in 10h — fixed a `server-only` Turbopack break that had been silently failing builds since the 29-05 continuation push). EVIDENCE_5 (flag-OFF pre-flight) captured against prod with 13/14 surfaces ✅; MCP tool gate deferred to manual UAT. Awaiting `ENABLE_KNOWLEDGE_BASE=true` flip to start the 48h dogfood clock.

## Recently Completed

- **Phase 29 Waves 1–4** — `isKnowledgeBaseEnabled()` helper + worker/inline-executor guards; `kb.retrieve` structured observability log; per-user ingest rate limits (20/h, 100/d) via `@upstash/ratelimit`; bare-404 flag gates across 9 KB API routes + 2 RSC settings pages + plugin registry (`loadEnabledPlugins()`, D-17.3 LOCKED) + MCP tools; two KB-grounded templates (`knowledge-qa-assistant`, `research-with-memory`) + `knowledgeBaseNode()` helper + KB canvas node empty-state banner; `docs/knowledge-base.md` (121-line setup guide) + README teaser; `29-ROLLOUT-RUNBOOK.md` + `29-UAT.md` evidence ledger scaffold
- **Phase 29 forensic recovery** — Code review caught 5 Wave-1 source changes silently clobbered by 29-05's stale-base worktree merge (commit `262c5f5`); restored from original SHAs in `bc85b21` (`@upstash/ratelimit` dep) and `9e8ea54` (worker guard, inline-executor guard, retriever observability log, two rate-limit gates)
- **Server-only RSC boundary fix (`d209764`)** — `templates/index.ts` had a module-level `isKnowledgeBaseEnabled` import, leaking `server-only` into the client bundle through `template-list.tsx`. Split into `templates/server.ts` for the gated getter; index module now client-safe. Caught only by Vercel Turbopack build, not by `tsc`/`vitest`/`eslint`
- **PR #1 opened, reviewed, merged** — feature branch `gsd/phase-29-template-hardening-launch` → `main` via squash; 35 files, +1,135/-117. CodeRabbit + Vercel preview checks green pre-merge
- **EVIDENCE_5 captured (`84ac14d`)** — Vercel Automation Bypass token generated, prod curl matrix run: 9 KB API routes → 404, 2 RSC settings pages → 404, `/api/plugins` excludes `knowledge-base` (0/161), `/api/templates` excludes both KB templates (0/20)

## In Progress

- (none — awaiting user to flip `ENABLE_KNOWLEDGE_BASE=true` in Vercel to start Stage 1 + 48h clock)

## Up Next

- **Stage 1 (T0)** — User flips `ENABLE_KNOWLEDGE_BASE=true` in Vercel env, redeploys. Then EVIDENCE_1 (own-account smoke of both new templates), EVIDENCE_2 (21-upload rate-limit 429), EVIDENCE_3 (`event:"kb.retrieve"` log grep). Requires either a Modular9 API key for autonomous driving or user-driven browser testing
- **Stage 2 (T0..T0+48h)** — Regression UAT: 3 pre-existing templates (`support-triage-responder`, `sales-intelligence-daily`, `content-to-publish-pipeline`) expect 0 `kb.retrieve` hits, `knowledge-qa-assistant` contrast expects 1. Watch D-27.2 rollback signals (>1/10 retrieval errors, >5% ingest fail/6h, user-tagged incident)
- **Stage 3 (T0+48h)** — EVIDENCE_6 capture, verifier sign-off in `29-UAT.md`, resume `/gsd:execute-phase 29` for `29-07-SUMMARY.md` and phase completion → v1.5 milestone gate

## Blocked

- (none — all blocking work landed; remaining gates are wall-clock + user-side flag flip)
