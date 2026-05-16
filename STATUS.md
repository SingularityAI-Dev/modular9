# Status

> Updated: 2026-05-16

## Where we are

Phase 29 (Template + Hardening + Launch) closed in code; awaiting `ENABLE_KNOWLEDGE_BASE=true` flag flip. Claude Code connector validated as both **connector** (M9 → CC CLI, `0a5e575`) and **trigger** (CC MCP → M9 cloud via direct curl with rotated key). Trigger formal end-to-end via `modular9_list_workflows` MCP call pending one Claude Code restart so the MCP server picks up the new env.

## Recent

- **Claude Code connector validated on localhost (`0a5e575`)** — hermetic smoke script: `success:true`, `raw:"OK"` against CLI v2.1.143. Connector spawns local `claude -p ... --output-format json` via Node `execFile`, parses `.result`, returns canonical `{success,data,raw}`
- **Modular9 MCP key rotated** — old `m9_b0b54e06...` returned 401 (revoked or DB-mismatched); user issued fresh key, updated `~/.claude.json` line 3233, direct-curl proves auth works. Memory wired so future sessions check the file before asking
- **Phase 29 closure** — `isKnowledgeBaseEnabled()` + worker/inline-executor guards, `kb.retrieve` observability log, ingest rate limits (20/h, 100/d), 9 API routes + 2 RSC pages + MCP tools gated, two KB-grounded templates shipped, operator doc + rollout runbook
- **Forensic recovery** — `gsd-code-reviewer` caught 5 Wave-1 source changes silently clobbered by stale-base worktree merge `262c5f5`; restored from original SHAs in `bc85b21` + `9e8ea54`. Post-worktree-merge spot-check rule added to CLAUDE.md
- **logic-md v1.5.0 shipped to npm (2026-05-16, separate session)** — modular9's vendored `@logic-md/core` dist is now **behind** npm (no longer at parity). v1.5.0 adds executor, tightened schema bounds, tier-1 canaries. Future swap to `@logic-md/core: "^1.5.0"` npm dep is now timely

## Next

- **Post-restart trigger validation** — after user relaunches Claude Code, call `modular9_list_workflows` from the new session; should return the same list direct curl produced. Closes the formal Claude Code connector + trigger validation
- **Stage 1 (T0)** — User flips `ENABLE_KNOWLEDGE_BASE=true` in Vercel env + redeploys. Then EVIDENCE_1 (own-account smoke of both new templates), EVIDENCE_2 (21-upload rate-limit 429), EVIDENCE_3 (`event:"kb.retrieve"` log grep). Needs Modular9 API key for autonomous driving or user-driven browser testing
- **Stage 2 (T0..T0+48h)** — Regression UAT: 3 pre-existing templates expect 0 `kb.retrieve` hits, `knowledge-qa-assistant` contrast expects 1. Watch D-27.2 rollback signals (>1/10 retrieval errors, >5% ingest fail/6h, user-tagged incident)
- **Stage 3 (T0+48h)** — EVIDENCE_6 capture, verifier sign-off in `29-UAT.md`, resume `/gsd:execute-phase 29` for `29-07-SUMMARY.md` → v1.5 milestone gate
- **Phase 28 live UAT re-verify** — 12 items in `28-HUMAN-UAT.md`; #3, #4, #11 should flip green post-deploy after GAP-28-01/02 fixes (now live); remainder still need first-touch browser/worker testing
- **MCP tool live UAT** — `modular9_list_knowledge_bases` flag-OFF curl-verify pending (needs Claude Desktop session with `MODULAR9_API_KEY`)

## Backlog (tracked decisions, not wishes)

- **Swap `@logic-md/core` to npm dep** — v1.5.0 is live (shipped 2026-05-16). Replace vendored workspace package with `^1.5.0` npm dep; surfaces stricter schema validation against existing LOGIC.md fixtures in modular9 templates
- **Hermes connector + trigger** — paused per user; CLI installed at `~/.local/bin/hermes` (v0.7.0, has `chat -q` + built-in `mcp serve/add`). Connector is a one-case mirror of `claude-code` in `connector-executor.ts`; trigger is config-only if Hermes registers `@modular9/mcp` via `hermes mcp add`
- **OpenClaw trigger** — deferred (`hermes claw` migration tooling exists). Plan when production scope opens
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
