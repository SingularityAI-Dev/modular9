# Phase 29 — Template + Hardening + Launch UAT Evidence

**Verifier:** Rainier Potgieter (with Claude Opus 4.7 driving curl runs via Vercel Automation Bypass)
**Verification window:** Started 2026-05-14 — 48h dogfood TBD on Stage 1 flip
**Deployed prod URL:** https://modular9-git-main-huboneintelligence-2022s-projects.vercel.app
**Bypass token:** Stored in Vercel project settings (Protection Bypass for Automation). Header used: `x-vercel-protection-bypass`.
**Prod commit at EVIDENCE_5 time:** 3056e45 (squash-merge of PR #1)

Evidence labels per CONTEXT.md D-24..D-27.

---

## EVIDENCE_1 — Stage 1 (own-account smoke)

**Maps to:** KB-LAUNCH-06 D-27.1 (own-account smoke), KB-LAUNCH-01 (template Q&A Assistant runs), KB-LAUNCH-02 (template Research with Memory runs)
**T0 timestamp:** `<!-- ISO8601 UTC -->`

### 1a — Flag flipped ON

Vercel env-var change confirmation (commit hash of redeploy or screenshot ref):
`<!-- to be filled -->`

### 1b — Knowledge Q&A Assistant ran end-to-end

- KB created: `<!-- kbId -->`
- Document uploaded: `<!-- doc filename + sourceRef -->`
- Workflow run id: `<!-- runId -->`
- Final answer (paste verbatim): `<!-- ... -->`
- Citation observed: yes / no

### 1c — Research with Memory ran end-to-end

- URL scraped: `<!-- url -->`
- Workflow run id: `<!-- runId -->`
- Specialist output (paste first 3 sentences): `<!-- ... -->`

---

## EVIDENCE_2 — Rate limit 429 verification

**Maps to:** KB-LAUNCH-03

Procedure: fire 21 uploads in <60s with the same user.

- 1st through 20th: HTTP 200 (or 202)
- 21st response: `<!-- paste full body -->`
- 21st `Retry-After` header: `<!-- value -->`
- Body matches D-12 shape: yes / no

---

## EVIDENCE_3 — Observability log verification

**Maps to:** KB-LAUNCH-04

Vercel Observability log search: `event:"kb.retrieve"` during EVIDENCE_1b run.

- Count of log lines for runId from 1b: `<!-- expected 1 (one KB node in template) -->`
- Sample log line (paste): `<!-- ... -->`
- Required fields present (event, ts, userId, kbId, topK, similarityThreshold, chunksReturned, durationMs): yes / no

---

## EVIDENCE_4 — Regression UAT (3 pre-existing templates produce zero KB log hits)

**Maps to:** KB-LAUNCH-05 D-25

For each template, log Vercel Observability `event:"kb.retrieve"` count during the run:

| Template | runId | kb.retrieve count | Expected |
|----------|-------|-------------------|----------|
| support-triage-responder | | | 0 |
| sales-intelligence-daily | | | 0 |
| content-to-publish-pipeline | | | 0 |
| knowledge-qa-assistant (contrast) | | | 1 |

Verifier confirms KB branch fires only for `pluginId === "knowledge-base"`: yes / no

---

## EVIDENCE_5 — Flag-OFF behavior verification

**Maps to:** KB-LAUNCH-06 D-17.1/2/3/4/5/6

Performed BEFORE flipping the flag ON (during pre-flight) on prod commit `3056e45`.
Run at 2026-05-14T17:48:13Z via `curl -H "x-vercel-protection-bypass: <REDACTED>"`.

| Surface | curl/check | Expected | Actual | Status |
|---------|-----------|----------|--------|--------|
| `GET /api/knowledge-bases` | `curl -X GET …/api/knowledge-bases` | 404 | **404** | ✅ |
| `GET /api/knowledge-bases/<id>` | `curl -X GET …/api/knowledge-bases/some-id` | 404 | **404** | ✅ |
| `POST /api/knowledge-bases/<id>/documents` | `curl -X POST …/api/knowledge-bases/some-id/documents` | 404 | **404** | ✅ |
| `POST /api/knowledge-bases/<id>/documents/url` | `curl -X POST …/documents/url` | 404 | **404** | ✅ |
| `DELETE /api/knowledge-bases/<id>/documents/<docId>` | `curl -X DELETE …/documents/doc-x` | 404 | **404** | ✅ |
| `GET /api/knowledge-bases/<id>/documents/<docId>/status` | `curl -X GET …/status` | 404 | **404** | ✅ |
| `POST /api/knowledge-bases/<id>/documents/<docId>/reindex` | `curl -X POST …/reindex` | 404 | **404** | ✅ |
| `GET /api/knowledge-bases/<id>/documents/<docId>/chunks` | `curl -X GET …/chunks` | 404 | **404** | ✅ |
| `GET /api/knowledge-bases/<id>/events` | `curl -X GET …/events` | 404 | **404** | ✅ |
| `GET /settings/knowledge-bases` | `curl -X GET …/settings/knowledge-bases` | 404 | **404** | ✅ |
| `GET /settings/knowledge-bases/<id>` | `curl -X GET …/settings/knowledge-bases/some-id` | 404 | **404** | ✅ |
| `GET /api/plugins` excludes `knowledge-base` | parse JSON, count `id=="knowledge-base"` | 0 | **0/161 plugins** | ✅ |
| `GET /api/templates` excludes both KB templates | parse JSON, count `id in {knowledge-qa-assistant, research-with-memory}` | 0 | **0/20 templates** | ✅ |
| MCP `modular9_list_knowledge_bases` returns isError | run from Claude Desktop with the MCP package using `MODULAR9_API_KEY` | isError: true | **deferred — requires MCP client; code-reviewed PASS in 29-REVIEW.md** | ⏳ |

**Notes:**
- `GET` on the DELETE-only `documents/<docId>` route returns 405 (Method Not Allowed) — Next.js method routing fires before our flag gate. Minor info leak (caller learns "URL exists"). Not a Phase 29 regression — that route only exports DELETE by design. With the correct DELETE method, 404 is returned as expected.
- `/api/plugins` response body has unescaped control characters (likely `\n` in a plugin description) — separate pre-existing bug, parses fine with `strict=False`. Filed for backlog.
- MCP tool flag-gate code was added in plan 29-04 (`packages/modular9-mcp/src/tools/list-knowledge-bases.ts` + `get-knowledge-base.ts`) and code-reviewed PASS. Live MCP smoke is deferred to the manual UAT — running it requires a Claude Desktop session pointed at the prod MCP package with a `MODULAR9_API_KEY`.

---

## EVIDENCE_6 — Stage 3 (global state reached, no signals fired)

**Maps to:** KB-LAUNCH-06 D-27.3

- T0 timestamp: `<!-- from EVIDENCE_1 -->`
- T0 + 48h timestamp: `<!-- compute -->`
- Rollback signals fired during window: none / list
- General-availability declaration timestamp: `<!-- ISO8601 -->`

---

## Rollback events

| Timestamp | Signal | Action taken | Gap-closure plan id |
|-----------|--------|--------------|---------------------|
| _none_ | | | |

---

## Cross-reference: existing prod 500 "Failed to enqueue ingest"

Per CONTEXT.md `<deferred>` — flagged from Phase 27 closure (EVIDENCE_1_6). Watch the 48h window for recurrence:

- Recurrence observed: yes / no
- If yes: log excerpt + recommended Phase 29.1 follow-up: `<!-- ... -->`

---

## Verifier sign-off

All 6 EVIDENCE blocks complete and Phase 29 success criteria met:

- [ ] EVIDENCE_1 captured (smoke)
- [ ] EVIDENCE_2 captured (rate limit)
- [ ] EVIDENCE_3 captured (observability)
- [ ] EVIDENCE_4 captured (regression — 0 hits / 1 hit)
- [x] EVIDENCE_5 captured (flag-OFF) — 13/14 surfaces ✅ pass, MCP deferred to manual; 2026-05-14T17:48Z
- [ ] EVIDENCE_6 captured (global state)
- [ ] No rollback events, OR all rollback events linked to a gap-closure plan

Verifier signature: `<!-- name -->` Date: `<!-- ISO8601 -->`
