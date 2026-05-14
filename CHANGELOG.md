# Changelog

> Rolling log of last 20 notable changes. Full history in git.

## [Unreleased] — Phase 29 closed (in code), awaiting flag flip + 48h dogfood

### Added
- **Phase 29 — Template + Hardening + Launch** — 7 plans across 4 waves, squash-merged via PR #1 (`3056e45`). `isKnowledgeBaseEnabled()` server-only feature flag (`src/lib/feature-flags.ts`); worker + inline-executor fail-fast guards with `KB_FEATURE_DISABLED` log marker; bare-404 flag gates on 9 KB API routes + 2 RSC settings pages; `loadEnabledPlugins()` registry-level filter (D-17.3 LOCKED — single canonical entry point) + defensive gates on both MCP KB tools
- **Per-user KB ingest rate limits** — `@upstash/ratelimit@2.0.8` sliding-window helper (`src/lib/knowledge-base/rate-limit.ts`); 20 uploads/hour (`kb:upload:{userId}`) on multipart upload route, 100 ingests/day (`kb:ingest:{userId}`) on both upload + URL-ingest routes; fail-OPEN on Redis error (D-13); canonical 429 body shape `{error, retryAfterSeconds, limit, used}` + `Retry-After` header
- **KB observability** — single structured JSON `event:"kb.retrieve"` log line per `retrieveKnowledgeContext()` invocation; success path emits `{event, ts, userId, kbId, topK, similarityThreshold, chunksReturned, durationMs}`, error path adds `{errorClass, errorMessage}`; try/finally pattern ensures `durationMs` captured even on throw
- **Two KB-grounded discoverable templates** — `knowledge-qa-assistant` (chat → KB → specialist) and `research-with-memory` (chat → Firecrawl → KB → specialist); `knowledgeBaseNode()` helper produces Phase-28-compatible `kbConfig`; `getEnabledTemplates()` filters KB templates when flag is OFF (moved to `src/lib/templates/server.ts` to keep client bundle clean); empty-KB helper banner on canvas `KnowledgeBaseNode`
- **End-user setup guide** — `docs/knowledge-base.md` (121-line operator doc covering overview, upload formats, rate limits, canvas usage, troubleshooting, 3-stage rollout); README "Knowledge Base (RAG)" section expanded to 2-paragraph teaser with both shipped template names + link to the new doc
- **Rollout runbook + UAT ledger** — `29-ROLLOUT-RUNBOOK.md` (3-stage own-account → 48h dogfood → global flip + rollback procedure with D-27.2 signal thresholds); `29-UAT.md` scaffold with grep-friendly EVIDENCE_1..EVIDENCE_6 headings + Phase 27 "Failed to enqueue ingest" 48h watch cross-reference
- **EVIDENCE_5 captured (`84ac14d`)** — prod curl matrix via Vercel Automation Bypass header; 13/14 surfaces pass (9 API routes 404, 2 RSC pages 404, `/api/plugins` filters `knowledge-base` 0/161, `/api/templates` filters both KB templates 0/20); MCP tool curl-verify deferred to manual UAT

### Fixed
- **Server-only RSC boundary (`d209764`)** — `templates/index.ts` had a top-level `isKnowledgeBaseEnabled` import that leaked `server-only` into the client bundle via `template-list.tsx` → 5h of failed prod builds. Split into `templates/server.ts` for the gated getter; index module stays client-safe. Caught only by Vercel Turbopack — `tsc`/`vitest`/`eslint` pass
- **5 Wave-1 source restorations (`bc85b21`, `9e8ea54`)** — Commit `262c5f5` (29-05) was created in a worktree with a stale base; `git reset --soft` preserved the stale tree and turned the resulting commit into a stealth revert of `@upstash/ratelimit` dep + worker KB flag guard + inline-executor KB flag guard + `kb.retrieve` observability log + both rate-limit gates. Caught by `gsd-code-reviewer` in `29-REVIEW.md`. Restored from the original commit SHAs (`baeacfd`, `f0b1af0`, `4c349ee`, `5852c60`, `0409548`) still in the object database
- **TS 5.9.3 JSDoc parse error (`ac2a866`)** — `**` glob patterns in block comments in `feature-flags.ts` parsed as regex syntax (TS1005/TS1161); replaced with plain path text

## [Phase 28] — 2026-05-13

### Added
- **Phase 28 — Canvas Integration + Settings UI** — dedicated `KnowledgeBaseNode` with neutral-grey `bg-muted` badge + Database icon registered in canvas `nodeTypes`; `handleDrop`/`handleAddPlugin` branch on `plugin.id === 'knowledge-base'`; one-line additive worker patch reading `kbConfig.queryOverride?.trim() || nodeInput` (D-06, backwards-compatible)
- **`/settings/knowledge-bases` RSC** — 3-column responsive KB card grid with Create-KB Dialog, per-card Delete AlertDialog with locked cascade-count copy, empty state, `/settings` nav entry
- **`/settings/knowledge-bases/[id]` detail page** — RSC with auth guard; shadcn Tabs (Upload Files + Add URL); document list with locked status-badge mapping; SSE consumer hook mirroring `useExecutionStream`; right-side chunk-viewer drawer; per-doc reindex + delete; inline click-to-edit KB rename via PATCH
- **KB node config panel via NodeToolbar** — KB Select sourced from `GET /api/knowledge-bases`, `topK`/`similarityThreshold` numeric inputs, optional `queryOverride`, hidden `contextPosition: 'before'`; persists `kbConfig: KBRetrievalConfig`
- **KB defaults SSOT** — `src/lib/knowledge-base/constants.ts` exports `DEFAULT_KB_TOP_K = 5` + `DEFAULT_KB_SIMILARITY_THRESHOLD = 0.7`; replaces 6 hardcoded literals
- **Chunks API** — `GET /api/knowledge-bases/[id]/documents/[docId]/chunks?limit=N` with `resolveAuthenticatedUserId` IDOR guard

### Fixed
- **GAP-28-01 — KB plugin Zod validation** — added `"version": "1.0.0"` to plugin.json (`011b836`); follow-up `category: "build"` → `"integrations"` (`f65963d`)
- **GAP-28-02 — `/settings/*` auth redirects 404'd** — `redirect("/auth/signin")` → `redirect("/login")` at 3 call sites (`75533a1`)

## [Phase 27] — 2026-05-10

### Added
- **Phase 27 closed — REST API + MCP + Slash Command + UAT PASS** — 11-route surface, MCP `modular9_list_knowledge_bases` + `modular9_get_knowledge_base`, `/modular9:knowledge-bases` slash command, all 6 SC verified end-to-end on prod (`6bb5036`)

### Fixed
- **URL ingest source_type taxonomy** (`bf2a21d`); **chunker char budget for dense markdown** (`0b2bc3e`); **D-07 auth-helper miss across 8 KB routes** (`783f588`)
