---
phase: 27-rest-api-mcp-slash-command
context: handover-mid-uat
paused_at: 2026-05-10
resume_at_test: 2a
---

# Phase 27 UAT — Resume Note

Session paused mid-UAT-walkthrough. Pick up at Test 2a in the next session.

## Where Test 1 Landed

**Test 1 — Full lifecycle (SC #1) → PASS** (all 6 sub-tests verified, evidence captured in `27-UAT.md`):

- `1a` Create KB → HTTP 201, `KB_ID = 83fb647a-00ec-4e99-bb8c-7ca46e87908c`
- `1b` List KBs → HTTP 200, both `documentCount` + `chunkCount` fields present and = 0
- `1c` Upload `tests/fixtures/kb/plain.pdf` → HTTP 202, `DOC_ID = 4925df13-8a65-4777-9721-3e260d0e04fa`
- `1d` Poll status → indexed on first poll (~22s queued→processing→indexed); `chunkCount = 1`
- `1e` Cascade delete with `?confirm=true` → HTTP 200 `{ ok: true }`
- `1f` psql cascade verification → all 4 counts = 0 (chunks_for_deleted_kb, docs_for_deleted_kb, kb_row_present, chunks_for_deleted_doc)

KB `83fb647a-…` and DOC `4925df13-…` are deleted; do NOT reuse those IDs in Test 2.

## Resume Position — Test 2a

**Test 2 — URL ingest + reindex (SC #2)** has 5 sub-tests (2a → 2e). The full command matrix is already in `27-UAT.md` between the `## Test 2 — URL ingest + reindex (SC #2)` and `## Test 3` headers. EVIDENCE blocks `<EVIDENCE_2_1>` … `<EVIDENCE_2_5>` are empty.

First command to run on resume:

```bash
curl -sS -X POST https://modular9.vercel.app/api/knowledge-bases \
  -H "Authorization: Bearer $MODULAR9_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"name":"UAT URL KB","description":"Phase 27 URL ingest test"}' \
  -w "\nHTTP %{http_code}\n"
```

Expected: HTTP 201 + new `id` for use as `KB_ID` in 2b.

## Pre-flight State (still valid in next session)

- ✓ `MODULAR9_API_KEY` exported in shell (m9_-prefixed, len 67) — issued via `https://modular9.vercel.app/settings/api-keys`
- ✓ Render `modular9-worker` deployed on latest main (post-`fe65441`); `autoDeploy: true` so any subsequent push to main also auto-deploys
- ✓ Vercel production at `https://modular9.vercel.app` (not `app.modular9.dev` — DNS unconfigured)
- ✓ MCP package builds: `pnpm --filter "@modular9/mcp" build` (note: package name is `@modular9/mcp`, not `modular9-mcp`)
- ✓ Migration `0010_chunks_document_fk` applied to Neon prod (verified via `\d knowledge_chunks` in Wave 1)

## Known Pre-condition for Test 2b

Test 2b URL ingest hits Firecrawl via `documents/url/route.ts:54-72`, which:
1. Reads `encryptedCredentials WHERE provider='firecrawl' AND user_id=$userId`
2. Decrypts the API key
3. Calls Firecrawl `/v1/scrape`

**Verify before running 2b** that the Firecrawl provider key is set on prod for the test user (`userId = 466002dc-5235-4a6d-8de2-a2ffea4b55e0`). If absent, 2b returns a clean error and we'll need to add the key via `/settings/credentials` before continuing. To check inline:

```bash
psql "$DATABASE_URL" -c "SELECT provider, created_at FROM encrypted_credentials WHERE user_id = '466002dc-5235-4a6d-8de2-a2ffea4b55e0' AND provider = 'firecrawl';"
```

## Tests 3–6 (still pending)

- **Test 3** — Auth + sentinel rejection (SC #3): 11-route unauth 401 sweep + sentinel-userId rejection unit-test reference
- **Test 4** — MCP tools + slash command (SC #4): `tools/list` against deployed MCP, `/modular9:knowledge-bases` exercise, file-exists check
- **Test 5** — Upload size + mime gates (SC #5): 5MB upload → 413, `.exe` upload → 415, cleanup
- **Test 6** — SSE + worker RPUSH (KB-API-11 + Plan 03 D-20 patch): two-shell SSE stream while uploading, redis-cli LRANGE + TTL, per-doc cascade psql verify

## Recent Diagnostic Wins from This Session (record so they don't get re-discovered)

1. **CONTEXT D-07 was wrong** — Phase 27 originally specified `resolveSessionUserId` (session-only). Replaced across 8 routes with `resolveAuthenticatedUserId`; structural regression guard added in `auth-matrix.test.ts` so the bug class can't recur. Documented in `27-CONTEXT.md` D-07 inline.
2. **`pnpm-workspace.yaml` is now the source of truth** — `package.json` `workspaces` field removed; pnpm 9+ ignored it anyway.
3. **Deployed URL is `https://modular9.vercel.app`**, NOT `https://app.modular9.dev` (DNS unconfigured). UAT skeleton patched.
4. **Stale `UAT-Phase26-*` KBs** — 10 of them in prod from Phase 26 UAT, filed as v1.5 cleanup backlog in `ROADMAP.md`.

## Resume Procedure

In the new session:

1. `cat .planning/phases/27-rest-api-mcp-slash-command/27-UAT-RESUME.md` (this file)
2. `cat .planning/phases/27-rest-api-mcp-slash-command/27-UAT.md | sed -n '/^## Test 2 /,/^## Test 3 /p'` — see Test 2 command matrix
3. Run Test 2a, paste result, walk through 2b–2e
4. Then Tests 3, 4, 5, 6
5. Mark `uat_status: passed` in `27-UAT.md` frontmatter, run `/gsd:execute-phase 27 --gaps-only` if any gaps surfaced, otherwise close phase
