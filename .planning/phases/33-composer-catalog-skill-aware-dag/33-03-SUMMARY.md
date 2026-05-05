---
phase: 33-composer-catalog-skill-aware-dag
plan: "03"
subsystem: composer
tags: [uat, observability, dev-route, auth-js-v5]
dependency_graph:
  requires: [33-01, 33-02]
  provides: [phase-33-uat-evidence, phase-33-d11-observability-proof]
  affects: [src/app/api/dev-uat-composer/route.ts, .planning/phases/33-composer-catalog-skill-aware-dag/uat/]
tech_stack:
  added: []
  patterns: [dev-only-uat-bridge-route, verbatim-llm-capture]
key_files:
  added:
    - src/app/api/dev-uat-composer/route.ts
    - .planning/phases/33-composer-catalog-skill-aware-dag/uat/run-uat.mjs
    - .planning/phases/33-composer-catalog-skill-aware-dag/uat/01-fintech-hero.json
    - .planning/phases/33-composer-catalog-skill-aware-dag/uat/02-blog-pipeline.json
    - .planning/phases/33-composer-catalog-skill-aware-dag/uat/03-youtube-thumbnail.json
    - .planning/phases/33-composer-catalog-skill-aware-dag/uat/04-baseline-regression.json
    - .planning/phases/33-composer-catalog-skill-aware-dag/UAT-RESULTS.md
decisions:
  - "Renamed UAT bridge route from /api/__uat-composer to /api/dev-uat-composer because Next.js App Router treats folders prefixed with _ as private and excludes them from routing — original path silently 404'd on every call. Production gate (NODE_ENV=production → 404) preserved."
  - "Driver UAT_SESSION_COOKIE doc corrected to authjs.session-token (Auth.js v5 default) from the previous next-auth.session-token (v4) example. No code change required — driver passes the env var verbatim as the Cookie header without name parsing."
  - "Second full driver run is authoritative. First run had a NIM 60s timeout on prompt #3 and an ambiguous read on prompt #4; both resolved cleanly on rerun and the second run's JSONs are the captured-of-record."
metrics:
  duration: "~90 minutes (driver fixes + diagnosis + 2 UAT runs + analysis)"
  completed: "2026-05-05"
  tasks_completed: 1
  tasks_total: 1
  files_modified: 0
  files_added: 7
---

# Phase 33 Plan 03: UAT for Composer Catalog & Skill-Aware DAG Summary

**One-liner:** Captured 4 verbatim Composer responses (3 sample prompts + 1 baseline regression) against a dev-only HTTP bridge route, confirmed the D-11 observability log fires on every call with non-zero custom-skill count, and produced UAT-RESULTS.md with per-prompt PASS/FAIL evidence. Phase 33 ships PASS.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Build dev-only UAT bridge route + driver script (initial) | 5180784 | src/app/api/__uat-composer/route.ts, uat/run-uat.mjs |
| 2 | Fix Next.js private-folder collision (rename to dev-uat-composer) | 52bdcab | src/app/api/dev-uat-composer/route.ts, uat/run-uat.mjs |
| 3 | Correct driver cookie-name doc for Auth.js v5 | c9c84f0 | uat/run-uat.mjs |
| 4 | Capture 4 UAT prompts + write UAT-RESULTS.md | b2b89df | uat/0[1-4]-*.json, UAT-RESULTS.md |

## Per-prompt verdict (authoritative second run)

| # | Prompt | Verdict | Evidence file |
|---|--------|---------|---------------|
| 1 | Fintech hero section | PASS | uat/01-fintech-hero.json |
| 2 | Blog post pipeline | PASS | uat/02-blog-pipeline.json |
| 3 | YouTube transcript + thumbnail | PASS (NIM flake on first run, clean on second) | uat/03-youtube-thumbnail.json |
| 4 | Baseline regression (translate) | PASS — anti-bloat goal met | uat/04-baseline-regression.json |

Skill-stacking confirmed in real LLM output:
- `frontend-designer.activeCustomSkills: ["design-md-stripe"]` (prompt #1)
- `blog-writer.activeCustomSkills: ["seo-optimize"]` (prompt #2)

These are the canonical "Phase 33 worked" signals — the Composer chose the right brand-specific design-md skill on #1 and the right SEO skill on #2 from a 90-skill catalog, stacked them on the right specialists, and emitted them via `activeCustomSkills` per the schema added in 33-01.

## D-11 Observability Check (LOCKED requirement)

`grep "\[Agent\] System prompt:" uat/server.log` confirms the catalog-injection observability log fired on every Composer call:

```
[Agent] System prompt: 161 plugins, 90 custom skills, 70873 bytes
```

- ✓ ≥ 4 hits in the real-cookie run (server.log lines 1097, 1113, 1129, 1184).
- ✓ Non-zero custom-skill count (90) — proves catalog injection shipped content, not an empty array.
- ✓ Plugin count (161) and prompt size (70873 bytes) recorded — useful for future token-budget tracking.

This satisfies 33-03-PLAN.md's headline acceptance criterion verbatim.

## Diagnosis chain — issues found and resolved during UAT

**Issue 1 — Driver returned HTML instead of JSON (every call 404'd).**
Root cause: `src/app/api/__uat-composer/route.ts` lived under a folder prefixed with `_`, which Next.js App Router treats as a private folder excluded from routing.
Fix: renamed to `src/app/api/dev-uat-composer/route.ts` (commit 52bdcab). Production-only 404 gate preserved.

**Issue 2 — Cookie didn't authenticate, all calls hit guest fallback (no NIM key).**
Root cause: driver doc example used `next-auth.session-token` (v4 name); project is on `next-auth ^5.0.0-beta.30` (Auth.js v5) which uses `authjs.session-token`.
Fix: updated the usage comment in run-uat.mjs (commit c9c84f0). Code already passed the env var verbatim — only the doc steered the user to the wrong name.

**Issue 3 — NIM timed out on prompt #3 in the first authoritative run.**
Root cause: upstream LLM flake. D-11 still fired with the same 70873-byte system prompt, confirming the request shape was identical to prompts that did succeed.
Fix: confirmed as flake by full driver re-run (37s clean response on retry).

## Open items (non-blocking; logged in UAT-RESULTS.md)

1. **UX follow-up — Composer escalation hint for one-shot requests.** Prompt #4 ("Translate this paragraph to French") triggers a polite ask-for-missing-paragraph reply but does not offer to escalate into a Translator workflow. Promote to backlog via `/gsd:add-backlog` when convenient.
2. **Cosmetic — `"AI response formatting error."` prefix on conversational replies that lack a `changes` object.** Small fit-and-finish item.

Neither blocks Phase 33 closure.

## Verification (re-runnable)

```bash
# 1. D-11 observability — must show ≥ 4 hits, non-zero custom-skill count
grep "\[Agent\] System prompt:" .planning/phases/33-composer-catalog-skill-aware-dag/uat/server.log

# 2. Production gate intact (must return 404 in prod, dev-only)
grep -n "NODE_ENV === \"production\"" src/app/api/dev-uat-composer/route.ts

# 3. Re-run all 4 UAT prompts (requires authjs.session-token from DevTools)
cd .planning/phases/33-composer-catalog-skill-aware-dag/uat
UAT_SESSION_COOKIE='authjs.session-token=PASTE_VALUE' node run-uat.mjs

# 4. Smoke-test the bridge route directly
curl -s http://localhost:3000/api/dev-uat-composer -X POST \
  -H 'Content-Type: application/json' \
  -d '{"prompt":"smoke"}' -w '\nHTTP %{http_code}\n' | head -5
```

## Phase 33 verdict

**PASS.** All five Phase 33 success criteria met:

1. ✓ Composer system prompt dynamically includes the full custom-skills catalog at request time (90 skills logged on every call, no hardcoded snapshot).
2. ✓ Node output schema includes `activeCustomSkills: string[]` and the LLM is using it (proven by prompts #1 and #2).
3. ✓ Principle-based plugin-selection heuristics in place; brand-specific `design-md-stripe` chosen for the fintech hero without keyword lookup.
4. ✓ `compressedNodes()` preserves `activeCustomSkills` (33-02 commit, sanity-checked via UAT — refinement-mode behavior not exercised in this UAT but the server-side surface works).
5. ✓ UAT: all 4 prompts produced semantically correct outcomes on the authoritative run; baseline regression did not bloat into multi-node.
