# Phase 28: Canvas Integration + Settings UI - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in 28-CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-05-11
**Phase:** 28-canvas-integration-settings-ui
**Areas discussed:** KB node visuals + config fields, Settings UI surface, SSE status badges, Chunk viewer + data fetching

---

## Pre-discussion findings (surfaced to user before gray-area selection)

- KB API contract is fully locked by Phase 27 (D-01..D-28). Phase 28 is purely client-side except one tiny worker patch.
- `KBRetrievalConfig` already exists at `src/lib/knowledge-base/retriever.ts:19–24` with **4 fields** including `contextPosition: "before" | "after" | "replace"` — but the ROADMAP Phase 28 SC #2 only names 3 fields + query-override. Direct contradiction.
- `src/plugins/knowledge-base/plugin.json` has `color: "#06b6d4"` (cyan) but ROADMAP SC #2 says "**neutral grey badge**". Direct contradiction.
- `gsd-tools init phase-op 28` returned `phase_found: false` despite Phase 28 being in ROADMAP — parser appears to require an existing phase directory. Worked around by manually extracting phase metadata; `write_context` creates the directory.

## Self-correction during discussion

The discussion flagged that "no worker changes ship in this phase" (ROADMAP line 262) was inconsistent with a working `queryOverride` field — the worker reads `nodeInput`, not anything called `queryOverride`. Surfaced this contradiction to the user before locking, who chose the additive 1-line patch.

---

## Area 1 — KB node visuals + config fields

### Q1.1: Node type wiring

| Option | Description | Selected |
|--------|-------------|----------|
| New node type 'knowledgeBase' | Register separately in canvas-shell nodeTypes; handleDrop branches on pluginId | ✓ |
| Branch inside specialist-node.tsx | Same type, early-return KB sub-rendering | |
| Shared 'connector' node type | One ConnectorNode for KB + existing connectors | |

**User's choice:** New node type 'knowledgeBase' (Recommended). Locks D-01.

### Q1.2: Badge color resolution (cyan vs neutral grey conflict)

| Option | Description | Selected |
|--------|-------------|----------|
| Override at render time — use bg-muted | KnowledgeBaseNode ignores plugin.color, uses OKLCH --muted | ✓ |
| Change plugin.json color to grey | Update manifest source | |
| Add badgeColor override field | Per-node theming | |

**User's choice:** Render-time bg-muted override (Recommended). Locks D-02. Plugin.json color stays cyan as manifest SSOT.

### Q1.3: contextPosition field exposure

| Option | Description | Selected |
|--------|-------------|----------|
| Hide — auto-set to 'before' | Matches ROADMAP spec; defer surface | ✓ |
| Expose as Select | Before / After / Replace dropdown | |
| Expose under Advanced collapsible | Hidden behind expandable section | |

**User's choice:** Hide — auto-set to 'before' (Recommended). Locks D-04.

### Q1.4: query-override semantics

| Option | Description | Selected |
|--------|-------------|----------|
| Static text — verbatim if non-empty | Replaces nodeInput when set, falls back when empty | ✓ |
| Template with {{input}} substitution | Templated query | |
| Input-port reference | Pick a parent node | |

**User's choice:** Static text (Recommended). Locks D-05.

### Q1.5: Worker constraint vs query-override (follow-up after Claude flagged contradiction)

| Option | Description | Selected |
|--------|-------------|----------|
| Tiny additive worker patch — read kbConfig.queryOverride | Extend type + 1-line read in execution.worker.ts | ✓ |
| UI-only — disabled at runtime, surfaced via new preview endpoint | Adds new API route | |
| Defer query-override — cut from Phase 28 | Drop the field | |

**User's choice:** Tiny additive worker patch (Recommended). Locks D-06. Worker patch logged as a Phase 28 deliverable.

---

## Area 2 — Settings UI surface

### Q2.1: KB list page layout

| Option | Description | Selected |
|--------|-------------|----------|
| Card grid — 3-column responsive | Cards w/ counts + actions | ✓ |
| Table — sortable columns | /settings/api-keys style | |
| List rows with click-through | Compact rows + hover delete | |

**User's choice:** Card grid (Recommended). Locks D-07.

### Q2.2: Detail page upload area structure

| Option | Description | Selected |
|--------|-------------|----------|
| Tabs: 'Upload Files' \| 'Add URL' | Two panels under shadcn Tabs | ✓ |
| Combined pane — drop zone + URL input below | Both visible simultaneously | |
| Side-by-side cards | Equal-width cards | |

**User's choice:** Tabs (Recommended). Locks D-08.

### Q2.3: KB delete confirmation pattern

| Option | Description | Selected |
|--------|-------------|----------|
| Confirm dialog showing cascade counts | AlertDialog w/ N docs + M chunks | ✓ |
| Type-to-confirm KB name | GitHub-style heavy gate | |
| Two-step archive → permanent delete | Requires schema change | |

**User's choice:** Confirm dialog w/ cascade counts (Recommended). Locks D-09.

### Q2.4: Empty-state pattern (4 cases)

| Option | Description | Selected |
|--------|-------------|----------|
| Icon + heading + helper + primary CTA | Friendly, action-oriented, inline copy | ✓ |
| Minimal — single muted line | Just text | |
| Illustrated empty states | Custom SVGs | |

**User's choice:** Icon + heading + helper + CTA (Recommended). Locks D-11. Copy templates locked in `<specifics>` of CONTEXT.md.

### Q2.5: Continue or move on?

| Option | Description | Selected |
|--------|-------------|----------|
| More questions — nav placement + doc delete pattern | Cover remaining sub-items interactively | |
| Next area — SSE status badges | Defer nav + doc delete to Claude's Discretion | ✓ |

**User's choice:** Next area — defer to Claude's Discretion. Logged as D-10 + D-12 (both Claude's Discretion).

---

## Area 3 — SSE status badges

### Q3.1: SSE consumption pattern

| Option | Description | Selected |
|--------|-------------|----------|
| Single page-level EventSource → React state map | One connection per page | ✓ |
| Per-row EventSources | N connections per page | |
| Reuse useExecutionStream hook generalized | Refactor into shared useResourceStream | |

**User's choice:** Single page-level EventSource (Recommended). Locks D-13. Hook extraction left as Claude's Discretion in D-14.

### Q3.2: Reconnect strategy

| Option | Description | Selected |
|--------|-------------|----------|
| Mirror useExecutionStream pattern | Visibility-aware + Last-Event-ID resume | ✓ |
| Simple exponential backoff retry | 1s → 2s → 4s ... 30s | |
| No automatic reconnect | User refreshes | |

**User's choice:** Mirror useExecutionStream (Recommended). Locks D-14.

### Q3.3: Badge visual

| Option | Description | Selected |
|--------|-------------|----------|
| Color-coded shadcn Badge w/ icon + label | Per-status variant + lucide icon | ✓ |
| Dot indicator + label | 4–6px colored dot | |
| Filled pill, color-only | No icon | |

**User's choice:** shadcn Badge w/ icon + label (Recommended). Locks D-16. Visual mapping table in CONTEXT.md `<specifics>`.

### Q3.4: Initial state seeding

| Option | Description | Selected |
|--------|-------------|----------|
| Initial from kb_documents.status (server render) + SSE deltas | Server seeds, SSE updates | ✓ |
| Initial = 'unknown' until first SSE event | Wait for stream | |
| Per-row polling of /status endpoint as fallback | Belt-and-suspenders | |

**User's choice:** Server-render seed + SSE deltas (Recommended). Locks D-15.

### Q3.5: Continue or move on?

| Option | Description | Selected |
|--------|-------------|----------|
| More questions about Area 3 | Error payload shape, retry affordance, auto-close | |
| Next area — Chunk viewer + data fetching | Move on; remaining items become Claude's Discretion | ✓ |

**User's choice:** Next area. Logged as D-17 (Claude's Discretion: failed-status retry affordance, stream auto-close).

---

## Area 4 — Chunk viewer + data fetching strategy

### Q4.1: Chunk viewer container

| Option | Description | Selected |
|--------|-------------|----------|
| Right-side drawer (LivePreviewDrawer pattern) | Slide-in from right | ✓ |
| Modal Dialog (full-screen on mobile) | Standard shadcn Dialog | |
| Inline row expansion | Row grows to show chunks below | |

**User's choice:** Right-side drawer (Recommended). Locks D-18.

### Q4.2: Per-chunk metadata

| Option | Description | Selected |
|--------|-------------|----------|
| Text excerpt + sourceRef + position | 200-char preview, expand on click | ✓ |
| + character span offsets | Power-user debugging | |
| Text excerpt only — click for full JSON | Minimal viewer | |

**User's choice:** Text excerpt + sourceRef + position (Recommended). Locks D-19.

### Q4.3: Data fetching pattern

| Option | Description | Selected |
|--------|-------------|----------|
| RSC server fetch + client mutations only | Next.js 15 default + router.refresh() | ✓ |
| Client-side fetch w/ SWR | Add SWR dependency | |
| Client-side fetch w/ TanStack Query | Add react-query | |

**User's choice:** RSC + client mutations (Recommended). Locks D-21. No new query libs.

### Q4.4: SSE-driven status state container

| Option | Description | Selected |
|--------|-------------|----------|
| Local React useState in client subtree | Scoped to detail page | ✓ |
| New Zustand slice (canvas store or kb store) | Global state | |
| RSC cache + tag-based revalidation | revalidateTag on each SSE event | |

**User's choice:** Local useState (Recommended). Locks D-15 (status map location).

### Q4.5: Ready for context?

| Option | Description | Selected |
|--------|-------------|----------|
| Ready for context | Write CONTEXT.md now | ✓ |
| Explore more gray areas | URL ingest UI handling, multi-file upload concurrency, plugin sidebar entry | |

**User's choice:** Ready for context. Multi-file upload concurrency captured as D-23 (Claude's Discretion: sequential default).

---

## Claude's Discretion (consolidated)

Areas where the user explicitly deferred or which were never asked but need a default:

- KB node body content (name, doc count, summary)
- Node visual port positions + status-indicator placement on `KnowledgeBaseNode`
- Per-document delete copy + AlertDialog wording (D-10)
- Nav placement of "Knowledge Bases" link inside `/settings` (D-12)
- Whether to extract `useResourceStream` shared hook (D-14)
- Failed-status retry/reindex affordance UX (D-17)
- Stream auto-close timing when all visible docs are terminal (D-17)
- Drawer generalization vs duplication for chunk viewer (D-18)
- Chunk pagination for documents with hundreds of chunks (D-20)
- Multi-file upload concurrency — default sequential (D-23)

---

## Deferred Ideas (consolidated)

- Per-KB theming / badgeColor override field
- Templating in queryOverride ({{input}}, {{previous}})
- Input-port reference for queryOverride source
- Two-step archive → permanent KB delete
- Type-to-confirm KB delete pattern
- Illustrated empty states (custom SVGs)
- Per-row polling fallback when SSE is silent
- Zustand kbStatus global slice
- RSC revalidateTag for SSE-driven refresh
- Reviewed Todos (not folded): none — no todos matched Phase 28

---

## External Research

None performed — Phase 28 implementation is fully grounded in existing codebase patterns (RSC, shadcn, SSE, canvas store, OKLCH theme tokens). No library decisions required; no Context7 lookups needed.
