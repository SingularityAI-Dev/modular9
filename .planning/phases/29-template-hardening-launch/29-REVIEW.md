---
status: issues_found
phase: 29-template-hardening-launch
depth: standard
files_reviewed: 29
findings:
  critical: 5
  warning: 2
  info: 3
total: 10
generated: 2026-05-14
reviewer: gsd-code-reviewer
---

# Phase 29 Code Review

**Scope:** 29 source files at standard depth (Phase 29 KB feature-flag hardening + launch readiness).
**Verdict:** 5 critical regressions identified, all caused by a single stale-base worktree merge (commit `262c5f5` from plan 29-05). Wave-1 source-code changes were silently clobbered. **All 5 restored in commit `9e8ea54`.**

---

## Critical Findings (5)

### CR-01 — KB feature flag guard missing in worker KB branch (REGRESSION) — RESOLVED in 9e8ea54

**File:** `src/workers/execution.worker.ts:594`
**Plan locked to:** 29-01 (consumer list in `feature-flags.ts:14`); committed in `baeacfd`; reverted by `262c5f5`.
**Issue:** When `ENABLE_KNOWLEDGE_BASE=false`, a workflow containing a `knowledge-base` node executed via the BullMQ worker would still call `retrieveKnowledgeContext()`. Bypasses the documented "flag-OFF = feature off everywhere" contract.
**Status:** Restored in `9e8ea54` from `baeacfd`.

### CR-02 — KB feature flag guard missing in inline-executor KB branch (REGRESSION) — RESOLVED in 9e8ea54

**File:** `src/lib/execution/inline-executor.ts:440`
**Plan locked to:** 29-01; committed in `f0b1af0`; reverted by `262c5f5`.
**Issue:** Same as CR-01 but on the Vercel-serverless execution path. Deployment-environment-critical because the inline-executor IS the execution path on Vercel — flag-OFF runs of saved workflows would execute KB retrieval against pgvector + NIM (cost + data-surface implications).
**Status:** Restored in `9e8ea54` from `f0b1af0`.

### CR-03 — `kb.retrieve` observability log missing from retriever (REGRESSION) — RESOLVED in 9e8ea54

**File:** `src/lib/knowledge-base/retriever.ts`
**Plan locked to:** 29-02 (D-20/D-21 LOCKED single-event-name, single finally-block); committed in `4c349ee`; reverted by `262c5f5`.
**Issue:** Plan 29-02's required structured JSON log (`event:"kb.retrieve"`) was absent. Launch UAT acceptance criteria (29-CONTEXT.md:85–86, 29-02-PLAN.md:222) require greppable `event:"kb.retrieve"` log lines per call — would have returned zero hits in Vercel Observability. Operator-facing `docs/knowledge-base.md:118` reference was also broken.
**Status:** Restored in `9e8ea54` from `4c349ee`. `grep -c '"event": "kb.retrieve"' retriever.ts` now returns 2 (success + error paths inside single finally block).

### CR-04 — `checkKBRateLimit('upload')` missing from multipart upload route (REGRESSION) — RESOLVED in 9e8ea54

**File:** `src/app/api/knowledge-bases/[id]/documents/route.ts`
**Plan locked to:** 29-03 (20 uploads/hour); committed in `5852c60`; reverted by `262c5f5`.
**Issue:** Per-user upload rate limit no longer enforced. README.md:60 advertises "20 uploads/hour, 100 ingests/day" — promise was broken. Single authenticated user could exhaust Upstash/Neon ingest concurrency.
**Status:** Restored in `9e8ea54` from `5852c60`. Gate placement: AFTER auth, BEFORE IDOR check and `enqueueIngest`.

### CR-05 — `checkKBRateLimit('url-ingest')` missing from URL-ingest route (REGRESSION) — RESOLVED in 9e8ea54

**File:** `src/app/api/knowledge-bases/[id]/documents/url/route.ts`
**Plan locked to:** 29-03 (100 ingests/day); committed in `0409548`; reverted by `262c5f5`.
**Issue:** Same as CR-04 but worse exposure — each URL ingest also consumes the user's Firecrawl quota. Missing rate-limit weaponized paid scraping spend.
**Status:** Restored in `9e8ea54` from `0409548`.

---

## Warning Findings (2)

### WR-01 — Firecrawl `apiKey` echoed into error response on 4xx upstream

**Files:**
- `src/app/api/knowledge-bases/[id]/documents/url/route.ts:104-109`
- `src/app/api/knowledge-bases/[id]/documents/[docId]/reindex/route.ts:101-107`

**Issue:** `${upstream.slice(0, 200)}` concatenated into the error JSON returned to client. Firecrawl 4xx responses can include the Authorization header value or bearer token in error envelopes when key is malformed. Future-proofing risk: a vendor body change could leak the decrypted API key back to the caller.
**Fix:** Don't pass upstream body through. Map to generic operator message; log details server-side only.
**Status:** Open — defer to Phase 29.1 gap closure unless triggered during UAT.

### WR-02 — Demo agent rate-limit cookie is client-readable / forgeable

**File:** `src/actions/demo-agent.ts:20-40, 152-159`
**Issue:** Rate-limiting enforced solely via the `modular9-demo-builds` cookie. `httpOnly` but unsigned and client-clearable. User can clear cookies in DevTools and get unlimited demo builds against `NVIDIA_DEMO_API_KEY`.
**Fix:** Back the limit with IP-derived Upstash rate-limiting (same helper pattern as `kb-rate-limit.ts`).
**Status:** Open — pre-existing, not Phase 29 scope. Track in backlog.

---

## Info Findings (3)

### IN-01 — `/api/plugins` route anonymous-by-design assumption is implicit

**File:** `src/app/api/plugins/route.ts:22-33`
**Issue:** Route correctly uses `loadEnabledPlugins()` (D-17.3) — KB plugin metadata excluded when flag is OFF. No bug today. But if a future contributor adds a per-user plugin (e.g. for org-scoped plugins on KB-LAUNCH-7), the anonymous-by-design choice could silently leak it.
**Fix:** One-line comment naming the assumption.
**Status:** Open — low-priority guard-rail comment.

### IN-02 — `feature-flags.ts` JSDoc consumer list

**File:** `src/lib/feature-flags.ts:13-21`
**Issue:** "Consumers (locked across Phase 29)" list correctly names worker + inline-executor. After CR-01 and CR-02 were restored, this comment is accurate again.
**Status:** Auto-resolved by `9e8ea54`.

### IN-03 — `retriever.ts:67-77` raw-SQL pgvector query needs safety annotation

**File:** `src/lib/knowledge-base/retriever.ts:67-77`
**Issue:** `embeddingStr` built via `[${queryEmbedding.join(",")}]`. Safe today (`queryEmbedding` is `number[]` from NIM, coerced numerics). But the pattern could be copy-pasted to a string field by future contributor and introduce SQL injection.
**Fix:** One-line comment: `// SAFETY: queryEmbedding is number[] — values are coerced numerics, not user strings. Do NOT copy this raw-interpolation pattern for string fields.`
**Status:** Open — low-priority documentation hardening.

---

## Root-Cause Analysis

Five of the ten findings (CR-01..CR-05) trace to a single regression:

**Commit `262c5f5` (plan 29-05) was created in a worktree whose branch was based on pre-Wave-1 main. The executor agent's `worktree_branch_check` step ran `git reset --soft $EXPECTED_BASE` which moved HEAD but preserved the stale working tree contents. The resulting commit diff was a NET DELETE of Wave-1 source-file changes.**

Same root-cause pattern as commit `bc85b21` (which restored `@upstash/ratelimit` dropped from `package.json` by `262c5f5`'s lockfile clobber).

**Memory hit:** Documented in `~/.claude/projects/-Users-rainierpotgieter-development-modular9/memory/project_gsd_worktree_reflog_recovery.md` — "if wave merge silently 'Already up to date', commits may be orphaned; recover via git reflog". The fix path is identical: restore from the named commits which still exist in the object database.

**Resolution:** Commit `9e8ea54` restored all 5 source files from `baeacfd`, `f0b1af0`, `4c349ee`, `5852c60`, `0409548`.

**Upstream fix recommendation:** The executor agent's `worktree_branch_check` step should NOT use `git reset --soft` when the branch base is stale. It should either:
1. `git reset --hard $EXPECTED_BASE` then re-apply the agent's diff cleanly, OR
2. Fail the worktree with a clear error and let the orchestrator re-spawn from the correct base.

This is a GSD framework bug worth filing.

---

## Files Reviewed (29)

- `docs/knowledge-base.md`
- `packages/modular9-mcp/src/tools/get-knowledge-base.ts`
- `packages/modular9-mcp/src/tools/list-knowledge-bases.ts`
- `README.md`
- `src/actions/agent.ts`
- `src/actions/demo-agent.ts`
- `src/app/(platform)/settings/knowledge-bases/[id]/page.tsx`
- `src/app/(platform)/settings/knowledge-bases/page.tsx`
- `src/app/api/knowledge-bases/[id]/documents/[docId]/chunks/route.ts`
- `src/app/api/knowledge-bases/[id]/documents/[docId]/reindex/route.ts`
- `src/app/api/knowledge-bases/[id]/documents/[docId]/route.ts`
- `src/app/api/knowledge-bases/[id]/documents/[docId]/status/route.ts`
- `src/app/api/knowledge-bases/[id]/documents/route.ts`
- `src/app/api/knowledge-bases/[id]/documents/url/route.ts`
- `src/app/api/knowledge-bases/[id]/events/route.ts`
- `src/app/api/knowledge-bases/[id]/route.ts`
- `src/app/api/knowledge-bases/route.ts`
- `src/app/api/plugins/route.ts`
- `src/app/api/templates/route.ts`
- `src/app/api/workflows/route.ts`
- `src/components/canvas/nodes/knowledge-base-node.tsx`
- `src/lib/execution/inline-executor.ts`
- `src/lib/feature-flags.ts`
- `src/lib/knowledge-base/rate-limit.ts`
- `src/lib/knowledge-base/retriever.ts`
- `src/lib/plugins/registry.ts`
- `src/lib/templates/index.ts`
- `src/workers/execution.worker.ts`
- `vitest.config.ts`
