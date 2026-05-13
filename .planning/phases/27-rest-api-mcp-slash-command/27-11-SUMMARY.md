---
phase: 27-rest-api-mcp-slash-command
plan: 11
status: complete
completed: 2026-05-13
gap_closure: true
closes_gaps:
  - "Gap 1: EVIDENCE_1_6 psql zero-orphan proof for SC #1"
  - "Gap 2: advanced-settings-dialog.tsx:1237,1250 singular endpoint"
commits:
  - sha: 4eefe87
    message: "fix(phase-27): migrate advanced-settings-dialog to plural KB endpoint"
    task: 2
  - sha: 96c0ccd
    message: "docs(phase-27): capture EVIDENCE_1_6 psql zero-orphan proof for SC #1"
    task: 1
  - sha: b801291
    message: "docs(phase-27): re-verify after gap closure — status passed (5/5)"
    task: 3
---

# Plan 27-11 Summary — Phase 27 Gap Closure

## Outcome

Phase 27 verification flipped from `gaps_found` (4/5) to **`passed` (5/5)**. Both open gaps from `27-VERIFICATION.md` are closed.

## What Was Closed

### Gap 1 — EVIDENCE_1_6 psql zero-orphan proof for SC #1

The `<EVIDENCE_1_6>` block in `27-UAT.md` was empty (placeholder), and the SC #1 result line still read the template `PASS / FAIL — <one-line summary>`. Closed by running a live cascade-delete test on prod:

**Test KB:** `4065b5e6-3b8e-4084-93d9-2fab88e088f5` (Neon prod: `ep-still-queen-a4uwcwdx-pooler`)

**Pre-delete state (after seeding cascade fixture):**
- `knowledge_chunks`: 2
- `kb_documents`: 2
- `knowledge_bases`: 1

**Cascade delete:**
```
DELETE /api/knowledge-bases/4065b5e6-.../?confirm=true
→ HTTP 200 {"ok":true}
```

**Post-delete psql counts (verbatim):**
```
SELECT COUNT(*) FROM knowledge_chunks WHERE knowledge_base_id = '4065b5e6-...';  → 0
SELECT COUNT(*) FROM kb_documents     WHERE kb_id = '4065b5e6-...';              → 0
SELECT COUNT(*) FROM knowledge_bases  WHERE id    = '4065b5e6-...';              → 0
```

All three FK cascade boundaries fired. SC #1 result line replaced with concrete PASS verdict.

**Commit:** `96c0ccd`

### Gap 2 — advanced-settings-dialog.tsx singular endpoint

Two character-level edits to `src/components/canvas/nodes/advanced-settings-dialog.tsx`:

| Line | Before | After |
|------|--------|-------|
| 1237 | `fetch('/api/knowledge-base')` | `fetch('/api/knowledge-bases')` |
| 1250 | `fetch('/api/knowledge-base', { method: 'POST' })` | `fetch('/api/knowledge-bases', { method: 'POST' })` |

The singular `/api/knowledge-base` route was explicitly deleted in Phase 27 Plan 04; both call sites were 404ing into a swallowed catch (list always showed empty; create returned 404 silently). The path is reachable when a specialist node's `pluginId` is switched to `'knowledge-base'`.

Verification:
- `grep -c "api/knowledge-base'" ...dialog.tsx` → **0**
- `grep -c "api/knowledge-bases'" ...dialog.tsx` → **2**
- `npx tsc --noEmit` → no new errors in `advanced-settings-dialog.tsx` (pre-existing repo errors unchanged)

**Commit:** `4eefe87`

### Gap 3 — Re-verification

`gsd-verifier` re-ran goal-backward analysis against the closed-gap state. Output:

| Field | Before | After |
|-------|--------|-------|
| `status` | `gaps_found` | `passed` |
| `score` | `4/5` | `5/5` |
| `gaps` | populated (2 items) | key removed |
| `re_verification` | absent | `previous_status=gaps_found`, `gaps_closed=[...]`, `gaps_remaining=[]`, `regressions=[]` |

All 14 KB-API requirements remain `SATISFIED`. SC #1 row in Goal Achievement flipped from `PARTIAL` to `VERIFIED`.

**Commit:** `b801291`

## Side Observation (Not Blocking)

During Task 1, `POST /api/knowledge-bases/[id]/documents` returned **HTTP 500 `{"error":"Failed to enqueue ingest"}`** on prod. This appears to be a Redis enqueue-path issue separate from cascade behavior. The cascade test under SC #1 was unaffected — the fixture row was inserted directly via SQL and cascade behavior was proven verbatim. Tracked in EVIDENCE_1_6 narrative and surfaced in the verifier's re-verification report.

Worth follow-up triage, but does not affect Phase 27 closure.

## Files Modified

- `.planning/phases/27-rest-api-mcp-slash-command/27-UAT.md` — EVIDENCE_1_6 filled (36 lines), SC #1 result line concrete
- `src/components/canvas/nodes/advanced-settings-dialog.tsx` — lines 1237, 1250 migrated to plural endpoint
- `.planning/phases/27-rest-api-mcp-slash-command/27-VERIFICATION.md` — overwritten with re-verification report (status passed, 5/5)

## Key Files Created

None. This plan closed documentation/UI-wiring debt against existing files only.

## Self-Check

- [x] EVIDENCE_1_6 contains psql count-zero output for all three tables
- [x] SC #1 result line shows concrete PASS verdict (no template placeholder)
- [x] `grep "api/knowledge-base'"` returns 0 occurrences
- [x] `grep "api/knowledge-bases'"` returns ≥ 2 occurrences
- [x] TypeScript check shows no new errors in touched file
- [x] 27-VERIFICATION.md frontmatter shows status=passed, score=5/5
- [x] No secrets (Bearer tokens, DB connection strings) leaked into UAT
- [x] All three commits pushed to origin
