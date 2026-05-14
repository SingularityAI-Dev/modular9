---
phase: 29-template-hardening-launch
plan: "04"
subsystem: api
tags: [feature-flags, knowledge-base, security, mcp, plugins, next-js]

requires:
  - phase: 29-01
    provides: isKnowledgeBaseEnabled() helper in src/lib/feature-flags.ts

provides:
  - All 9 KB API routes gated with bare 404 before auth (D-17.1)
  - Both KB settings RSC pages gated with notFound() before auth() (D-17.2)
  - Registry-level loadEnabledPlugins() filter (D-17.3 LOCKED)
  - 3 consumer files (plugins/route.ts, agent.ts, demo-agent.ts) switched to loadEnabledPlugins()
  - MCP tools list_knowledge_bases and get_knowledge_base gated with defensive process.env check (D-17.5)

affects: [29-05, 29-07-uat, mcp-tools, plugin-registry, composer-llm]

tech-stack:
  added: []
  patterns:
    - "Feature flag gate: if (!isKnowledgeBaseEnabled()) return new Response(null, { status: 404 }) — FIRST statement of handler, before auth"
    - "RSC page gate: if (!isKnowledgeBaseEnabled()) notFound() — FIRST statement of default async function, before auth()"
    - "Registry-level filter: loadEnabledPlugins() wraps loadPlugins() — consumers call loadEnabledPlugins() to inherit filter automatically (D-17.3)"
    - "MCP defensive gate: process.env.ENABLE_KNOWLEDGE_BASE !== 'true' directly in handler (MCP package is standalone, no @/lib/feature-flags access)"

key-files:
  created: []
  modified:
    - src/app/api/knowledge-bases/route.ts
    - src/app/api/knowledge-bases/[id]/route.ts
    - src/app/api/knowledge-bases/[id]/documents/route.ts
    - src/app/api/knowledge-bases/[id]/documents/url/route.ts
    - src/app/api/knowledge-bases/[id]/documents/[docId]/route.ts
    - src/app/api/knowledge-bases/[id]/documents/[docId]/status/route.ts
    - src/app/api/knowledge-bases/[id]/documents/[docId]/reindex/route.ts
    - src/app/api/knowledge-bases/[id]/documents/[docId]/chunks/route.ts
    - src/app/api/knowledge-bases/[id]/events/route.ts
    - src/app/(platform)/settings/knowledge-bases/page.tsx
    - src/app/(platform)/settings/knowledge-bases/[id]/page.tsx
    - src/lib/plugins/registry.ts
    - src/app/api/plugins/route.ts
    - src/actions/agent.ts
    - src/actions/demo-agent.ts
    - packages/modular9-mcp/src/tools/list-knowledge-bases.ts
    - packages/modular9-mcp/src/tools/get-knowledge-base.ts
    - vitest.config.ts

key-decisions:
  - "Registry-level filter (D-17.3 LOCKED): loadEnabledPlugins() is the single canonical entry point for plugin consumers; future consumers inherit the filter automatically by calling it instead of loadPlugins()"
  - "vitest.config.ts env.ENABLE_KNOWLEDGE_BASE=true: KB unit tests test auth/validation/handler paths, not flag-OFF state; flag-OFF production verification is UAT curl-based (plan 29-07)"
  - "Bare 404 (new Response(null, { status: 404 })): no JSON body, no error text — indistinguishable from non-existent route per D-17.1 (no information leak about feature existence)"

patterns-established:
  - "Feature flag gate order: (1) flag check → 404, (2) auth → 401, (3) rate-limit → 429, (4) handler logic. This order in every gated KB route."
  - "Registry-level filter pattern: loadEnabledPlugins() wraps loadPlugins() in registry.ts; plugin list consumers never filter at call site"

requirements-completed: [KB-LAUNCH-06]

duration: 18min
completed: "2026-05-14"
---

# Phase 29 Plan 04: KB Surface Feature-Flag Gating Summary

**Feature-flag (ENABLE_KNOWLEDGE_BASE) enforced across all 17 non-template KB surfaces — 9 API routes gated with bare 404, 2 RSC pages with notFound(), registry-level loadEnabledPlugins() filter, and 2 MCP tools with defensive disabled-feature error**

## Performance

- **Duration:** ~18 min
- **Started:** 2026-05-14T12:30:00Z
- **Completed:** 2026-05-14T12:48:00Z
- **Tasks:** 4 (+ 1 deviation fix)
- **Files modified:** 18 (17 plan files + vitest.config.ts deviation)

## Accomplishments

- All 9 KB API route files now return a bare `new Response(null, { status: 404 })` as the absolute FIRST statement of every exported HTTP method — before auth, before rate-limit, before any DB work (12 gate insertions total across GET+POST+PATCH+DELETE+SSE GET)
- Both `/settings/knowledge-bases` RSC pages gated with `notFound()` before `auth()` so flag-OFF users see the standard Next.js 404 UI, not a login redirect
- `loadEnabledPlugins()` added to `registry.ts` as the canonical consumer entry point (D-17.3 LOCKED) — filters `knowledge-base` plugin when flag OFF; 3 known consumers (`api/plugins`, `agent.ts`, `demo-agent.ts`) switched; zero stale `loadPlugins(` calls remain outside `registry.ts`
- Both MCP KB tools (`modular9_list_knowledge_bases`, `modular9_get_knowledge_base`) gated defensively via `process.env.ENABLE_KNOWLEDGE_BASE !== 'true'` before `apiFetch`; tool registration preserved for MCP discovery

## Task Commits

1. **Task 1: Gate all 9 KB API routes** — `e82b883` (feat)
2. **Task 2: Gate 2 KB settings RSC pages** — `a2e45b4` (feat)
3. **Task 3: Registry-level loadEnabledPlugins() + 3 consumers** — `e7bd6de` (feat)
4. **Task 4: MCP tool defensive gates** — `13ee82f` (feat)
5. **Deviation fix: vitest env var** — `9354944` (fix)

## Files Created/Modified

### 9 KB API Route Files (Task 1)
- `src/app/api/knowledge-bases/route.ts` — 2 gates (GET + POST)
- `src/app/api/knowledge-bases/[id]/route.ts` — 3 gates (GET + PATCH + DELETE)
- `src/app/api/knowledge-bases/[id]/documents/route.ts` — 1 gate (POST; flag gate precedes existing checkKBRateLimit)
- `src/app/api/knowledge-bases/[id]/documents/url/route.ts` — 1 gate (POST; flag gate precedes existing checkKBRateLimit)
- `src/app/api/knowledge-bases/[id]/documents/[docId]/route.ts` — 1 gate (DELETE)
- `src/app/api/knowledge-bases/[id]/documents/[docId]/status/route.ts` — 1 gate (GET)
- `src/app/api/knowledge-bases/[id]/documents/[docId]/reindex/route.ts` — 1 gate (POST)
- `src/app/api/knowledge-bases/[id]/documents/[docId]/chunks/route.ts` — 1 gate (GET)
- `src/app/api/knowledge-bases/[id]/events/route.ts` — 1 gate (GET SSE; gate fires before SSE stream is opened)

**Total gate insertions: 12** (≥11 required per plan acceptance criteria)

### 2 KB Settings Pages (Task 2)
- `src/app/(platform)/settings/knowledge-bases/page.tsx` — add `notFound` to next/navigation import, add isKnowledgeBaseEnabled import + gate
- `src/app/(platform)/settings/knowledge-bases/[id]/page.tsx` — add isKnowledgeBaseEnabled import + gate (notFound already imported)

### Registry + 3 Consumers (Task 3)
- `src/lib/plugins/registry.ts` — add `isKnowledgeBaseEnabled` import + `loadEnabledPlugins()` export after `loadPlugins()`
- `src/app/api/plugins/route.ts` — switch import + call site from `loadPlugins` to `loadEnabledPlugins`
- `src/actions/agent.ts` — switch import + call site from `loadPlugins` to `loadEnabledPlugins`
- `src/actions/demo-agent.ts` — switch import + call site from `loadPlugins` to `loadEnabledPlugins`

### 2 MCP Tool Files (Task 4)
- `packages/modular9-mcp/src/tools/list-knowledge-bases.ts` — defensive flag gate before `apiFetch`
- `packages/modular9-mcp/src/tools/get-knowledge-base.ts` — defensive flag gate before `apiFetch`

### Deviation Fix
- `vitest.config.ts` — add `env: { ENABLE_KNOWLEDGE_BASE: 'true' }` so KB unit tests reach handler logic

## Decisions Made

- **loadEnabledPlugins() as canonical entry point (D-17.3 LOCKED):** Rejected the per-call-site filter approach — single wrapper in registry.ts means future consumers inherit the gate automatically. The `.mdx` doc file containing `loadPlugins()` as a code example is not a live call (grep confirms 0 live calls outside registry.ts).
- **vitest ENABLE_KNOWLEDGE_BASE=true:** KB unit tests assert auth, validation, and handler-level behavior. They should not test flag-OFF state in unit tests; that is UAT territory (plan 29-07 curl checks against deployed environment). Setting the env var in vitest.config.ts is the correct separation of concerns.
- **Bare 404 form `new Response(null, { status: 404 })`:** Used throughout (not `NextResponse.json(...)`) per D-17.1 — no body, no JSON, no custom headers, indistinguishable from a non-existent route.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing Critical] Added ENABLE_KNOWLEDGE_BASE=true to vitest.config.ts env**
- **Found during:** Post-Task-4 verification (vitest run)
- **Issue:** 69 KB unit tests failing with 404 because the feature-flag gate fires before handler logic; tests were asserting 401/other status codes that are now unreachable when flag is OFF (the default in test env)
- **Fix:** Added `env: { ENABLE_KNOWLEDGE_BASE: 'true' }` to `vitest.config.ts` test config so all KB tests run with the flag enabled, exercising the actual handler paths. Flag-OFF state is verified via UAT (plan 29-07), not unit tests.
- **Files modified:** `vitest.config.ts`
- **Verification:** Tests went from 69 failed to 5-7 failed (the remaining failures are all pre-existing: token-limit, access-control, SSE flaky — all confirmed pre-existing by running against HEAD before my changes)
- **Committed in:** `9354944`

---

**Total deviations:** 1 auto-fixed (Rule 2 — missing test environment configuration)
**Impact on plan:** Necessary for test suite correctness. No scope creep. The fix aligns with the plan's stated testing strategy (UAT plan 29-07 handles flag-OFF curl verification).

## Issues Encountered

- `@upstash/ratelimit` package was in `package.json` but not installed in this worktree's `node_modules` — ran `pnpm install --frozen-lockfile` to restore (pre-existing wave 1 worktree gap, not caused by this plan)
- awk ordering check showed FAIL for `route.ts` and `[id]/route.ts` — verified false positive (awk script doesn't handle multiple handlers per file correctly; manual grep confirmed correct ordering)

## isKnowledgeBaseEnabled() Call-Site Count Per File

| File | Methods | Gates |
|------|---------|-------|
| `api/knowledge-bases/route.ts` | GET, POST | 2 |
| `api/knowledge-bases/[id]/route.ts` | GET, PATCH, DELETE | 3 |
| `api/knowledge-bases/[id]/documents/route.ts` | POST | 1 |
| `api/knowledge-bases/[id]/documents/url/route.ts` | POST | 1 |
| `api/knowledge-bases/[id]/documents/[docId]/route.ts` | DELETE | 1 |
| `api/knowledge-bases/[id]/documents/[docId]/status/route.ts` | GET | 1 |
| `api/knowledge-bases/[id]/documents/[docId]/reindex/route.ts` | POST | 1 |
| `api/knowledge-bases/[id]/documents/[docId]/chunks/route.ts` | GET | 1 |
| `api/knowledge-bases/[id]/events/route.ts` | GET (SSE) | 1 |
| **Total** | **12 methods** | **12 gates** |

## TypeScript Build Status

- Root `npx tsc --noEmit`: 0 errors in non-test application code
- `packages/modular9-mcp npx tsc --noEmit`: 0 errors (pre-existing `@types/mdx` JSX namespace noise is a global types issue unrelated to this plan)

## Next Phase Readiness

- Plan 29-05 (template registry gating — same wave 2) can proceed independently: it targets `src/lib/templates/index.ts`, disjoint from this plan's files
- Plan 29-07 (UAT) will perform the curl-based flag-OFF/ON verification against deployed environment:
  - `curl -I https://<prod>/api/knowledge-bases` with flag OFF → expect `HTTP/2 404`
  - `curl -I https://<prod>/settings/knowledge-bases` with flag OFF → expect `HTTP/2 404`
  - `curl https://<prod>/api/plugins | jq '.plugins[] | select(.id == "knowledge-base")'` with flag OFF → expect empty
  - Same curls with flag ON → expect 200 (and KB plugin appears)

## Known Stubs

None — all surfaces gated with real feature-flag checks. No placeholder text or hardcoded empty values introduced.

---
*Phase: 29-template-hardening-launch*
*Completed: 2026-05-14*
