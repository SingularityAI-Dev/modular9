# Status

> Updated: 2026-05-15

## Where we are

Phase 29 (Template + Hardening + Launch) closed in code — PR #1 squash-merged to main (`3056e45`), first clean prod build in 10h after fixing a `server-only` Turbopack break. EVIDENCE_5 (flag-OFF pre-flight) captured against prod with 13/14 surfaces ✅. Awaiting user to flip `ENABLE_KNOWLEDGE_BASE=true` in Vercel to start Stage 1 + 48h dogfood clock.

## Recent

- **Phase 29 closure** — `isKnowledgeBaseEnabled()` + worker/inline-executor guards, `kb.retrieve` observability log, ingest rate limits (20/h, 100/d), 9 API routes + 2 RSC pages + MCP tools gated, two KB-grounded templates shipped, operator doc + rollout runbook
- **Forensic recovery** — `gsd-code-reviewer` caught 5 Wave-1 source changes silently clobbered by stale-base worktree merge `262c5f5`; restored from original SHAs in `bc85b21` + `9e8ea54`. Hit twice during Phase 29 — added post-worktree-merge spot-check rule to CLAUDE.md
- **Server-only RSC boundary fix** — `templates/index.ts` had module-level `isKnowledgeBaseEnabled` import leaking `server-only` into client bundle via `template-list.tsx`. Split into `templates/server.ts`. Caught only by Vercel Turbopack build, not by `tsc`/`vitest`/`eslint`
- **`@logic-md/core` audit** — confirmed modular9's vendored `packages/logic-md-core/dist/` is bit-identical to npm `@logic-md/core@1.4.0`. No upgrade action needed. CLI is intentional product fork (unscoped `logic-md` + 4 Claude Code templates)

## Next

- **Stage 1 (T0)** — User flips `ENABLE_KNOWLEDGE_BASE=true` in Vercel env + redeploys. Then EVIDENCE_1 (own-account smoke of both new templates), EVIDENCE_2 (21-upload rate-limit 429), EVIDENCE_3 (`event:"kb.retrieve"` log grep). Needs Modular9 API key for autonomous driving or user-driven browser testing
- **Stage 2 (T0..T0+48h)** — Regression UAT: 3 pre-existing templates expect 0 `kb.retrieve` hits, `knowledge-qa-assistant` contrast expects 1. Watch D-27.2 rollback signals (>1/10 retrieval errors, >5% ingest fail/6h, user-tagged incident)
- **Stage 3 (T0+48h)** — EVIDENCE_6 capture, verifier sign-off in `29-UAT.md`, resume `/gsd:execute-phase 29` for `29-07-SUMMARY.md` → v1.5 milestone gate
- **Phase 28 live UAT re-verify** — 12 items in `28-HUMAN-UAT.md`; #3, #4, #11 should flip green post-deploy after GAP-28-01/02 fixes (now live); remainder still need first-touch browser/worker testing
- **MCP tool live UAT** — `modular9_list_knowledge_bases` flag-OFF curl-verify pending (needs Claude Desktop session with `MODULAR9_API_KEY`)

## Backlog (tracked decisions, not wishes)

- **Phase 30** — `@logic-md/mcp` npm publish (parallel, non-blocking on v1.5)
- **Phase 31** — v1.6 Workflow Summary
- **GSD framework bug** — `worktree_branch_check` stealth revert (`git reset --soft` preserves stale tree). Fix: replace `--soft` with `--hard` + re-apply, or hard-fail and re-spawn from correct base
- **Post-wave SUMMARY ↔ HEAD spot-check** — verify SUMMARY.md's claimed identifiers still exist in HEAD's files; would have caught Phase 29 stealth-revert pre-review
- **Vercel build as pre-merge gate** — CI check or pre-push hook for `pnpm build`; current 4-tool battery misses RSC boundary breaks
- **ESLint rule** for `import 'server-only'` in worker/client import chain — prevents the `d209764` regression class
- **999.5** KB doc-count list/detail divergence (`list.ts` vs `detail.ts` filter contract)
- **999.6** Intermittent ~25% 503s on `_rsc=*` GETs (Render service health, not phase-scoped)
- **999.7** Clean up 12 stale `UAT-Phase26-*` KBs in prod DB
- **999.8** `/api/plugins` unescaped control chars (plugin description has raw `\n`)
- **SEED-001** Token-aware chunker with HF tokenizer for `nv-embedqa-e5-v5`
- **v1.5 backlog** — thin integration test layer for KB pipeline (happy-path roundtrip per route × consumer)
- **Misc** — GSD agent worktree GC, sidebar white-block regression watch, optimize `public/logo.png` (713 KB), Vercel Pro for sub-daily cron
