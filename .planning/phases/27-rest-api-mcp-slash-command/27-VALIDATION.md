---
phase: 27
slug: rest-api-mcp-slash-command
status: passed
nyquist_compliant: true
wave_0_complete: true
created: 2026-05-07
passed: 2026-05-10
uat_results: 27-UAT-RESULTS.md
---

# Phase 27 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Derived from `27-RESEARCH.md` § Validation Architecture.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | vitest 3.2.4 (verified in `package.json`) |
| **Config file** | `vitest.config.ts` — alias `@` → `src`, `server-only` shim |
| **Quick run command** | `pnpm test src/__tests__/api/knowledge-bases --run` |
| **Full suite command** | `pnpm test --run` |
| **Estimated runtime** | ~30s for the KB subset; full suite ~2-3 min |
| **E2E / curl harness** | Manual — captured in `27-UAT.md` per `CLAUDE.md` verification protocol |

---

## Sampling Rate

- **After every task commit:** `pnpm test src/__tests__/api/knowledge-bases --run` (or the file(s) the task touches)
- **After every plan wave:** `pnpm test --run` (full suite)
- **Before `/gsd-verify-work`:** Full suite must be green AND `27-UAT.md` curl/psql/redis-cli evidence captured
- **Max feedback latency:** ~30s (per-task) / ~3min (full suite)

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 27-00-01 | 00 (Wave 0) | 0 | scaffold | — | n/a | scaffold | `test -f src/__tests__/api/knowledge-bases/_helpers.ts` | ❌ W0 | ⬜ pending |
| 27-01-01 | 01 | 1 | KB-API-08 | T-IDOR | per-doc cascade via FK | unit (db mocked) | `pnpm test src/__tests__/api/knowledge-bases/delete-doc.test.ts -x` | ❌ W0 | ⬜ pending |
| 27-01-02 | 01 | 1 | KB-API-05/08 | T-CASCADE | migration `0010_chunks_document_fk.sql` applied | manual UAT | `\d knowledge_chunks` shows `document_id` FK | ❌ UAT | ⬜ pending |
| 27-02-01 | 02 | 1 | KB-API-11 | T-SSE-AUTH | worker RPUSH side effect | unit (mocks redis) | `pnpm test src/__tests__/workers/kb-progress-rpush.test.ts -x` | ❌ W0 | ⬜ pending |
| 27-02-02 | 02 | 1 | KB-API-11 | T-DOCID | worker passes `documentId` to `ingestDocument()` | unit | same file, "documentId pass-through" case | ❌ W0 | ⬜ pending |
| 27-03-01 | 03 | 2 | KB-API-01 | T-AUTH | list returns counts; 401 unauth | unit | `pnpm test src/__tests__/api/knowledge-bases/list.test.ts -x` | ❌ W0 | ⬜ pending |
| 27-03-02 | 03 | 2 | KB-API-02 | T-AUTH | create requires session | unit | `pnpm test src/__tests__/api/knowledge-bases/create.test.ts -x` | ❌ W0 | ⬜ pending |
| 27-03-03 | 03 | 2 | KB-API-03 | T-IDOR | get + embedded documents; 404 if not owned | unit | `pnpm test src/__tests__/api/knowledge-bases/detail.test.ts -x` | ❌ W0 | ⬜ pending |
| 27-03-04 | 03 | 2 | KB-API-04 | T-IDOR | PATCH rename | unit | `pnpm test src/__tests__/api/knowledge-bases/patch.test.ts -x` | ❌ W0 | ⬜ pending |
| 27-03-05 | 03 | 2 | KB-API-05 | T-CASCADE | DELETE without `?confirm=true` → 400 | unit | `pnpm test src/__tests__/api/knowledge-bases/delete.test.ts -x` | ❌ W0 | ⬜ pending |
| 27-03-06 | 03 | 2 | KB-API-05 | T-CASCADE | DELETE with confirm cascades to zero orphans | manual UAT | curl + psql in `27-UAT.md` | ❌ UAT | ⬜ pending |
| 27-04-01 | 04 | 2 | KB-API-06 | T-MULTIPART | 3MB pdf upload → `{documentId,status:"queued"}` | unit (mocks `enqueueIngest`) | `pnpm test src/__tests__/api/knowledge-bases/upload.test.ts -x` | ❌ W0 | ⬜ pending |
| 27-04-02 | 04 | 2 | KB-API-06 | T-OVERSIZE | 5MB upload → 413 with Vercel Hobby cap message | unit | same file | ❌ W0 | ⬜ pending |
| 27-04-03 | 04 | 2 | KB-API-06 | T-MIME | `.exe` upload → 415 | unit | same file | ❌ W0 | ⬜ pending |
| 27-04-04 | 04 | 2 | KB-API-07 | T-SSRF | URL ingest happy path; private IP rejected | unit (mocks fetch + enqueueIngest) | `pnpm test src/__tests__/api/knowledge-bases/url-ingest.test.ts -x` | ❌ W0 | ⬜ pending |
| 27-04-05 | 04 | 2 | KB-API-07 | T-SSRF | Firecrawl 502 surfaces upstream message | unit | same file | ❌ W0 | ⬜ pending |
| 27-05-01 | 05 | 2 | KB-API-08 | T-IDOR | per-doc DELETE cascades chunks | manual UAT | curl + psql in `27-UAT.md` | ❌ UAT | ⬜ pending |
| 27-05-02 | 05 | 2 | KB-API-09 | T-REINDEX | URL reindex re-fetches + re-embeds | unit | `pnpm test src/__tests__/api/knowledge-bases/reindex.test.ts -x` | ❌ W0 | ⬜ pending |
| 27-05-03 | 05 | 2 | KB-API-09 | T-REINDEX | File source reindex → 400 "re-upload required" | unit | same file | ❌ W0 | ⬜ pending |
| 27-05-04 | 05 | 2 | KB-API-10 | T-AUTH | status poll returns shape per CONTEXT D-23 | unit | `pnpm test src/__tests__/api/knowledge-bases/status.test.ts -x` | ❌ W0 | ⬜ pending |
| 27-06-01 | 06 | 2 | KB-API-11 | T-SSE-AUTH | SSE IDOR check before stream open | unit | `pnpm test src/__tests__/api/knowledge-bases/sse.test.ts -x` | ❌ W0 | ⬜ pending |
| 27-06-02 | 06 | 2 | KB-API-11 | T-SSE-AUTH | Vercel polling path emits events from list | manual UAT | curl SSE + redis-cli in `27-UAT.md` | ❌ UAT | ⬜ pending |
| 27-07-01 | 07 | 3 | KB-API-12 | T-AUTH | every KB route 401 unauth (matrix) | unit (parametrized) | `pnpm test src/__tests__/api/knowledge-bases/auth-matrix.test.ts -x` | ❌ W0 | ⬜ pending |
| 27-07-02 | 07 | 3 | KB-API-12 | T-SENTINEL | sentinel userId rejected at depth | unit | same file (re-verifies Phase 24.1 helper across new routes) | ❌ W0 | ⬜ pending |
| 27-08-01 | 08 | 3 | KB-API-13 | T-AUTH | MCP tools registered via `tools/list` | unit | `pnpm test packages/modular9-mcp/src/__tests__/tools.test.ts -x` (or smoke build if no MCP test infra) | ❌ W0 | ⬜ pending |
| 27-08-02 | 08 | 3 | KB-API-13 | T-AUTH | tools route to plural API path | unit (mocks fetch) | same file | ❌ W0 | ⬜ pending |
| 27-08-03 | 08 | 3 | KB-API-14 | — | slash command file exists | static check | `test -f .claude/commands/modular9/knowledge-bases.md` | ❌ W0 | ⬜ pending |
| 27-09-01 | 09 | 3 | full lifecycle | T-E2E | end-to-end curl matrix + cascade verify | manual UAT | `27-UAT.md` (per CLAUDE.md) | ❌ UAT | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*
*Plan IDs (00-09) are notional and confirmed by the planner — the matrix above expresses required coverage.*

---

## Wave 0 Requirements

- [ ] `src/__tests__/api/knowledge-bases/_helpers.ts` — shared mock fixtures (`resolveSessionUserId` mock, db mock, Redis mock)
- [ ] `src/__tests__/api/knowledge-bases/list.test.ts` — KB-API-01
- [ ] `src/__tests__/api/knowledge-bases/create.test.ts` — KB-API-02
- [ ] `src/__tests__/api/knowledge-bases/detail.test.ts` — KB-API-03
- [ ] `src/__tests__/api/knowledge-bases/patch.test.ts` — KB-API-04
- [ ] `src/__tests__/api/knowledge-bases/delete.test.ts` — KB-API-05 (route logic only — cascade is UAT)
- [ ] `src/__tests__/api/knowledge-bases/delete-doc.test.ts` — KB-API-08 (route logic; cascade is UAT)
- [ ] `src/__tests__/api/knowledge-bases/upload.test.ts` — KB-API-06
- [ ] `src/__tests__/api/knowledge-bases/url-ingest.test.ts` — KB-API-07
- [ ] `src/__tests__/api/knowledge-bases/reindex.test.ts` — KB-API-09
- [ ] `src/__tests__/api/knowledge-bases/status.test.ts` — KB-API-10
- [ ] `src/__tests__/api/knowledge-bases/sse.test.ts` — KB-API-11 IDOR check (full SSE behavior is UAT)
- [ ] `src/__tests__/api/knowledge-bases/auth-matrix.test.ts` — KB-API-12 across all routes
- [ ] `src/__tests__/workers/kb-progress-rpush.test.ts` — Worker D-20 patch (RPUSH side effect + `documentId` pass-through)
- [ ] MCP tool tests — verify `packages/modular9-mcp/` test infra; if absent, smoke-build acceptable for v1.5
- [ ] `27-UAT.md` skeleton with curl + psql + redis-cli evidence template

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Migration 0010 applied to prod DB | KB-API-08 prerequisite | Live schema state requires DB connection | `pnpm drizzle-kit push` then `psql -c "\d knowledge_chunks"` shows `document_id uuid REFERENCES kb_documents(id) ON DELETE CASCADE` |
| KB cascade delete leaves zero orphan chunks | KB-API-05 | Validates real FK cascade across two levels | `psql -c "SELECT COUNT(*) FROM knowledge_chunks WHERE knowledge_base_id NOT IN (SELECT id FROM knowledge_bases);"` returns 0 after deletion |
| Per-document delete cascades chunks | KB-API-08 | Same — real FK | Same query scoped by `document_id` |
| Vercel SSE emits events to curl | KB-API-11 | Vercel Upstash polling path exercised end-to-end | `curl -N` against deployed URL while triggering an upload; observe `data: {...}` lines |
| Self-host SSE via ioredis subscribe | KB-API-11 | Render worker pub/sub is a separate transport | Same curl against local dev with worker running |
| End-to-end curl lifecycle (per ROADMAP SC #1) | full | Cross-tier integration | Documented in `27-UAT.md` |
| 4MB hard-cap rejection on Vercel | KB-API-06 | Platform-level limit must surface from route | `curl -F file=@5mb.pdf` returns 413 with body citing Vercel Hobby cap |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags in commands
- [ ] Feedback latency < 30s per task
- [ ] `nyquist_compliant: true` set in frontmatter after planner finalizes plan IDs

**Approval:** ✅ approved 2026-05-10 — UAT PASS, all 6 success criteria verified end-to-end on prod. See `27-UAT-RESULTS.md` for executive summary and `27-UAT.md` for full evidence. Three cross-module contract bugs caught and patched during UAT (commits 51aeb6c, 0b2bc3e, bf2a21d); SEED-001 planted for deferred proper fix of chunker tokenization.
