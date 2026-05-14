---
phase: 29
slug: template-hardening-launch
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-05-14
---

# Phase 29 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | vitest (existing repo standard) + Playwright for E2E if present |
| **Config file** | `vitest.config.ts` (verify in Wave 0) |
| **Quick run command** | `pnpm vitest run --reporter=dot` |
| **Full suite command** | `pnpm vitest run && pnpm tsc --noEmit && pnpm lint` |
| **Estimated runtime** | ~60 seconds (quick) / ~180 seconds (full) |

---

## Sampling Rate

- **After every task commit:** Run `pnpm vitest run --reporter=dot` (or `pnpm tsc --noEmit` for type-only changes)
- **After every plan wave:** Run full suite
- **Before `/gsd-verify-work`:** Full suite must be green AND deployed-URL curl checks must pass (per CLAUDE.md verification protocol)
- **Max feedback latency:** 60 seconds

---

## Per-Task Verification Map

> Populated by gsd-planner. Each task must map to a requirement and an automated command (or be flagged manual with reason).

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 29-XX-XX | XX | X | KB-LAUNCH-XX | — | — | — | `{command}` | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `tests/templates/kb-templates.test.ts` — schema + execution sanity for "Knowledge Q&A Assistant" + "Research with Memory" (KB-LAUNCH-01, KB-LAUNCH-02)
- [ ] `tests/api/rate-limit.test.ts` — 429 response shape, per-user counter isolation (KB-LAUNCH-03)
- [ ] `tests/lib/feature-flag.test.ts` — `ENABLE_KNOWLEDGE_BASE=false` ⇒ `notFound()` paths and template filter (KB-LAUNCH-06)
- [ ] `tests/lib/observability.test.ts` — `retrieveKnowledgeContext()` emits structured log line with required fields (KB-LAUNCH-04)
- [ ] Verify `vitest` is installed and configured; if not, install + scaffold config

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Fresh-user template UAT (load + run + cited answer) | KB-LAUNCH-01 | Requires real upload + NIM call against deployed URL | Open preview URL → load "Knowledge Q&A Assistant" → upload sample PDF → run → confirm citation references uploaded content |
| 48h dogfood window | KB-LAUNCH-07 | Time-bound rollout, not testable in CI | Document start timestamp; flip global flag only after 48h elapsed with zero P1 incidents |
| Pre-existing template regression UAT | KB-LAUNCH-05 | Requires running each existing template against live worker | Walk every template in `WORKFLOW_TEMPLATES`; confirm no KB branch fires (grep worker logs for `pluginId === "knowledge-base"`) |
| README + `docs/knowledge-base.md` published | KB-LAUNCH-07 | Human review of doc clarity | Read both docs; confirm setup steps are reproducible by a new contributor |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 60s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
