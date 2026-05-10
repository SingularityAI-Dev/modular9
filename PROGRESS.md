# Progress

> Last updated: 2026-05-10

## Current Status

Phase 27 (REST API + MCP + Slash Command) is in late stages — 9/10 plans shipped to prod and the deployed routes are being walked through the full UAT matrix per CLAUDE.md verification protocol. Test 1 (full lifecycle SC #1) passed end-to-end with zero orphan chunks confirmed in psql; Test 2 (URL ingest + reindex SC #2) just kicked off. v1.5 critical path remains on-track for Phase 28 (Canvas + Settings UI) once the 27-UAT closes.

## Recently Completed

- **Phase 27 Waves 1–3** — KB REST API surface live on `https://modular9.vercel.app`: schema migration `0010_chunks_document_fk` (cascade delete proven), worker dual-write `publishKBProgress` (PUBLISH + RPUSH + EXPIRE) with documentId thread-through, full plural `/api/knowledge-bases` CRUD + per-document upload/URL/delete/status/reindex + SSE events stream + 13-route auth matrix tests + `list-knowledge-bases`/`get-knowledge-base` MCP tools + `/modular9:knowledge-bases` slash command
- **Phase 27 auth correction (2026-05-09)** — CONTEXT D-07 originally specified `resolveSessionUserId` (session-only) which silently returned 401 to every Bearer request, breaking the MCP tools and slash command at deploy time. Fixed across all 8 KB API route files; structural regression guard added to `auth-matrix.test.ts` so the bug class can't recur (`783f588`)
- **pnpm workspace fix** — converted `package.json` `workspaces` field to `pnpm-workspace.yaml`; eliminated session-long warning; added `.gitignore` patterns for `.claude/worktrees/` and `packages/*/dist/` (`fe65441`, `7be1943`)
- **Phase 26: Document Ingestion Queue + Worker Handler** — UAT 4/4 PASS against deployed env; migration 0009 (kb_documents table), Render worker handler, idempotent retry guard, enqueue API integrated; the foundation Phase 27 builds on

## In Progress

- **Phase 27 UAT (27-10)** — walking through 6 success-criteria tests against deployed app + Neon prod + Upstash Redis. Test 1 PASS; currently on Test 2

## Up Next

- Finish Test 2–6 of 27-UAT (URL ingest + reindex, auth/sentinel, MCP tools, upload gates, SSE+RPUSH)
- Phase 27 verifier + roadmap close
- **Phase 28: Canvas Integration + Settings UI** — KB node first-class on canvas; Settings → Knowledge Bases CRUD
- **Phase 29: Template + Hardening + Launch** — v1.5 closure
- **Phase 30: `@logic-md/mcp` npm publish** — parallel track

## Notes

- "Phase 32 retry/pin/improve-prompt" referenced in older handovers is **not** an open obligation. Feature shipped under informal `phase-32` commit prefix (`1926bd3`, `e952f97`, `7195401`); improve-prompt model fix shipped as `31a6b7c`. The `.planning/phases/32-design-systems-skill-pack/` directory is unrelated work that reused slot 32 later.

## Blocked

- (none)
