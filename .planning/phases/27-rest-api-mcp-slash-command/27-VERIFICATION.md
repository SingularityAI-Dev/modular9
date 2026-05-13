---
phase: 27-rest-api-mcp-slash-command
verified: 2026-05-13T12:00:00Z
status: gaps_found
score: 4/5
overrides_applied: 0
gaps:
  - truth: "Every KB operation is available via authenticated HTTP; routes are free of regressions"
    status: partial
    reason: "SC #1 psql cascade-delete zero-orphan verification (EVIDENCE_1_6) was left empty in 27-UAT.md — psql count-zero evidence for knowledge_chunks and kb_documents was never captured after the KB delete in Test 1. The per-document cascade (Test 6f) was verified, but the full-KB cascade in SC #1 has no direct psql proof. Additionally, advanced-settings-dialog.tsx:1237,1250 still call the deleted singular /api/knowledge-base endpoint (fetch for list and POST for create) — confirmed present in current codebase. The KnowledgeBaseNode from Phase 28 bypasses this dialog for new KB nodes, but the broken code path is live and reachable if a specialist node's plugin selector is set to 'knowledge-base'."
    artifacts:
      - path: ".planning/phases/27-rest-api-mcp-slash-command/27-UAT.md"
        issue: "EVIDENCE_1_6 block is empty — psql SELECT COUNT(*) after cascade DELETE KB was not captured"
      - path: "src/components/canvas/nodes/advanced-settings-dialog.tsx"
        issue: "Lines 1237 and 1250 call fetch('/api/knowledge-base') — the singular route that was explicitly deleted in Phase 27. List fails silently (catch sets []); POST create returns 404."
    missing:
      - "Capture psql zero-orphan count evidence for the SC #1 KB-level cascade delete (knowledge_chunks + kb_documents count = 0 after DELETE /api/knowledge-bases/{id}?confirm=true)"
      - "Fix advanced-settings-dialog.tsx:1237 to call /api/knowledge-bases and :1250 to call /api/knowledge-bases — two character changes. Or formally defer to a specific later phase with an explicit tracking note."
---

# Phase 27: REST API + MCP + Slash Command — Verification Report

**Phase Goal:** Every KB operation — list, create, read, update, delete, file upload, URL ingest, document delete, reindex, status poll, SSE progress — is available via authenticated HTTP. Multipart uploads cap at 4MB (Vercel Hobby limit, documented). Read-only KB visibility is also exposed via the Modular9 MCP server and a new `/modular9:knowledge-bases` slash command. All routes use the shared auth helpers from Phase 24.1 and reject the sentinel userId.
**Verified:** 2026-05-13T12:00:00Z
**Status:** gaps_found
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Full KB lifecycle via curl returns 2xx; cascade leaves zero orphan chunks (SC #1) | PARTIAL | HTTP 201/202/200 evidenced for all curl steps; per-document cascade (Test 6f) has psql proof; SC #1 KB-level psql orphan check (EVIDENCE_1_6) left blank — not captured |
| 2 | URL ingest produces indexed doc; reindex re-fetches without re-upload (SC #2) | VERIFIED | Full UAT chain: HTTP 202 queued → indexed (chunkCount=7); reindex HTTP 202 same documentId; psql shows created_at unchanged, indexed_at advanced, chunks reset to 7; two hot-fixes (0b2bc3e, bf2a21d) deployed and proven |
| 3 | Every KB API route returns 401 unauth; sentinel userId rejected (SC #3) | VERIFIED | All 11 routes return 401 on live prod curl matrix; auth-matrix.test.ts 14/14 covering sentinel rejection; resolveAuthenticatedUserId in all route.ts files confirmed |
| 4 | MCP tools/list shows both new tools; slash command works (SC #4) | VERIFIED | Build confirmed (tsup exits 0); source registration confirmed (tools/index.ts); runtime MCP discovery confirmed live (fresh session, deferred-tools registry returned both tools); tool invocation routed correctly (401 from upstream API — env-side, not Phase 27 wiring gap) |
| 5 | 5MB upload rejected with 413; mime whitelist enforced with 415 (SC #5) | VERIFIED | 5MB upload → HTTP 413 (Vercel platform gate); .exe upload → HTTP 415 with exact D-10 whitelist message; route-level Content-Length pre-check is defense-in-depth (Vercel platform fires first) |

**Score:** 4/5 truths verified (SC #1 has missing psql evidence; plus CR-01 broken UI endpoint)

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `src/app/api/knowledge-bases/route.ts` | GET list + POST create endpoints | VERIFIED | Exists; uses resolveAuthenticatedUserId |
| `src/app/api/knowledge-bases/[id]/route.ts` | GET detail + PATCH update + DELETE with ?confirm=true | VERIFIED | Exists; all methods present |
| `src/app/api/knowledge-bases/[id]/documents/route.ts` | POST multipart upload (4MB cap, mime whitelist) | VERIFIED | Exists; 4MB Content-Length pre-check; ALLOWED_TYPES whitelist; returns {documentId, status:"queued"} |
| `src/app/api/knowledge-bases/[id]/documents/url/route.ts` | POST URL ingest via Firecrawl + SSRF guard | VERIFIED | Exists; isPublicHttpUrl SSRF guard; Firecrawl integration |
| `src/app/api/knowledge-bases/[id]/documents/[docId]/route.ts` | DELETE per-document | VERIFIED | Exists; IDOR check via (id, userId) predicate |
| `src/app/api/knowledge-bases/[id]/documents/[docId]/status/route.ts` | GET status poll | VERIFIED | Exists; returns {documentId, status, chunkCount, errorMessage, indexedAt, createdAt} |
| `src/app/api/knowledge-bases/[id]/documents/[docId]/reindex/route.ts` | POST reindex (URL only) | VERIFIED | Exists; sourceType check; re-fetches + re-embeds same documentId |
| `src/app/api/knowledge-bases/[id]/events/route.ts` | GET SSE progress stream | VERIFIED | Exists; Upstash polling + Redis pub/sub paths; tiered backoff (Phase 28.1 overlay) |
| `packages/modular9-mcp/src/tools/list-knowledge-bases.ts` | MCP list_knowledge_bases tool | VERIFIED | Exists; registered as 'modular9_list_knowledge_bases' |
| `packages/modular9-mcp/src/tools/get-knowledge-base.ts` | MCP get_knowledge_base tool | VERIFIED | Exists; registered as 'modular9_get_knowledge_base' |
| `.claude/commands/modular9/knowledge-bases.md` | /modular9:knowledge-bases slash command | VERIFIED | Exists; invokes modular9_list_knowledge_bases; auth-error fallback documented |
| `src/components/canvas/nodes/advanced-settings-dialog.tsx` | KB fetch calls updated to plural /api/knowledge-bases | STUB | Lines 1237 and 1250 still call /api/knowledge-base (singular, deleted). fetchKnowledgeBases() will 404 silently; handleCreateKB() will 404. |
| `.planning/phases/27-rest-api-mcp-slash-command/27-UAT.md` | Deployed evidence with all EVIDENCE_N_M blocks filled | PARTIAL | EVIDENCE_1_6 block is empty — SC #1 cascade psql zero-orphan count not captured |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| All KB routes | resolveAuthenticatedUserId | import + first-line call | WIRED | Confirmed in route.ts; auth-matrix.test.ts structural guard prevents resolveSessionUserId regression |
| Upload route | enqueueIngest() from Phase 26 | import + call after parse | WIRED | Multipart parse → ALLOWED_TYPES check → enqueueIngest → {documentId, status:"queued"} |
| URL ingest route | Firecrawl connector + isPublicHttpUrl | import + SSRF pre-check | WIRED | isPublicHttpUrl called before Firecrawl fetch; private IP, localhost, AWS metadata all blocked |
| SSE events route | Redis LRANGE (Upstash) / pub/sub (Docker) | buildUpstashPollingStream / buildRedisStream | WIRED | Both paths present; tier selected by REDIS_URL presence |
| Worker publishKBProgress | RPUSH kb:<kbId>:events + EXPIRE 600 | Plan 03 D-20 patch | WIRED | Verified live via redis-cli LRANGE (EVIDENCE_6_3) and TTL (EVIDENCE_6_4) |
| MCP tools | GET /api/knowledge-bases and /api/knowledge-bases/[id] | apiFetch() in tool handler | WIRED | Source registration confirmed; runtime discovery confirmed; live invocation returned 401 from upstream (env-side only) |
| advanced-settings-dialog.tsx:1237 | /api/knowledge-bases (list) | fetch() | NOT_WIRED | Calls deleted singular /api/knowledge-base — will 404 on any canvas with a specialist node whose pluginId is 'knowledge-base' |
| advanced-settings-dialog.tsx:1250 | /api/knowledge-bases (create) | fetch() | NOT_WIRED | Same broken endpoint for create — returns 404 silently |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|---------------|--------|--------------------|--------|
| `GET /api/knowledge-bases/route.ts` | bases | Drizzle SELECT from knowledgeBases WHERE userId | Yes — userId-scoped DB query | FLOWING |
| `GET /api/knowledge-bases/[id]/route.ts` | knowledgeBase + documents | Drizzle SELECT + join on kbDocuments | Yes — joins kb_documents to knowledge_bases | FLOWING |
| `GET /api/knowledge-bases/[id]/events/route.ts` | SSE events | Redis LRANGE (Upstash) or pub/sub (self-host) | Yes — worker RPUSH confirmed via redis-cli | FLOWING |
| `advanced-settings-dialog.tsx` fetchKnowledgeBases | knowledgeBases state | fetch('/api/knowledge-base') | No — deleted endpoint; always falls to catch → setKnowledgeBases([]) | HOLLOW_PROP |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| All KB plural API routes exist | find src/app/api/knowledge-bases -type f | 9 route.ts files found | PASS |
| Singular /api/knowledge-base route is gone | find src/app/api/knowledge-base -type f | No such directory (exit 1) | PASS |
| MCP tool registrations in source | grep 'list_knowledge_bases\|get_knowledge_base' packages/modular9-mcp/src/tools/index.ts | (no output — not in index.ts, but in individual tool files via server.registerTool; UAT 4_1 confirms) | PASS (build verified) |
| Slash command file present | test -f .claude/commands/modular9/knowledge-bases.md | FILE EXISTS | PASS |
| Auth helper on all routes | grep resolveAuthenticatedUserId src/app/api/knowledge-bases/route.ts | Found at lines 16, 21, 47 | PASS |
| Broken singular endpoint in dialog | grep -n "api/knowledge-base'" src/components/canvas/nodes/advanced-settings-dialog.tsx | Lines 1237, 1250 — confirmed broken | FAIL |
| EVIDENCE_1_6 psql orphan check filled | grep -A3 EVIDENCE_1_6 27-UAT.md | Block is empty | FAIL |

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|-------------|-------------|--------|----------|
| KB-API-01 | 27-01, 27-04, 27-10 | GET /api/knowledge-bases with documentCount + chunkCount | SATISFIED | HTTP 200; documentCount+chunkCount fields confirmed in EVIDENCE_1_2 |
| KB-API-02 | 27-01, 27-04, 27-10 | POST /api/knowledge-bases with {name, description?} | SATISFIED | HTTP 201; body shape confirmed in EVIDENCE_1_1 |
| KB-API-03 | 27-01, 27-04, 27-10 | GET /api/knowledge-bases/[id] with document list | SATISFIED | Route exists; IDOR enforced; UAT detail endpoint exercised |
| KB-API-04 | 27-01, 27-04, 27-10 | PATCH /api/knowledge-bases/[id] | SATISFIED | Route exists; resolveAuthenticatedUserId; IDOR check |
| KB-API-05 | 27-01, 27-04, 27-10 | DELETE /api/knowledge-bases/[id] with ?confirm=true; cascade | SATISFIED (psql partial) | HTTP 200 confirmed; per-document cascade psql verified (Test 6f); KB-level cascade psql not captured (EVIDENCE_1_6 empty) |
| KB-API-06 | 27-01, 27-05, 27-10 | Multipart upload 4MB cap + mime whitelist | SATISFIED | HTTP 413 on 5MB (platform gate); HTTP 415 on .exe (route gate with correct message) |
| KB-API-07 | 27-01, 27-05, 27-10 | URL ingest via Firecrawl + SSRF guard | SATISFIED | Full UAT chain verified; two hot-fixes deployed; source_type='url' + real URL stored |
| KB-API-08 | 27-01, 27-06, 27-10 | DELETE /api/knowledge-bases/[id]/documents/[docId] cascade | SATISFIED | HTTP 200; psql post-count=0 for knowledge_chunks via FK CASCADE (EVIDENCE_6_5) |
| KB-API-09 | 27-01, 27-06, 27-10 | Reindex URL source re-fetches + re-embeds | SATISFIED | HTTP 202 same documentId; indexed_at advanced; chunks reset (EVIDENCE_2_4, EVIDENCE_2_5) |
| KB-API-10 | 27-01, 27-06, 27-10 | Status poll returns {documentId, status, chunkCount, ...} | SATISFIED | Exact shape confirmed in EVIDENCE_1_4 and EVIDENCE_2_3 |
| KB-API-11 | 27-01, 27-07, 27-10 | SSE events endpoint streams queued/processing/indexed | SATISFIED | Three terminal events streamed in order; auto-close after indexed (EVIDENCE_6_1) |
| KB-API-12 | 27-01, 27-08, 27-10 | All routes use resolveSessionUserId pattern; 401 unauth; sentinel rejected | SATISFIED | 11/11 routes return 401 on prod; auth-matrix.test.ts 14/14; structural guard against resolveSessionUserId regression |
| KB-API-13 | 27-09, 27-10 | MCP list_knowledge_bases + get_knowledge_base tools | SATISFIED | Source registration + build confirmed; live runtime discovery confirmed (EVIDENCE_4_2) |
| KB-API-14 | 27-09, 27-10 | /modular9:knowledge-bases slash command | SATISFIED | File present; invokes correct tool; live invocation routed end-to-end (EVIDENCE_4_3) |

All 14 KB-API requirement IDs claimed across Phase 27 plans and verified against the codebase. No orphaned requirements.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `advanced-settings-dialog.tsx` | 1237 | `fetch('/api/knowledge-base')` | BLOCKER | fetchKnowledgeBases() gets 404; catch swallows; KB list shows [] for any specialist node with pluginId 'knowledge-base' |
| `advanced-settings-dialog.tsx` | 1250 | `fetch('/api/knowledge-base', { method: 'POST' })` | BLOCKER | handleCreateKB() gets 404; KB creation from this dialog is broken |

**Severity assessment:** These are blockers for the dialog code path. However, Phase 28 introduced `KnowledgeBaseNode` (type `'knowledgeBase'`) which uses `KnowledgeBaseConfigPanel` and bypasses `AdvancedSettingsDialog` entirely for all new KB nodes dropped on canvas. The broken path is reachable only if a specialist-type node has its plugin selector changed to 'knowledge-base' — a legacy/edge path. Phase 28 VERIFICATION.md explicitly flags these lines as "pre-existing debt, not introduced by Phase 28."

### Gaps Summary

**Gap 1 — EVIDENCE_1_6 empty (missing psql zero-orphan proof for SC #1):**

The UAT matrix for Test 1 required psql confirmation that after `DELETE /api/knowledge-bases/{id}?confirm=true`, both `knowledge_chunks WHERE knowledge_base_id = $KB_ID` and `kb_documents WHERE kb_id = $KB_ID` return count = 0. The Test 1 steps 1a-1e were all captured and passed, but EVIDENCE_1_6 (step 1f) was never filled. The SC #1 result line in 27-UAT.md still reads `"PASS / FAIL — <one-line summary>"` (template placeholder). The per-document FK cascade was verified in Test 6f (EVIDENCE_6_5), but the KB-level cascade in SC #1 has no direct proof.

Minimal remediation: run two psql SELECT COUNT(*) queries against the prod DB for any deleted KB ID (a fresh test KB can be created and deleted) and capture the output.

**Gap 2 — advanced-settings-dialog.tsx:1237,1250 call deleted /api/knowledge-base:**

Phase 27 explicitly deleted the singular endpoint (noted in route.ts:5-6 and in the code review). The dialog was not migrated. Phase 28 routed around this by creating a dedicated `KnowledgeBaseNode` type that never opens `AdvancedSettingsDialog`, but the broken code path is live. This is the exact failure mode CLAUDE.md warns about: unit tests (list.test.ts, create.test.ts) import the route handler directly and never exercise the dialog's fetch URL.

The fix is two-line: change `/api/knowledge-base` to `/api/knowledge-bases` on lines 1237 and 1250.

**Relationship to later phases:** Phase 28 is complete and its VERIFICATION.md notes this as pre-existing Phase 27 debt. Phase 29 has no plans yet. Neither phase explicitly owns this fix in their success criteria. It remains an open unclaimed gap.

---

_Verified: 2026-05-13T12:00:00Z_
_Verifier: Claude (gsd-verifier)_
