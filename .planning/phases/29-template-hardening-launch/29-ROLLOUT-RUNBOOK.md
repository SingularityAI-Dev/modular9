# Phase 29 — KB Feature Staged Rollout Runbook

**Owner:** Deploying user (one person, one Vercel team)
**Feature flag:** `ENABLE_KNOWLEDGE_BASE` (server-only env var, set in Vercel Project Settings → Environment Variables)
**Rollout window:** ~48 hours from T0
**Locked decisions:** D-27 (3-stage sequence), D-28 (no per-user allowlist in v1.5)

---

## Pre-flight (before T0)

Confirm Phase 29 plans 01–06 are merged to main and deployed to Vercel preview/prod with `ENABLE_KNOWLEDGE_BASE=false` (or unset — same effect).

Verify the OFF state on prod (with the var unset):

```bash
PROD=https://<your-vercel-prod-url>

# All KB API routes return 404
curl -I "$PROD/api/knowledge-bases"                    # expect HTTP/2 404
curl -I "$PROD/api/knowledge-bases/some-id"            # expect HTTP/2 404
curl -I "$PROD/api/knowledge-bases/some-id/documents"  # expect HTTP/2 404

# Settings pages return 404
curl -I "$PROD/settings/knowledge-bases"               # expect HTTP/2 404
curl -I "$PROD/settings/knowledge-bases/some-id"       # expect HTTP/2 404

# Plugin list excludes knowledge-base
curl -s "$PROD/api/plugins" | jq '.plugins[] | select(.id == "knowledge-base")'  # expect empty
```

Capture all of the above in `29-UAT.md` as EVIDENCE_5 (flag-OFF behavior).

---

## Stage 1 — Own-account smoke (T0)

**Action:** In Vercel dashboard → Project Settings → Environment Variables, add (or set):

```
ENABLE_KNOWLEDGE_BASE = true
```

Apply to all environments (Preview, Production). Trigger a redeploy (push a no-op commit, or click "Redeploy" on the latest production deployment).

**Verify ON state:**

```bash
# KB API now reachable (auth-required, expect 401 not 404)
curl -I "$PROD/api/knowledge-bases"                    # expect HTTP/2 401 (or 200 with auth)
# Settings pages reachable
curl -I "$PROD/settings/knowledge-bases"               # expect HTTP/2 307 (redirect to /login if unauth) or 200
# Plugin list includes knowledge-base
curl -s "$PROD/api/plugins" | jq '.plugins[] | select(.id == "knowledge-base") | .id'  # expect "knowledge-base"
```

**Smoke-run both new templates:**

1. Sign in to prod, load the **Knowledge Q&A Assistant** template, create a new KB, upload a small PDF (1–2 pages), wait for indexing, run the workflow with the question "What is this document about?" — confirm a grounded answer with citations.
2. Load the **Research with Memory** template, point Firecrawl at a public article, run with a chat message — confirm the workflow completes and the specialist reasoning distinguishes new-source vs. memory.

**Smoke-test rate limits (KB-LAUNCH-03):**

Fire 21 rapid uploads with the same user (e.g. 21 copies of a tiny TXT). The 21st must return HTTP 429 with the body:
```json
{ "error": "Rate limit exceeded — 20 uploads per hour", "retryAfterSeconds": <int>, "limit": 20, "used": 20 }
```
and a `Retry-After: <seconds>` header.

**Smoke-test observability (KB-LAUNCH-04):**

Tail Vercel Observability for `event:"kb.retrieve"` during the workflow runs. Confirm exactly one structured log line per KB node execution with all locked fields (`event, ts, userId, kbId, topK, similarityThreshold, chunksReturned, durationMs`).

Record T0 timestamp + all evidence in `29-UAT.md` as EVIDENCE_1.

---

## Stage 2 — 48-hour dogfood window (T0 to T0+48h)

During the 48-hour window, monitor for any of these **rollback signals** (D-27.2):

| Signal | Threshold | How to check |
|--------|-----------|--------------|
| Retrieval errors | > 1 error per 10 retrievals over a 6h sliding window | Vercel logs: `event:"kb.retrieve" errorClass:*` count vs. total `event:"kb.retrieve"` count |
| Ingest failure rate | > 5% over a 6h sliding window | `kb_documents` table: `SELECT count(*) FILTER (WHERE status='failed') * 100.0 / count(*) FROM kb_documents WHERE createdAt > now() - interval '6 hours';` |
| User-reported issue tagged "knowledge-base" | Any | Inbox / GitHub issues / direct message |

**If ANY signal fires → ROLLBACK (see below) and treat as Phase 29 gap-closure (run `/gsd:plan-phase 29 --gaps`).**

Run the regression UAT (D-25) once during the window:
1. With flag ON, load and run each of these 3 pre-existing non-KB templates end-to-end on prod:
   - `support-triage-responder`
   - `sales-intelligence-daily`
   - `content-to-publish-pipeline`
2. While each runs, tail Vercel logs for `event:"kb.retrieve"` — expect **zero hits** for all three.
3. Run the new `knowledge-qa-assistant` template — expect **exactly one** `event:"kb.retrieve"` log line per execution.
4. Capture log excerpts + execution IDs in `29-UAT.md` as EVIDENCE_4.

---

## Stage 3 — Global state (T0 + 48h, no signals fired)

The env var is already global (set in Vercel Project Settings, applied to Production). The "global flip" is purely a state transition — no further config change.

Capture the timestamp in `29-UAT.md` as EVIDENCE_6 (e.g. "T0 + 48h reached at 2026-05-16T08:30:00Z, no rollback signals — KB feature is now generally available").

Update `.planning/STATE.md` to mark Phase 29 complete and `.planning/REQUIREMENTS.md` to mark KB-LAUNCH-01..07 as complete.

---

## Rollback procedure

If at any point a rollback signal fires (or a user-affecting incident is detected):

1. Vercel dashboard → Project Settings → Environment Variables → set `ENABLE_KNOWLEDGE_BASE = false` (or delete the var entirely)
2. Trigger a redeploy (push no-op commit, or click "Redeploy")
3. Verify the flag-OFF state: `curl -I $PROD/api/knowledge-bases` returns 404 within ~1 minute of redeploy
4. Open a Phase 29 gap-closure: `/gsd:plan-phase 29 --gaps` with a CONTEXT note describing which signal fired
5. Document the rollback timestamp + signal in `29-UAT.md` under "Rollback events"

**Rate-limit anomaly (Redis outage)** is NOT a rollback trigger by itself — fail-OPEN behavior per D-13 means the platform stays available; over-limit traffic is bounded by Vercel concurrency. Investigate as a Redis incident, not a KB feature incident.

---

## Cross-references

- Worker disabled-feature error string (PLAN 01): `"Knowledge Base feature is disabled. Contact your administrator or run this workflow with ENABLE_KNOWLEDGE_BASE=true."`
- Log marker for grep (PLAN 01): `KB_FEATURE_DISABLED`
- Observability log event (PLAN 02): `event:"kb.retrieve"`
- Rate-limit body shape (PLAN 03 D-12): `{"error":"Rate limit exceeded — 20 uploads per hour", "retryAfterSeconds":..., "limit":20, "used":20}`
- Existing prod 500 "Failed to enqueue ingest" from Phase 27 closure: cross-reference if it recurs during the 48h window (CONTEXT.md `<deferred>` last bullet)
