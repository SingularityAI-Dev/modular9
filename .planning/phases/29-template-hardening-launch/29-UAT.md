# Phase 29 — Template + Hardening + Launch UAT Evidence

**Verifier:** _______________
**Verification window:** _______________
**Deployed prod URL:** _______________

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

Performed BEFORE flipping the flag ON (during pre-flight).

| Surface | curl/check | Expected | Actual |
|---------|-----------|----------|--------|
| `GET /api/knowledge-bases` | `curl -I $PROD/api/knowledge-bases` | 404 | |
| `GET /api/knowledge-bases/<id>` | `curl -I $PROD/api/knowledge-bases/x` | 404 | |
| `POST /api/knowledge-bases/<id>/documents` | `curl -I -X POST $PROD/api/knowledge-bases/x/documents` | 404 | |
| `GET /settings/knowledge-bases` | `curl -I $PROD/settings/knowledge-bases` | 404 | |
| `GET /settings/knowledge-bases/<id>` | `curl -I $PROD/settings/knowledge-bases/x` | 404 | |
| `GET /api/plugins` excludes `knowledge-base` | `curl -s $PROD/api/plugins \| jq '.plugins[] \| select(.id=="knowledge-base")'` | empty | |
| `GET /api/templates` excludes both KB templates | `curl -s $PROD/api/templates \| jq '.templates[] \| select(.id=="knowledge-qa-assistant" or .id=="research-with-memory")'` | empty | |
| MCP `modular9_list_knowledge_bases` returns isError | run from Claude Desktop with the MCP package using `MODULAR9_API_KEY` | isError: true | |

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
- [ ] EVIDENCE_5 captured (flag-OFF)
- [ ] EVIDENCE_6 captured (global state)
- [ ] No rollback events, OR all rollback events linked to a gap-closure plan

Verifier signature: `<!-- name -->` Date: `<!-- ISO8601 -->`
