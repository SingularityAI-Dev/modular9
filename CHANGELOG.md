# Changelog

> Rolling log of last 20 notable changes. Full history in git.

## [Unreleased] — Phase 28 closed (in code), Phase 29 next

### Added
- **Phase 28 — Canvas Integration + Settings UI** — dedicated `KnowledgeBaseNode` with neutral-grey `bg-muted` badge + Database icon registered in canvas `nodeTypes`; `handleDrop`/`handleAddPlugin` branch on `plugin.id === 'knowledge-base'`; one-line additive worker patch reading `kbConfig.queryOverride?.trim() || nodeInput` (D-06, backwards-compatible)
- **`/settings/knowledge-bases` RSC** — 3-column responsive KB card grid with Create-KB Dialog (POST `/api/knowledge-bases`), per-card Delete AlertDialog with locked cascade-count copy hitting `?confirm=true`, "No knowledge bases yet" empty state, `/settings` nav entry
- **`/settings/knowledge-bases/[id]` detail page** — RSC with auth guard; shadcn Tabs for Upload Files (sequential multipart, 4MB client cap) + Add URL ingest (`JSON.stringify({ url })`); document list with locked status-badge mapping (queued/processing/indexed/failed → Clock/Loader2/CheckCircle2/AlertCircle); SSE consumer hook mirroring `useExecutionStream` (visibility-aware, `Last-Event-ID` resume, 3s staleness); right-side chunk-viewer drawer mirroring `LivePreviewDrawer`; per-doc reindex + delete; inline click-to-edit KB rename via PATCH
- **KB node config panel via NodeToolbar** — KB Select sourced from `GET /api/knowledge-bases`, `topK` + `similarityThreshold` numeric inputs, optional `queryOverride` text area, hidden `contextPosition: 'before'`; persists `kbConfig: KBRetrievalConfig` via `updateNodeData`
- **KB defaults SSOT** — `src/lib/knowledge-base/constants.ts` exports `DEFAULT_KB_TOP_K = 5` + `DEFAULT_KB_SIMILARITY_THRESHOLD = 0.7`; replaces 6 hardcoded `?? 5` / `?? 0.7` literals across config panel + node body (CLAUDE.md SSOT discipline)
- **Chunks API** — `GET /api/knowledge-bases/[id]/documents/[docId]/chunks?limit=N` with `resolveAuthenticatedUserId` IDOR guard returning `{ chunks, total }`
- **Composer KB example chip** — locked prompt `Build me a Q&A workflow that answers from my uploaded PDF` appended to `COMPOSER_EXAMPLES`
- **4 KB empty states** — locked copy across no-KBs (list), no-docs (detail), no-chunks (drawer), no-matching-content (canvas node)
- **Phase 28 verification artifact** — `28-VERIFICATION.md` 9/9 automated must-haves pass; `28-HUMAN-UAT.md` with 12 browser-test items
- **3 backlog seeds (999.5–999.7)** — KB doc-count list/detail divergence; intermittent 503s on RSC prefetches; stale `UAT-Phase26-*` KB cleanup

### Fixed
- **GAP-28-01 — KB plugin Zod validation** — added `"version": "1.0.0"` to plugin.json (`011b836`); follow-up `category: "build"` → `"integrations"` (matches other connector plugins) because Zod advanced past version check and failed enum check next (`f65963d`). Plugin now registered → `/api/plugins` returns 162, KB tile visible in Connectors panel
- **GAP-28-02 — `/settings/*` auth redirects 404'd** — `redirect("/auth/signin")` (404 in prod) → `redirect("/login")` at 3 call sites including pre-existing `settings/page.tsx` bug Phase 28 had propagated (`75533a1`)
- **REQUIREMENTS.md KB-UI-03 contradiction** — rewrote to acknowledge the additive D-06 `queryOverride` worker patch instead of falsely claiming "no worker changes"

## [Phase 27] — 2026-05-10

### Added
- **Phase 27 closed — REST API + MCP + Slash Command + UAT PASS** — 11-route surface, MCP `modular9_list_knowledge_bases` + `modular9_get_knowledge_base`, `/modular9:knowledge-bases` slash command, all 6 SC verified end-to-end on prod (`6bb5036`)
- **Firecrawl credential UX** — provider whitelist + Settings UI + `testConnection` branch (`51aeb6c`)
- **SEED-001 planted** — token-aware chunker with HF tokenizer for nv-embedqa-e5-v5 (`8f9e54d`)

### Fixed
- **URL ingest source_type taxonomy** — explicit `sourceType: 'url'` override + actual URL stored as `source_ref` (was MIME-derived `'md'` so reindex rejected every URL doc); +2 contract-pin tests (`bf2a21d`)
- **Chunker char budget for dense markdown** — `CHUNK_SIZE_CHARS` 2048→1400, `OVERLAP_CHARS` 200→140; embed-side truncation guard at 1800 chars (`0b2bc3e`)
- **D-07 auth-helper miss** — replaced `resolveSessionUserId` (session-only) with `resolveAuthenticatedUserId` across 8 KB routes + structural regression guard (`783f588`)

## [v1.5.0] — 2026-04-22

### Added
- **Phase 26** — `kb-ingest` BullMQ queue, `kb_documents` table, Render worker handler with idempotent retry, SSE progress channel
- **Phase 25** — `embed()` + `embedQuery()` with NVIDIA credentials + 429 retry; transactional `ingestDocument()` with IDOR guard; pdf/docx/markdown/text extractors; migration 0007 vector(1536)→vector(1024)

### Fixed
- **Next.js private-folder collision** — `__uat-composer` → `dev-uat-composer` (`52bdcab`)
- **EOL'd NVIDIA `deepseek-ai/deepseek-r1`** — removed from dropdowns + allowlist; orphan self-heal fires (`1631471`)
