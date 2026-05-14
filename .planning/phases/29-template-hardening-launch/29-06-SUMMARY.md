---
phase: 29-template-hardening-launch
plan: 06
subsystem: docs
tags: [docs, knowledge-base, readme, feature-flags, templates]

# Dependency graph
requires:
  - phase: 29-04
    provides: isKnowledgeBaseEnabled() feature-flag helper
  - phase: 29-05
    provides: "Knowledge Q&A Assistant" and "Research with Memory" templates

provides:
  - docs/knowledge-base.md — canonical end-user setup guide for the KB feature
  - README.md Knowledge Base section expanded to 2-paragraph teaser with link

affects:
  - 29-07 (UAT — verifies docs are accurate against deployed feature behavior)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "docs-only plan: pure Markdown authoring, no code changes"

key-files:
  created:
    - docs/knowledge-base.md
  modified:
    - README.md

key-decisions:
  - "All numeric claims (4 MB, 20/hour, 100/day) verified against CONTEXT.md D-10/D-11/D-12 — no invented values"
  - "Deferred/v1.6+ features (XLSX, OCR, multi-dim embeddings, sharing, re-ranking, BM25) are absent from both files per T-29-06-03 mitigation"
  - "README edit replaces only the 2-line Knowledge Base (RAG) stub — neighboring sections untouched"
  - "README link is relative (docs/knowledge-base.md) — works on GitHub and local Markdown viewers"

# Metrics
duration: ~8min
completed: 2026-05-14
---

# Phase 29 Plan 06: KB Docs + README Teaser Summary

**End-user setup guide (`docs/knowledge-base.md`) and README 2-paragraph teaser for the Knowledge Base feature, referencing both shipped templates by exact name**

## Performance

- **Duration:** ~8 min
- **Completed:** 2026-05-14
- **Tasks:** 2
- **Files modified:** 2

## Accomplishments

- Created `docs/knowledge-base.md` (121 lines) with all 6 locked sections in order: Overview, Upload formats + limits, Rate limits, Canvas usage, Templates, Troubleshooting
- Documented the 4 MB upload cap, PDF/DOCX/MD/TXT support, 20 uploads/hour + 100 ingests/day sliding-window rate limits, and the `ENABLE_KNOWLEDGE_BASE` server-only env-var gate
- Covered both KB templates by exact name (Knowledge Q&A Assistant, Research with Memory) with node-chain descriptions and system-prompt behavior
- Added troubleshooting table with 10 entries covering HTTP 401/404/413/415/429, worker offline, missing NVIDIA credential, and empty-KB errors
- Documented the 3-stage rollout sequence (own-account smoke → 48h dogfood → global) per D-27
- Expanded README `### Knowledge Base (RAG)` from a 1-paragraph stub to a 2-paragraph teaser per D-30, naming both templates in bold, mentioning rate limits + feature flag, and linking `docs/knowledge-base.md`

## Task Commits

1. **Task 1: Create docs/knowledge-base.md** — `f47ccc2`
2. **Task 2: Expand README Knowledge Base section** — `9813800`

## Files Created/Modified

- `docs/knowledge-base.md` — 121 lines; 6 sections (Overview, Upload formats + limits, Rate limits, Canvas usage, Templates, Troubleshooting); feature flag rollout, data tables, observability section
- `README.md` — 3 lines added, 1 removed (net +2) in the Knowledge Base (RAG) block; neighboring sections (Native Connectors + Webhook Bridge, Look-Ahead Filters) unchanged

## Artifact Details

**docs/knowledge-base.md final line count:** 121 lines

**README.md diff stats (Knowledge Base block only):**
- Lines added: 3
- Lines removed: 1
- Net: +2 lines

**README link (byte-exact substring):**
```
[docs/knowledge-base.md](docs/knowledge-base.md)
```

**Deferred feature check:** grep for `xlsx`, `ocr`, `multi-dim`, `sharing`, `versioning`, `citation`, `rerank`, `bm25` across both files — zero matches. No deferred/v1.6+ features referenced.

## Verification Outcomes

```
All automated acceptance criteria passed:
  docs/knowledge-base.md:
    - File exists: PASS
    - Starts with "# Knowledge Base": PASS
    - All 6 ## sections present in correct order: PASS
    - Contains "Knowledge Q&A Assistant": PASS
    - Contains "Research with Memory": PASS
    - Contains "ENABLE_KNOWLEDGE_BASE": PASS
    - Contains "20 document uploads per hour": PASS
    - Contains "100 ingests per day": PASS
    - Contains "4 MB": PASS
    - Line count >= 80 (actual: 121): PASS
    - No deferred feature references: PASS

  README.md:
    - Exactly one "### Knowledge Base" heading: PASS
    - Contains "**Knowledge Q&A Assistant**": PASS
    - Contains "**Research with Memory**": PASS
    - Contains "[docs/knowledge-base.md](docs/knowledge-base.md)": PASS
    - Contains "ENABLE_KNOWLEDGE_BASE": PASS
    - Contains "20 uploads/hour": PASS
    - Contains "100 ingests/day": PASS
    - Contains "NVIDIA NIM": PASS
    - Neighboring sections unchanged: PASS

Cross-task verification:
  - Template names found in both files: PASS (2/2 files for each name)
  - Link target docs/knowledge-base.md exists: PASS
  - Numerical claims consistent across files: PASS
```

## Deviations from Plan

None — plan executed exactly as written.

## Known Stubs

None — both files are complete documentation. No data wiring, no hardcoded empty values.

## Threat Flags

None — docs-only plan, no new network endpoints, auth paths, file access patterns, or schema changes.

---
*Phase: 29-template-hardening-launch*
*Completed: 2026-05-14*
