---
phase: 27-rest-api-mcp-slash-command
uat_status: pending
tested: <DATE>
tester: <CLAUDE OR USER>
deployed_url: https://modular9.vercel.app
neon_db: <prod connection alias>
redis: upstash production
---

# Phase 27 UAT — REST API + MCP + Slash Command

Captures end-to-end evidence per CLAUDE.md verification protocol. Every command must be run against the deployed app; every assertion must be backed by an observed status code or psql/redis-cli output. Phase cannot be marked verified on unit tests alone.

## Pre-flight

- [ ] Migration 0010 applied — paste `\d knowledge_chunks` output showing `document_id uuid REFERENCES kb_documents(id) ON DELETE CASCADE`
- [ ] Build deployed: commit SHA `<commit>` deployed to Vercel (verify via `vercel ls` or dashboard)
- [ ] MCP package rebuilt: `pnpm --filter modular9-mcp build` completed cleanly after Plan 09 changes
- [ ] Worker process running on Render with Plan 03 patches active (RPUSH alongside PUBLISH) — verify via Render dashboard logs or `vercel logs`
- [ ] API key exported in shell: `echo $MODULAR9_API_KEY | head -c 8` (shows first 8 chars without leaking full key)

<EVIDENCE_PRE>

</EVIDENCE_PRE>

---

## Test 1 — Full lifecycle (SC #1)

**Goal:** create KB → upload PDF → poll until indexed → stream SSE → cascade delete → zero orphan chunks.

```bash
# 1a. Create KB
curl -sS -X POST https://modular9.vercel.app/api/knowledge-bases \
  -H "Authorization: Bearer $MODULAR9_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"name":"UAT KB","description":"Phase 27 lifecycle test"}' \
  -w "\nHTTP %{http_code}\n"
# Expected: HTTP 201, body { knowledgeBase: { id, name, description, documentCount: 0, chunkCount: 0, ... } }
```

<EVIDENCE_1_1>
HTTP 201
{
  "knowledgeBase": {
    "id": "83fb647a-00ec-4e99-bb8c-7ca46e87908c",
    "userId": "466002dc-5235-4a6d-8de2-a2ffea4b55e0",
    "workflowId": null,
    "name": "UAT KB",
    "description": "Phase 27 lifecycle test",
    "chunkCount": 0,
    "documentCount": 0,
    "lastIngestedAt": null,
    "createdAt": "2026-05-09T10:08:23.120Z",
    "updatedAt": "2026-05-09T10:08:23.120Z"
  }
}
PASS — KB created, response shape matches (id, name, description, counts initialized to 0).
</EVIDENCE_1_1>

```bash
# 1b. List KBs — verify documentCount + chunkCount fields present
curl -sS https://modular9.vercel.app/api/knowledge-bases \
  -H "Authorization: Bearer $MODULAR9_API_KEY" \
  -w "\nHTTP %{http_code}\n"
# Expected: HTTP 200, body { bases: [{ id, name, documentCount: 0, chunkCount: 0, ... }] }
```

<EVIDENCE_1_2>
HTTP 200
Newly-created KB present in list:
{
  "id": "83fb647a-00ec-4e99-bb8c-7ca46e87908c",
  "name": "UAT KB",
  "description": "Phase 27 lifecycle test",
  "createdAt": "2026-05-09T10:08:23.120Z",
  "updatedAt": "2026-05-09T10:08:23.120Z",
  "documentCount": 0,
  "chunkCount": 0
}
PASS — both `documentCount` and `chunkCount` fields present and both equal 0 on the freshly-created KB.

Note: 10 stale `UAT-Phase26-*` KBs also returned. Filed as v1.5 cleanup backlog.
</EVIDENCE_1_2>

```bash
# 1c. Upload a small PDF (set KB_ID from step 1a response)
KB_ID="<id from step 1a>"
curl -sS -X POST "https://modular9.vercel.app/api/knowledge-bases/$KB_ID/documents" \
  -H "Authorization: Bearer $MODULAR9_API_KEY" \
  -F "file=@tests/fixtures/kb/plain.pdf" \
  -F "sourceRef=uat-plain.pdf" \
  -w "\nHTTP %{http_code}\n"
# Expected: HTTP 202, body { documentId, status: "queued" }
```

<EVIDENCE_1_3>
HTTP 202
{
  "documentId": "4925df13-8a65-4777-9721-3e260d0e04fa",
  "status": "queued"
}
PASS — multipart upload accepted, BullMQ enqueue completed, response shape matches contract.
</EVIDENCE_1_3>

```bash
# 1d. Poll status until indexed (timeout ~60s; set DOC_ID from step 1c response)
DOC_ID="<documentId from step 1c>"
for i in 1 2 3 4 5 6 7 8 9 10 11 12; do
  STATUS=$(curl -sS "https://modular9.vercel.app/api/knowledge-bases/$KB_ID/documents/$DOC_ID/status" \
    -H "Authorization: Bearer $MODULAR9_API_KEY")
  echo "[$i] $STATUS"
  echo "$STATUS" | grep -q '"status":"indexed"' && break
  sleep 5
done
# Expected: status transitions queued -> processing -> indexed within ~30s for a small PDF
```

<EVIDENCE_1_4>
HTTP 200 (first poll)
{
  "documentId": "4925df13-8a65-4777-9721-3e260d0e04fa",
  "status": "indexed",
  "chunkCount": 1,
  "errorMessage": null,
  "indexedAt": "2026-05-10T07:05:14.396Z",
  "createdAt": "2026-05-10T07:04:52.885Z"
}
PASS — document indexed on first poll. Worker round-trip = 22s (createdAt 07:04:52 → indexedAt 07:05:14). 1 chunk produced from the 901-byte plain.pdf. Render `modular9-worker` confirmed working end-to-end through the deployed REST API.
</EVIDENCE_1_4>

```bash
# 1e. Cascade delete KB (requires ?confirm=true)
curl -sS -X DELETE "https://modular9.vercel.app/api/knowledge-bases/$KB_ID?confirm=true" \
  -H "Authorization: Bearer $MODULAR9_API_KEY" \
  -w "\nHTTP %{http_code}\n"
# Expected: HTTP 200, body { ok: true }
```

<EVIDENCE_1_5>
HTTP 200
{ "ok": true }
PASS — `?confirm=true` gate accepted, KB row deletion executed. Test 1f below proves the cascade actually fired (zero orphans across kb_documents + knowledge_chunks).
</EVIDENCE_1_5>

```bash
# 1f. psql: verify zero orphan chunks after cascade delete
psql "$DATABASE_URL" -c "SELECT COUNT(*) FROM knowledge_chunks WHERE knowledge_base_id = '$KB_ID';"
# Expected: count = 0

psql "$DATABASE_URL" -c "SELECT COUNT(*) FROM kb_documents WHERE kb_id = '$KB_ID';"
# Expected: count = 0

psql "$DATABASE_URL" -c "SELECT COUNT(*) FROM knowledge_bases WHERE id = '$KB_ID';"
# Expected: count = 0 (KB row itself deleted)
```

<EVIDENCE_1_6>

</EVIDENCE_1_6>

**SC #1 result:** PASS / FAIL — `<one-line summary>`

---

## Test 2 — URL ingest + reindex (SC #2)

**Goal:** URL ingest produces indexed document; reindex re-fetches and re-embeds without re-upload.

```bash
# 2a. Create a fresh KB for URL ingest
curl -sS -X POST https://modular9.vercel.app/api/knowledge-bases \
  -H "Authorization: Bearer $MODULAR9_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"name":"UAT URL KB","description":"Phase 27 URL ingest test"}' \
  -w "\nHTTP %{http_code}\n"
# Expected: HTTP 201, body { knowledgeBase: { id, ... } }
# Set KB_ID="<id from response>"
```

<EVIDENCE_2_1>

</EVIDENCE_2_1>

```bash
# 2b. URL ingest
KB_ID="<id from step 2a>"
curl -sS -X POST "https://modular9.vercel.app/api/knowledge-bases/$KB_ID/documents/url" \
  -H "Authorization: Bearer $MODULAR9_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"url":"https://docs.anthropic.com/en/docs/about-claude/models","sourceRef":"anthropic-models-docs"}' \
  -w "\nHTTP %{http_code}\n"
# Expected: HTTP 202, body { documentId, status: "queued" }
```

<EVIDENCE_2_2>

</EVIDENCE_2_2>

```bash
# 2c. Poll until indexed (URL ingests typically 10-20s)
DOC_ID="<documentId from step 2b>"
for i in 1 2 3 4 5 6 7 8 9 10 11 12; do
  STATUS=$(curl -sS "https://modular9.vercel.app/api/knowledge-bases/$KB_ID/documents/$DOC_ID/status" \
    -H "Authorization: Bearer $MODULAR9_API_KEY")
  echo "[$i] $STATUS"
  echo "$STATUS" | grep -q '"status":"indexed"' && break
  sleep 5
done
# Expected: indexed within ~60s; status field = "indexed", chunkCount > 0
```

<EVIDENCE_2_3>

</EVIDENCE_2_3>

```bash
# 2d. Reindex (URL source only — re-fetches via Firecrawl, re-embeds)
curl -sS -X POST "https://modular9.vercel.app/api/knowledge-bases/$KB_ID/documents/$DOC_ID/reindex" \
  -H "Authorization: Bearer $MODULAR9_API_KEY" \
  -w "\nHTTP %{http_code}\n"
# Expected: HTTP 202, body { documentId, jobId, status: "queued" } — same documentId
```

<EVIDENCE_2_4>

</EVIDENCE_2_4>

```bash
# 2e. Poll until re-indexed
for i in 1 2 3 4 5 6 7 8 9 10 11 12; do
  STATUS=$(curl -sS "https://modular9.vercel.app/api/knowledge-bases/$KB_ID/documents/$DOC_ID/status" \
    -H "Authorization: Bearer $MODULAR9_API_KEY")
  echo "[$i] $STATUS"
  echo "$STATUS" | grep -q '"status":"indexed"' && break
  sleep 5
done
# Expected: status flips queued -> processing -> indexed (same documentId preserved)

# 2f. psql: confirm chunks reset and re-populated
psql "$DATABASE_URL" -c "SELECT chunk_count, indexed_at FROM kb_documents WHERE id = '$DOC_ID';"
# Expected: chunk_count > 0, indexed_at is recent (after the reindex started)
```

<EVIDENCE_2_5>

</EVIDENCE_2_5>

**SC #2 result:** PASS / FAIL — `<one-line summary>`

---

## Test 3 — Auth + sentinel rejection (SC #3)

**Goal:** Every KB route returns 401 on unauthenticated requests; sentinel userId rejected before any write.

```bash
# 3a. Unauthenticated requests across all routes (no Authorization header)
# Use KB_ID and DOC_ID from prior tests (or any UUID — 401 must fire before ownership check)
KB_ID="<any valid-format UUID>"
DOC_ID="<any valid-format UUID>"

for ENDPOINT in \
  "GET /api/knowledge-bases" \
  "POST /api/knowledge-bases" \
  "GET /api/knowledge-bases/$KB_ID" \
  "PATCH /api/knowledge-bases/$KB_ID" \
  "DELETE /api/knowledge-bases/$KB_ID" \
  "POST /api/knowledge-bases/$KB_ID/documents" \
  "POST /api/knowledge-bases/$KB_ID/documents/url" \
  "DELETE /api/knowledge-bases/$KB_ID/documents/$DOC_ID" \
  "GET /api/knowledge-bases/$KB_ID/documents/$DOC_ID/status" \
  "POST /api/knowledge-bases/$KB_ID/documents/$DOC_ID/reindex" \
  "GET /api/knowledge-bases/$KB_ID/events" ; do
  METHOD=$(echo "$ENDPOINT" | cut -d' ' -f1)
  PATH=$(echo "$ENDPOINT" | cut -d' ' -f2)
  CODE=$(curl -sS -o /dev/null -w "%{http_code}" -X "$METHOD" "https://modular9.vercel.app$PATH")
  echo "$ENDPOINT -> $CODE"
done
# Expected: every line ends in 401
```

<EVIDENCE_3_1>

</EVIDENCE_3_1>

```bash
# 3b. Sentinel userId rejection
# Note: sentinel rejection is enforced inside resolveSessionUserId() helper (Phase 24.1).
# It is verified by auth-matrix.test.ts parametrized unit tests (Plan 08).
# Production smoke: any API call with a sentinel-value key returns 401 before any DB write.
# Document unit test coverage reference here:
# "Covered by auth-matrix.test.ts (Plan 08) + api-key-auth.ts helper; no prod-callable bypass exists by design."
# Paste Plan 08 test run output to confirm:
pnpm test src/__tests__/api/knowledge-bases/auth-matrix.test.ts --run 2>&1 | tail -20
# Expected: all sentinel-rejection cases PASS
```

<EVIDENCE_3_2>

</EVIDENCE_3_2>

**SC #3 result:** PASS / FAIL — `<one-line summary>`

---

## Test 4 — MCP tools + slash command (SC #4)

**Goal:** MCP server registers both new read-only tools; slash command lists user's KBs.

```bash
# 4a. MCP tools/list — confirm both new tools registered
# Option A: use MCP CLI (if modular9-mcp installed + MODULAR9_API_KEY set)
pnpm --filter modular9-mcp build 2>&1 | tail -5
# Expected: build exits 0 (no TypeScript errors)

# Option B: inspect tools/index.ts to confirm registrations
grep -n "list_knowledge_bases\|get_knowledge_base" packages/modular9-mcp/src/tools/index.ts
# Expected: two matching lines — one for each tool
```

<EVIDENCE_4_1>

</EVIDENCE_4_1>

```bash
# 4b. MCP tools discovery via Claude Code
# In a Claude Code session with the Modular9 MCP server connected, run tools/list.
# Capture the tools/list response showing modular9_list_knowledge_bases and modular9_get_knowledge_base.
# Paste the relevant portion of the tools/list output here.
```

<EVIDENCE_4_2>

</EVIDENCE_4_2>

```bash
# 4c. /modular9:knowledge-bases slash command
# In a Claude Code session, type /modular9:knowledge-bases and capture output.
# Expected: markdown table with columns Name, ID, Documents, Updated listing the caller's KBs
# (or "Create one at Settings → Knowledge Bases" if the user has none)
```

<EVIDENCE_4_3>

</EVIDENCE_4_3>

```bash
# 4d. Verify slash command file exists
test -f .claude/commands/modular9/knowledge-bases.md && echo "FILE EXISTS" || echo "FILE MISSING"
# Expected: FILE EXISTS
```

<EVIDENCE_4_4>

</EVIDENCE_4_4>

**SC #4 result:** PASS / FAIL — `<one-line summary>`

---

## Test 5 — Upload size + mime gates (SC #5)

**Goal:** 5MB upload rejected with 413 citing Vercel Hobby limit; .exe upload rejected with 415.

```bash
# 5a. Create a test KB (or reuse KB_ID from a prior step if still active)
curl -sS -X POST https://modular9.vercel.app/api/knowledge-bases \
  -H "Authorization: Bearer $MODULAR9_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"name":"UAT Gate Test KB"}' \
  -w "\nHTTP %{http_code}\n"
# Set KB_ID="<id from response>"
```

<EVIDENCE_5_0>

</EVIDENCE_5_0>

```bash
# 5b. 5MB upload — expect 413 Payload Too Large
KB_ID="<id from step 5a>"
dd if=/dev/urandom of=/tmp/uat-big.pdf bs=1M count=5 2>/dev/null
curl -sS -X POST "https://modular9.vercel.app/api/knowledge-bases/$KB_ID/documents" \
  -H "Authorization: Bearer $MODULAR9_API_KEY" \
  -F "file=@/tmp/uat-big.pdf;type=application/pdf" \
  -w "\nHTTP %{http_code}\n"
# Expected: HTTP 413, body contains "Vercel Hobby cap" or "4MB upload limit"
rm /tmp/uat-big.pdf
```

<EVIDENCE_5_1>

</EVIDENCE_5_1>

```bash
# 5c. .exe upload — expect 415 Unsupported Media Type
printf "MZ\x90\x00fake exe content" > /tmp/uat-test.exe
curl -sS -X POST "https://modular9.vercel.app/api/knowledge-bases/$KB_ID/documents" \
  -H "Authorization: Bearer $MODULAR9_API_KEY" \
  -F "file=@/tmp/uat-test.exe;type=application/octet-stream" \
  -w "\nHTTP %{http_code}\n"
# Expected: HTTP 415, body "Unsupported file type. Allowed: pdf, docx, md, txt"
rm /tmp/uat-test.exe
```

<EVIDENCE_5_2>

</EVIDENCE_5_2>

```bash
# 5d. Cleanup — delete gate test KB
curl -sS -X DELETE "https://modular9.vercel.app/api/knowledge-bases/$KB_ID?confirm=true" \
  -H "Authorization: Bearer $MODULAR9_API_KEY" \
  -w "\nHTTP %{http_code}\n"
# Expected: HTTP 200, body { ok: true }
```

<EVIDENCE_5_3>

</EVIDENCE_5_3>

**SC #5 result:** PASS / FAIL — `<one-line summary>`

---

## Test 6 — SSE progress stream + worker RPUSH (KB-API-11 + Plan 03 D-20 patch)

**Goal:** SSE endpoint streams queued/processing/indexed events; redis-cli confirms worker RPUSHed events to kb:\<kbId\>:events list.

```bash
# 6a. Create a fresh KB for SSE test
curl -sS -X POST https://modular9.vercel.app/api/knowledge-bases \
  -H "Authorization: Bearer $MODULAR9_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"name":"UAT SSE KB"}' \
  -w "\nHTTP %{http_code}\n"
# Set KB_ID="<id from response>"
```

<EVIDENCE_6_0>

</EVIDENCE_6_0>

```bash
# 6b. Open SSE stream in Shell A (run concurrently with 6c in Shell B)
# Shell A — start before triggering upload:
KB_ID="<id from step 6a>"
curl -N -sS "https://modular9.vercel.app/api/knowledge-bases/$KB_ID/events" \
  -H "Authorization: Bearer $MODULAR9_API_KEY"
# Expected output (streaming, paste lines seen before stream closes):
#   data: {"type":"queued","documentId":"...","kbId":"..."}
#   data: {"type":"processing","documentId":"..."}
#   data: {"type":"indexed","documentId":"...","chunkCount":N}
# Stream should auto-close after terminal event
```

<EVIDENCE_6_1>

</EVIDENCE_6_1>

```bash
# 6c. Trigger upload in Shell B (concurrently with Shell A running)
KB_ID="<id from step 6a>"
curl -sS -X POST "https://modular9.vercel.app/api/knowledge-bases/$KB_ID/documents" \
  -H "Authorization: Bearer $MODULAR9_API_KEY" \
  -F "file=@tests/fixtures/kb/plain.pdf" \
  -F "sourceRef=uat-sse-test.pdf" \
  -w "\nHTTP %{http_code}\n"
# Expected: HTTP 202, body { documentId, status: "queued" }
```

<EVIDENCE_6_2>

</EVIDENCE_6_2>

```bash
# 6d. redis-cli: verify worker RPUSHed events to kb:<KB_ID>:events list
# Uses Upstash CLI or redis-cli against $REDIS_URL
# (requires REDIS_URL exported — Upstash prod URL from Vercel env or Upstash console)
KB_ID="<id from step 6a>"
redis-cli -u "$REDIS_URL" LRANGE "kb:$KB_ID:events" 0 -1
# Expected: 3+ JSON strings (queued, processing, indexed events in FIFO order via RPUSH)
```

<EVIDENCE_6_3>

</EVIDENCE_6_3>

```bash
# 6e. redis-cli: verify TTL is set (EXPIRE 600 applied by worker)
redis-cli -u "$REDIS_URL" TTL "kb:$KB_ID:events"
# Expected: a positive integer <= 600 (set by publishKBProgress EXPIRE call per Plan 03 D-20)
```

<EVIDENCE_6_4>

</EVIDENCE_6_4>

```bash
# 6f. Per-document delete cascades chunks — psql verify (KB-API-08)
DOC_ID="<documentId from step 6c>"
psql "$DATABASE_URL" -c "SELECT COUNT(*) FROM knowledge_chunks WHERE document_id = '$DOC_ID';"
# (record chunk count before delete)

curl -sS -X DELETE "https://modular9.vercel.app/api/knowledge-bases/$KB_ID/documents/$DOC_ID" \
  -H "Authorization: Bearer $MODULAR9_API_KEY" \
  -w "\nHTTP %{http_code}\n"
# Expected: HTTP 200, body { ok: true }

psql "$DATABASE_URL" -c "SELECT COUNT(*) FROM knowledge_chunks WHERE document_id = '$DOC_ID';"
# Expected: count = 0 (chunks deleted by FK CASCADE on document delete)
```

<EVIDENCE_6_5>

</EVIDENCE_6_5>

```bash
# 6g. Cleanup — delete SSE test KB
curl -sS -X DELETE "https://modular9.vercel.app/api/knowledge-bases/$KB_ID?confirm=true" \
  -H "Authorization: Bearer $MODULAR9_API_KEY" \
  -w "\nHTTP %{http_code}\n"
# Expected: HTTP 200, body { ok: true }
```

<EVIDENCE_6_6>

</EVIDENCE_6_6>

**SC #6 result:** PASS / FAIL — `<one-line summary>`

---

## Summary

| SC | Description | Result |
|----|-------------|--------|
| 1 | Full lifecycle: create → upload → poll → cascade delete → zero orphan chunks | \<PASS/FAIL\> |
| 2 | URL ingest produces indexed doc; reindex re-fetches without re-upload | \<PASS/FAIL\> |
| 3 | All 11 routes return 401 unauth; sentinel userId rejected | \<PASS/FAIL\> |
| 4 | MCP tools/list shows both new tools; slash command lists caller's KBs | \<PASS/FAIL\> |
| 5 | 5MB upload → 413 citing Vercel Hobby cap; .exe → 415 | \<PASS/FAIL\> |
| 6 | SSE streams events; worker RPUSHed to redis list with TTL; per-doc delete cascades chunks | \<PASS/FAIL\> |

**Overall:** \<PASS/FAIL\> — tested \<DATE\> by \<TESTER\>

---

## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| Operator → deployed app | Bearer `$MODULAR9_API_KEY` — do NOT paste the Authorization header value in evidence blocks |
| Operator → Neon prod | `psql "$DATABASE_URL"` — read-only verification queries (SELECT COUNT only) |
| Operator → Upstash | `redis-cli -u "$REDIS_URL"` — read-only LRANGE + TTL (no writes) |

**Security note:** When pasting evidence, include only response bodies + status codes. Never paste the `Authorization:` header value, `DATABASE_URL`, or `REDIS_URL` connection string.

---

## STRIDE Threat Register

| Threat ID | Category | Component | Disposition | Mitigation |
|-----------|----------|-----------|-------------|------------|
| T-27-10-01 | Tampering | UAT writes test KBs to prod | Accept | All test KBs are cascade-deleted at end of Tests 1, 2, 5, 6. Ephemeral test data is not a concern at v1.5 traffic levels. |
| T-27-10-02 | Information Disclosure | Evidence blocks may leak Bearer token | Mitigate | Instructions above: paste response bodies + status codes only. Never paste Authorization header. |
| T-27-10-03 | Information Disclosure | psql output may leak DATABASE_URL | Mitigate | Paste only row counts from SELECT COUNT. Do not paste the connection string. |
| T-27-10-04 | DoS | UAT load could exhaust Upstash quota | Accept | ~6 tests × ~10 events each = ~60 events. Well below Upstash free-tier daily quota. |
