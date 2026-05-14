---
phase: 29
slug: template-hardening-launch
status: approved
nyquist_compliant: true
wave_0_complete: true
created: 2026-05-14
approved: 2026-05-14
---

# Phase 29 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | vitest (existing repo standard) — used as a smoke check that nothing regresses |
| **Config file** | `vitest.config.ts` (already present in repo) |
| **Quick run command** | `pnpm vitest run --reporter=dot` (runs the EXISTING suite — no new test files required by this phase) |
| **Full suite command** | `pnpm vitest run && pnpm tsc --noEmit && pnpm lint` |
| **Estimated runtime** | ~60 seconds (quick) / ~180 seconds (full) |

---

## Sampling Rate

- **After every task commit:** Run `pnpm vitest run --reporter=dot` (or `pnpm tsc --noEmit` for type-only changes) — confirms no regression in the existing suite
- **After every plan wave:** Run full suite
- **Before `/gsd-verify-work`:** Full suite must be green AND deployed-URL curl checks must pass (per CLAUDE.md verification protocol)
- **Max feedback latency:** 60 seconds

---

## Per-Task Verification Map

> Each task maps to a requirement and an automated verify command. Phase 29 is grep-and-typecheck heavy because the changes are surgical edits to existing files; no new isolated unit-test surface justifies new spec files (D-26 — automated regression scaffolding deferred to v1.6).

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 29-01-01 | 01 | 1 | KB-LAUNCH-06 | T-29-01-01 | server-only flag helper | grep + typecheck | `test -f src/lib/feature-flags.ts && grep -q "import 'server-only'" src/lib/feature-flags.ts && grep -q "process.env.ENABLE_KNOWLEDGE_BASE === 'true'" src/lib/feature-flags.ts && pnpm tsc --noEmit` | n/a (touches src) | ⬜ pending |
| 29-01-02 | 01 | 1 | KB-LAUNCH-06 | T-29-01-04 | worker fail-fast on flag OFF | grep + typecheck + smoke | `grep -q "isKnowledgeBaseEnabled" src/workers/execution.worker.ts && grep -q "KB_FEATURE_DISABLED" src/workers/execution.worker.ts && pnpm tsc --noEmit && pnpm vitest run --reporter=dot` | n/a (touches src) | ⬜ pending |
| 29-01-03 | 01 | 1 | KB-LAUNCH-06 | T-29-01-04 | inline-executor fail-fast on flag OFF | grep + typecheck + smoke | `grep -q "isKnowledgeBaseEnabled" src/lib/execution/inline-executor.ts && grep -q "KB_FEATURE_DISABLED" src/lib/execution/inline-executor.ts && pnpm tsc --noEmit && pnpm vitest run --reporter=dot` | n/a (touches src) | ⬜ pending |
| 29-02-01 | 02 | 1 | KB-LAUNCH-04 | T-29-02-02 | structured retrieval log via try/finally | grep + typecheck + smoke | `grep -q '"event": "kb.retrieve"' src/lib/knowledge-base/retriever.ts && grep -q "} finally {" src/lib/knowledge-base/retriever.ts && grep -q "errorClass" src/lib/knowledge-base/retriever.ts && pnpm tsc --noEmit && pnpm vitest run --reporter=dot` | n/a (touches src) | ⬜ pending |
| 29-03-01 | 03 | 1 | KB-LAUNCH-03 | T-29-03-01 | rate-limit helper exists | grep + typecheck | `test -f src/lib/knowledge-base/rate-limit.ts && grep -q "checkKBRateLimit" src/lib/knowledge-base/rate-limit.ts && grep -q "Ratelimit.slidingWindow(20" src/lib/knowledge-base/rate-limit.ts && grep -q "Ratelimit.slidingWindow(100" src/lib/knowledge-base/rate-limit.ts && pnpm tsc --noEmit` | n/a (touches src) | ⬜ pending |
| 29-03-02 | 03 | 1 | KB-LAUNCH-03 | T-29-03-04 | upload-route gated | grep + typecheck | `grep -q 'checkKBRateLimit(userId, "upload")' 'src/app/api/knowledge-bases/[id]/documents/route.ts' && pnpm tsc --noEmit && pnpm vitest run --reporter=dot` | n/a (touches src) | ⬜ pending |
| 29-03-03 | 03 | 1 | KB-LAUNCH-03 | T-29-03-04 | url-ingest route gated | grep + typecheck | `grep -q 'checkKBRateLimit(userId, "url-ingest")' 'src/app/api/knowledge-bases/[id]/documents/url/route.ts' && pnpm tsc --noEmit && pnpm vitest run --reporter=dot` | n/a (touches src) | ⬜ pending |
| 29-04-01 | 04 | 2 | KB-LAUNCH-06 | T-29-04-01 | 9 KB API routes gated with bare 404 | grep + typecheck | `for f in src/app/api/knowledge-bases/route.ts 'src/app/api/knowledge-bases/[id]/route.ts' 'src/app/api/knowledge-bases/[id]/documents/route.ts' 'src/app/api/knowledge-bases/[id]/documents/url/route.ts' 'src/app/api/knowledge-bases/[id]/documents/[docId]/route.ts' 'src/app/api/knowledge-bases/[id]/documents/[docId]/status/route.ts' 'src/app/api/knowledge-bases/[id]/documents/[docId]/reindex/route.ts' 'src/app/api/knowledge-bases/[id]/documents/[docId]/chunks/route.ts' 'src/app/api/knowledge-bases/[id]/events/route.ts'; do grep -q "isKnowledgeBaseEnabled" "$f" && grep -q "new Response(null, { status: 404 })" "$f" \|\| { echo "MISS: $f"; exit 1; }; done && pnpm tsc --noEmit` | n/a (touches src) | ⬜ pending |
| 29-04-02 | 04 | 2 | KB-LAUNCH-06 | T-29-04-02 | 2 settings RSC pages gated | grep + typecheck | `grep -q "isKnowledgeBaseEnabled" 'src/app/(platform)/settings/knowledge-bases/page.tsx' && grep -q "isKnowledgeBaseEnabled" 'src/app/(platform)/settings/knowledge-bases/[id]/page.tsx' && pnpm tsc --noEmit` | n/a (touches src) | ⬜ pending |
| 29-04-03 | 04 | 2 | KB-LAUNCH-06 | T-29-04-02 | registry-level filter (loadEnabledPlugins) | grep + typecheck | `grep -q "loadEnabledPlugins" src/lib/plugins/registry.ts && test "$(grep -r 'loadPlugins(' src/ \| grep -v 'registry.ts' \| grep -v '.test.' \| wc -l)" = "0" && pnpm tsc --noEmit` | n/a (touches src) | ⬜ pending |
| 29-04-04 | 04 | 2 | KB-LAUNCH-06 | T-29-04-04 | MCP tools defensive gate | grep + typecheck | `for f in packages/modular9-mcp/src/tools/list-knowledge-bases.ts packages/modular9-mcp/src/tools/get-knowledge-base.ts; do grep -q 'ENABLE_KNOWLEDGE_BASE !== "true"' "$f" && grep -q "isError: true" "$f"; done && (cd packages/modular9-mcp && pnpm tsc --noEmit)` | n/a (touches src) | ⬜ pending |
| 29-05-01 | 05 | 2 | KB-LAUNCH-01, KB-LAUNCH-02, KB-LAUNCH-06 | T-29-05-01 | 2 templates + helper + filter getter | grep + typecheck + smoke | `grep -q "id: 'knowledge-qa-assistant'" src/lib/templates/index.ts && grep -q "id: 'research-with-memory'" src/lib/templates/index.ts && grep -q "function knowledgeBaseNode" src/lib/templates/index.ts && grep -q "export function getEnabledTemplates" src/lib/templates/index.ts && ! grep -E "selectedModel: ['\"]" src/lib/templates/index.ts && pnpm tsc --noEmit && pnpm vitest run --reporter=dot` | n/a (touches src) | ⬜ pending |
| 29-05-02 | 05 | 2 | KB-LAUNCH-06 | T-29-05-01 | both consumers swap to getEnabledTemplates | grep + typecheck | `! grep -q "WORKFLOW_TEMPLATES" src/app/api/templates/route.ts && ! grep -q "WORKFLOW_TEMPLATES" src/app/api/workflows/route.ts && grep -q "getEnabledTemplates()" src/app/api/templates/route.ts && grep -q "getEnabledTemplates()" src/app/api/workflows/route.ts && pnpm tsc --noEmit` | n/a (touches src) | ⬜ pending |
| 29-05-03 | 05 | 2 | KB-LAUNCH-01 | T-29-05-04 | empty-KB banner on canvas node | grep + typecheck | `grep -q "Pick a knowledge base" src/components/canvas/nodes/knowledge-base-node.tsx && grep -q "/settings/knowledge-bases" src/components/canvas/nodes/knowledge-base-node.tsx && pnpm tsc --noEmit && pnpm vitest run --reporter=dot` | n/a (touches src) | ⬜ pending |
| 29-06-01 | 06 | 3 | KB-LAUNCH-07 | T-29-06-02 | docs/knowledge-base.md with 6 locked sections | grep | `test -f docs/knowledge-base.md && for s in "^## Overview" "^## Upload formats" "^## Rate limits" "^## Canvas usage" "^## Templates" "^## Troubleshooting"; do grep -q "$s" docs/knowledge-base.md \|\| { echo "MISS: $s"; exit 1; }; done` | n/a (docs) | ⬜ pending |
| 29-06-02 | 06 | 3 | KB-LAUNCH-07 | T-29-06-02 | README KB section expanded with link | grep | `grep -q "\[docs/knowledge-base.md\](docs/knowledge-base.md)" README.md && grep -q "Knowledge Q&A Assistant" README.md && grep -q "Research with Memory" README.md` | n/a (docs) | ⬜ pending |
| 29-07-01 | 07 | 3 | KB-LAUNCH-06 | T-29-07-02 | rollout runbook scaffolded | grep | `test -f .planning/phases/29-template-hardening-launch/29-ROLLOUT-RUNBOOK.md && grep -q "Stage 1 — Own-account smoke" .planning/phases/29-template-hardening-launch/29-ROLLOUT-RUNBOOK.md && grep -q "Stage 2 — 48-hour dogfood window" .planning/phases/29-template-hardening-launch/29-ROLLOUT-RUNBOOK.md && grep -q "Rollback procedure" .planning/phases/29-template-hardening-launch/29-ROLLOUT-RUNBOOK.md` | n/a (docs) | ⬜ pending |
| 29-07-02 | 07 | 3 | KB-LAUNCH-03..06 | T-29-07-01 | UAT scaffold with all 6 EVIDENCE blocks | grep | `for n in 1 2 3 4 5 6; do grep -q "^## EVIDENCE_$n" .planning/phases/29-template-hardening-launch/29-UAT.md \|\| { echo "MISS EVIDENCE_$n"; exit 1; }; done` | n/a (docs) | ⬜ pending |
| 29-07-03 | 07 | 3 | KB-LAUNCH-03..06 | T-29-07-01 | human verifier fills evidence (manual UAT — D-26 substitute for automated regression) | manual checkpoint | `! grep -q "<!-- to be filled -->" .planning/phases/29-template-hardening-launch/29-UAT.md && test "$(grep -c '\\- \\[x\\]' .planning/phases/29-template-hardening-launch/29-UAT.md)" -ge 7` | n/a (manual) | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Waived (D-26)

> Per the locked user decision in `29-CONTEXT.md`:
>
> **D-26:** "No automated regression test for SC #4 in v1.5 — Vitest worker-mock scaffolding does not exist and is not in scope to build for this phase. Captured as a v1.6 follow-up in `<deferred>`."
>
> Wave 0 is therefore formally **waived** for Phase 29. The 4 originally-scoped Wave 0 spec files (`tests/templates/kb-templates.test.ts`, `tests/api/rate-limit.test.ts`, `tests/lib/feature-flag.test.ts`, `tests/lib/observability.test.ts`) are NOT created in this phase.

**Substitute regression coverage:** PLAN 07 — manual UAT against deployed prod with curl + log-grep evidence captured in `29-UAT.md`. Specifically:

- KB-LAUNCH-03 regression → `29-UAT.md` EVIDENCE_2 (rate-limit 429 capture: 21 uploads in <60s, body matches D-12 shape, Retry-After header present)
- KB-LAUNCH-04 regression → `29-UAT.md` EVIDENCE_3 (Vercel Observability log-grep `event:"kb.retrieve"` during a real run, all required fields present)
- KB-LAUNCH-05 regression (the SC #4 "KB branch isolated to pluginId === knowledge-base" claim) → `29-UAT.md` EVIDENCE_4 (3 pre-existing templates produce 0 kb.retrieve hits each; the 1 contrast KB template produces exactly 1 hit)
- KB-LAUNCH-06 regression → `29-UAT.md` EVIDENCE_5 (every D-17 surface curl-verified to 404 under flag-OFF; same surfaces curl-verified to non-404 under flag-ON)

**Sampling continuity is preserved by:** `pnpm vitest run --reporter=dot` (the existing suite) is run after every task commit and after every wave merge, acting as a smoke check that none of the surgical edits regress an unrelated path. No task in Phase 29 has an automated verify that *requires* a Wave-0-only file to exist; every task uses `grep` + `pnpm tsc --noEmit` + the existing-suite smoke.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Fresh-user template UAT (load + run + cited answer) | KB-LAUNCH-01 | Requires real upload + NIM call against deployed URL | Open preview URL → load "Knowledge Q&A Assistant" → upload sample PDF → run → confirm citation references uploaded content (captured EVIDENCE_1 in 29-UAT.md) |
| 48h dogfood window | KB-LAUNCH-07 | Time-bound rollout, not testable in CI | Document start timestamp; flip global flag only after 48h elapsed with zero P1 incidents (captured EVIDENCE_6) |
| Pre-existing template regression UAT | KB-LAUNCH-05 | Requires running each existing template against live worker (D-26 substitute) | Walk every template in `WORKFLOW_TEMPLATES`; confirm no KB branch fires (grep worker logs for `event:"kb.retrieve"`) (captured EVIDENCE_4) |
| README + `docs/knowledge-base.md` published | KB-LAUNCH-07 | Human review of doc clarity | Read both docs; confirm setup steps are reproducible by a new contributor |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify (grep + typecheck + existing-suite smoke); no task depends on a Wave-0-only file
- [x] Sampling continuity: every task includes a verify; no 3-task gaps without a runnable check
- [x] Wave 0 formally waived per D-26 (manual UAT in PLAN 07 is the regression substitute)
- [x] No watch-mode flags
- [x] Feedback latency < 60s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** approved 2026-05-14 — Wave 0 waived per D-26
