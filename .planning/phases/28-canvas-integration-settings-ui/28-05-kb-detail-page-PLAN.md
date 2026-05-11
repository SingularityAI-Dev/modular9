---
phase: 28-canvas-integration-settings-ui
plan: 05
name: KB detail page (upload + URL ingest + status SSE + chunk drawer)
type: execute
wave: 2
depends_on: ["28-02"]
files_modified:
  - src/app/(platform)/settings/knowledge-bases/[id]/page.tsx
  - src/components/settings/kb/kb-detail-view.tsx
  - src/components/settings/kb/kb-upload-tabs.tsx
  - src/components/settings/kb/kb-document-row.tsx
  - src/components/settings/kb/kb-status-badge.tsx
  - src/components/settings/kb/kb-chunk-drawer.tsx
  - src/components/settings/kb/use-kb-status-stream.ts
  - src/lib/knowledge-base/detail.ts
  - src/lib/knowledge-base/chunks.ts
  - src/app/api/knowledge-bases/[id]/documents/[docId]/chunks/route.ts
autonomous: true
requirements: [KB-UI-05, KB-UI-06, KB-UI-07]
requirements_addressed: [KB-UI-05, KB-UI-06, KB-UI-07]
decisions_implemented: [D-08, D-10, D-11, D-13, D-14, D-15, D-16, D-17, D-18, D-19, D-20, D-21, D-23]
must_haves:
  truths:
    - "Authenticated user visits /settings/knowledge-bases/[id] and sees the KB header, upload Tabs (Upload Files + Add URL), and a document list"
    - "Drag-drop or file-picker upload POSTs each file to /api/knowledge-bases/[id]/documents (multipart) sequentially (D-23)"
    - "URL tab POSTs to /api/knowledge-bases/[id]/documents/url with { url }"
    - "Document row shows status badge (queued|processing|indexed|failed) with correct shadcn variant + lucide icon per D-16"
    - "Status badge updates live via SSE without page refresh — EventSource opens on mount, closes on unmount (D-13)"
    - "SSE consumer mirrors useExecutionStream pattern: visibility-aware reconnect, Last-Event-ID resume, 3s staleness threshold (D-14)"
    - "View chunks opens a right-side drawer showing first 200 chars per chunk + sourceRef + position (D-18, D-19)"
    - "Delete document opens AlertDialog (smaller scope copy than KB delete) and calls DELETE /api/knowledge-bases/[id]/documents/[docId] (D-10)"
    - "Reindex button calls POST /api/knowledge-bases/[id]/documents/[docId]/reindex (URL sources only — UI surfaces 400 from server for file sources)"
    - "Empty states render: no documents (D-11), no chunks (D-11)"
    - "Unauthenticated visit redirects to /auth/signin; KB not owned returns 404"
    - "User can rename a KB from the detail page header; PATCH /api/knowledge-bases/[id] persists the change and the heading updates without a full reload"
  artifacts:
    - path: "src/app/(platform)/settings/knowledge-bases/[id]/page.tsx"
      provides: "RSC detail page with auth guard + server-fetched KB + documents seed"
      contains: "auth()"
      min_lines: 50
    - path: "src/lib/knowledge-base/detail.ts"
      provides: "Server helper getKnowledgeBaseDetail(userId, kbId) with IDOR check; returns null on miss"
      contains: "export async function getKnowledgeBaseDetail"
      min_lines: 30
    - path: "src/components/settings/kb/kb-detail-view.tsx"
      provides: "Top-level client component holding upload + doc list + SSE consumer state"
      min_lines: 80
    - path: "src/components/settings/kb/kb-upload-tabs.tsx"
      provides: "shadcn Tabs with file drop-zone + URL input panels (D-08)"
      min_lines: 100
    - path: "src/components/settings/kb/kb-document-row.tsx"
      provides: "Per-row UI: name + status badge + actions (View Chunks, Reindex, Delete)"
      min_lines: 60
    - path: "src/components/settings/kb/kb-status-badge.tsx"
      provides: "Status → shadcn Badge variant + lucide icon mapping (D-16 locked)"
      min_lines: 30
    - path: "src/components/settings/kb/kb-chunk-drawer.tsx"
      provides: "Right-side drawer showing chunks for a document (D-18, D-19, D-20)"
      min_lines: 80
    - path: "src/components/settings/kb/use-kb-status-stream.ts"
      provides: "Custom hook consuming /api/knowledge-bases/[id]/events SSE (D-13, D-14, D-15)"
      min_lines: 100
  key_links:
    - from: "page.tsx (RSC)"
      to: "getKnowledgeBaseDetail(session.user.id, kbId)"
      via: "server import"
      pattern: "getKnowledgeBaseDetail"
    - from: "kb-detail-view.tsx"
      to: "useKbStatusStream(kbId, initialStatuses)"
      via: "client hook"
      pattern: "useKbStatusStream"
    - from: "use-kb-status-stream.ts"
      to: "/api/knowledge-bases/[id]/events"
      via: "EventSource"
      pattern: "new EventSource\\("
    - from: "kb-upload-tabs.tsx"
      to: "POST /api/knowledge-bases/[id]/documents (multipart)"
      via: "fetch FormData"
      pattern: "FormData"
    - from: "kb-upload-tabs.tsx"
      to: "POST /api/knowledge-bases/[id]/documents/url"
      via: "fetch JSON"
      pattern: "/documents/url"
    - from: "kb-document-row.tsx"
      to: "DELETE /api/knowledge-bases/[id]/documents/[docId]"
      via: "fetch + router.refresh()"
      pattern: "DELETE"
    - from: "kb-document-row.tsx"
      to: "POST /api/knowledge-bases/[id]/documents/[docId]/reindex"
      via: "fetch"
      pattern: "/reindex"
    - from: "kb-chunk-drawer.tsx"
      to: "GET /api/knowledge-bases/[id] (re-uses detail endpoint OR a chunks sub-endpoint)"
      via: "fetch on open"
      pattern: "chunks"
---

<objective>
Ship the `/settings/knowledge-bases/[id]` detail page and every interactive piece it owns: upload Tabs (drag-drop files + URL ingest), document list with per-row status badge + actions (View Chunks / Reindex / Delete), SSE-driven live status updates that mirror the `useExecutionStream` pattern, a right-side chunk-viewer drawer, and the locked no-documents + no-chunks empty states.

Purpose: Fulfill the full KB-UI-05 contract in a single coherent plan. Plans 02 (list) and 05 (detail) form the two halves of the settings surface; this plan owns everything on the detail subtree because the SSE consumer must live INSIDE the detail-page client subtree (per the partitioning guidance — merged former "Plan 06" into this plan to avoid same-file conflict).

Output (8 files):
- RSC page + auth guard + IDOR-safe server fetch
- Server helper `getKnowledgeBaseDetail()` (DB-direct, scoped by userId)
- Client subtree: detail-view container → upload tabs, doc-row, status-badge, chunk-drawer
- Custom hook `useKbStatusStream` mirroring `useExecutionStream` (D-14 — duplication is intentional unless it exceeds 50 lines, per CONTEXT)

Implements D-08 (now including inline rename in the detail header), D-10, D-11 (no-docs + no-chunks slices), D-13, D-14, D-15, D-16, D-17 (Claude's Discretion within constraints), D-18, D-19, D-20, D-21 (detail page slice), D-23.
Addresses requirements KB-UI-05 (full), KB-UI-06 (full), KB-UI-07 (no-docs + no-chunks slices).
</objective>

<scope_note>
7 tasks intentionally consolidated to keep all detail-page client subtree work co-located.
Alternative split (carving rename or the chunks endpoint out into a separate wave-3 plan)
was considered and rejected: every task in this plan shares the kb-detail-view client
container OR depends on the same Phase 27 endpoint surface — a split would force a wave-3
dependency for marginal context savings while adding merge-conflict risk on
kb-detail-view.tsx. The 10-file footprint is still well under the 50% context budget
because tasks T1, T2, T5, T7 each touch ≤ 3 files and T3, T4, T6 each touch exactly 1.
</scope_note>

<execution_context>
@/Users/rainierpotgieter/.claude/get-shit-done/workflows/execute-plan.md
@/Users/rainierpotgieter/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/phases/28-canvas-integration-settings-ui/28-CONTEXT.md
@.planning/phases/27-rest-api-mcp-slash-command/27-CONTEXT.md
@.planning/phases/26-document-ingestion-queue-worker-handler/26-CONTEXT.md
@src/hooks/use-execution-stream.ts
@src/components/canvas/live-preview-drawer.tsx
@src/lib/db/schema.ts

<interfaces>
Phase 27 endpoints consumed by this plan (LOCKED):

GET /api/knowledge-bases/[id]
  Response: { id, name, description, documentCount, chunkCount, documents: Array<{ id, sourceRef, sourceType, status, chunkCount, errorMessage, createdAt, indexedAt }> }
  Auth: dual (Bearer OR session); 404 if not owned

PATCH /api/knowledge-bases/[id]
  Body: { name?: string, description?: string }
  Response: 200 updated KB

POST /api/knowledge-bases/[id]/documents (multipart)
  FormData: file (required) + sourceRef (optional)
  Response: 200 { documentId, status: "queued" }
  Errors: 401, 413 (>4MB), 415 (mime not whitelisted)

POST /api/knowledge-bases/[id]/documents/url
  Body: { url: string, sourceRef?: string }
  Response: 200 { documentId, status: "queued" } | 502 (Firecrawl failure)

DELETE /api/knowledge-bases/[id]/documents/[docId]
  Response: 200 (no confirm param required — Phase 27 D-18)

POST /api/knowledge-bases/[id]/documents/[docId]/reindex
  URL sources only; file sources return 400 "Reindex requires re-upload for file sources"

GET /api/knowledge-bases/[id]/events (SSE)
  Phase 27 D-19..D-22: dual-path (Vercel polling / self-host subscribe)
  Event format: `data: <KBProgressEvent JSON>\n\n`
  Resume: Last-Event-ID header OR ?lastEventId=N query param
  Auto-closes at terminal events + 10-min safety timeout

KBProgressEvent shape (Phase 26 contract):
```typescript
type KBProgressEvent =
  | { event: 'document:queued', documentId: string, kbId: string }
  | { event: 'document:processing', documentId: string, kbId: string, progress?: number }
  | { event: 'document:indexed', documentId: string, kbId: string, chunkCount: number }
  | { event: 'document:failed', documentId: string, kbId: string, errorMessage: string }
```

From src/hooks/use-execution-stream.ts lines 315-405 (pattern to mirror per D-14):
- `eventSourceRef` + `lastEventIdRef` + `lastEventReceivedAtRef`
- `connect()` builds URL with `?lastEventId=` when resuming
- `visibilitychange` listener pauses on hidden, reconnects on visible if stale
- STALENESS_THRESHOLD_MS = 3000
- close() releases the EventSource

shadcn UI primitives (src/components/ui/):
  Tabs, TabsList, TabsTrigger, TabsContent
  Badge
  AlertDialog
  Button, Input, Label

DB schema (read src/lib/db/schema.ts before writing detail.ts):
  knowledge_bases, kb_documents, knowledge_chunks
</interfaces>
</context>

<tasks>

<task type="auto" tdd="false">
  <id>28-05-T1</id>
  <name>Task 1: Detail RSC + server helper + status-badge component (D-08, D-16, D-21)</name>
  <files>src/app/(platform)/settings/knowledge-bases/[id]/page.tsx, src/lib/knowledge-base/detail.ts, src/components/settings/kb/kb-status-badge.tsx</files>
  <read_first>
    - .planning/phases/28-canvas-integration-settings-ui/28-CONTEXT.md (D-08 page layout; D-16 badge mapping verbatim; D-21 RSC strategy)
    - .planning/phases/27-rest-api-mcp-slash-command/27-CONTEXT.md D-08 (IDOR pattern — `WHERE kb.user_id = $userId` and 404 if not found)
    - .planning/phases/26-document-ingestion-queue-worker-handler/26-CONTEXT.md (kb_documents.status state machine: queued|processing|indexed|failed)
    - src/lib/db/schema.ts (knowledgeBases, kbDocuments table column names — confirm exact property names before writing detail.ts)
    - src/app/(platform)/settings/api-keys/page.tsx (RSC template — back arrow, max-w layout, auth guard)
    - src/lib/auth.ts (auth() signature)
    - src/components/ui/badge.tsx (variant prop options)
    - src/app/globals.css (Tailwind v4 theme tokens — confirm `bg-green-600` resolves; if not, define a `--kb-success` OKLCH variable here and switch the badge to `bg-[oklch(var(--kb-success))]`)
  </read_first>
  <action>
    Step 1 — Create `src/lib/knowledge-base/detail.ts`:
    ```typescript
    /**
     * Server-side helper: fetch a single KB with documents, IDOR-checked by userId.
     * Returns null if KB is not found OR not owned (no 403 vs 404 distinction —
     * matches Phase 27 D-08 IDOR pattern).
     * SERVER ONLY.
     */
    import "server-only"
    import { and, eq, desc } from "drizzle-orm"
    import { db } from "@/lib/db"
    import { knowledgeBases, kbDocuments } from "@/lib/db/schema"

    export interface KbDocumentRow {
      id: string
      sourceRef: string
      sourceType: string
      status: "queued" | "processing" | "indexed" | "failed"
      chunkCount: number
      errorMessage: string | null
      createdAt: Date
      indexedAt: Date | null
    }

    export interface KbDetail {
      id: string
      name: string
      description: string | null
      documentCount: number
      chunkCount: number
      createdAt: Date
      updatedAt: Date
      documents: KbDocumentRow[]
    }

    export async function getKnowledgeBaseDetail(userId: string, kbId: string): Promise<KbDetail | null> {
      const kbRow = await db
        .select()
        .from(knowledgeBases)
        .where(and(eq(knowledgeBases.id, kbId), eq(knowledgeBases.userId, userId)))
        .limit(1)
      if (kbRow.length === 0) return null

      const kb = kbRow[0]
      const docs = await db
        .select({
          id: kbDocuments.id,
          sourceRef: kbDocuments.sourceRef,
          sourceType: kbDocuments.sourceType,
          status: kbDocuments.status,
          chunkCount: kbDocuments.chunkCount,
          errorMessage: kbDocuments.errorMessage,
          createdAt: kbDocuments.createdAt,
          indexedAt: kbDocuments.indexedAt,
        })
        .from(kbDocuments)
        .where(eq(kbDocuments.kbId, kbId))
        .orderBy(desc(kbDocuments.createdAt))

      return {
        id: kb.id,
        name: kb.name,
        description: kb.description,
        documentCount: kb.documentCount,
        chunkCount: kb.chunkCount,
        createdAt: kb.createdAt,
        updatedAt: kb.updatedAt,
        documents: docs as KbDocumentRow[],
      }
    }
    ```
    BEFORE writing, READ src/lib/db/schema.ts to confirm the exact column property names — `kbDocuments` may export as `kb_documents` or use different camelCase (e.g., `errorMessage` vs `error_message`). Adapt to match the existing schema export.

    Step 2 — Create `src/components/settings/kb/kb-status-badge.tsx` with the locked D-16 mapping:
    ```typescript
    'use client'
    import { Badge } from '@/components/ui/badge'
    import { Clock, Loader2, CheckCircle2, AlertCircle } from 'lucide-react'

    export type KbDocStatus = 'queued' | 'processing' | 'indexed' | 'failed'

    export function KbStatusBadge({ status }: { status: KbDocStatus }) {
      switch (status) {
        case 'queued':
          return (
            <Badge variant="secondary" className="gap-1">
              <Clock className="h-3 w-3" /> queued
            </Badge>
          )
        case 'processing':
          return (
            <Badge variant="default" className="gap-1">
              <Loader2 className="h-3 w-3 animate-spin" /> processing
            </Badge>
          )
        case 'indexed':
          // D-16: success/green-themed — shadcn doesn't ship a success variant, so use a green-themed class set
          return (
            <Badge className="gap-1 bg-green-600 hover:bg-green-600 text-white border-transparent">
              <CheckCircle2 className="h-3 w-3" /> indexed
            </Badge>
          )
        case 'failed':
          return (
            <Badge variant="destructive" className="gap-1">
              <AlertCircle className="h-3 w-3" /> failed
            </Badge>
          )
      }
    }
    ```
    Mapping MUST match D-16 verbatim (variant + icon + text — accessibility per D-16 "color + icon + text, not color alone"). Use the literal class `animate-spin` for processing.

    Step 3 — Create `src/app/(platform)/settings/knowledge-bases/[id]/page.tsx`:
    ```typescript
    import Link from "next/link"
    import { ArrowLeft } from "lucide-react"
    import { redirect, notFound } from "next/navigation"
    import { auth } from "@/lib/auth"
    import { Separator } from "@/components/ui/separator"
    import { getKnowledgeBaseDetail } from "@/lib/knowledge-base/detail"
    import { KbDetailView } from "@/components/settings/kb/kb-detail-view"

    export const dynamic = "force-dynamic"

    // Next.js 15: params is async
    export default async function KnowledgeBaseDetailPage({ params }: { params: Promise<{ id: string }> }) {
      const session = await auth()
      if (!session?.user?.id) redirect("/auth/signin")
      const { id } = await params
      const kb = await getKnowledgeBaseDetail(session.user.id, id)
      if (!kb) notFound()

      return (
        <div className="max-w-5xl mx-auto py-8 px-4 space-y-8">
          <div className="flex items-center gap-3">
            <Link
              href="/settings/knowledge-bases"
              className="rounded-md p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
              aria-label="Back to knowledge bases"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <h1 className="text-lg font-semibold text-foreground">{kb.name}</h1>
              {kb.description && (
                <p className="text-sm text-muted-foreground mt-1">{kb.description}</p>
              )}
            </div>
          </div>
          <Separator />
          <KbDetailView kb={kb} />
        </div>
      )
    }
    ```
    Note: Next.js 15 makes `params` async (Promise). MUST await it before reading `.id`. Also use `notFound()` from `next/navigation` to render the framework 404 page when the KB is missing/unowned.
  </action>
  <verify>
    <automated>test -f src/app/(platform)/settings/knowledge-bases/[id]/page.tsx &amp;&amp; test -f src/lib/knowledge-base/detail.ts &amp;&amp; test -f src/components/settings/kb/kb-status-badge.tsx &amp;&amp; grep -q "getKnowledgeBaseDetail" src/app/(platform)/settings/knowledge-bases/[id]/page.tsx &amp;&amp; grep -q "redirect(\"/auth/signin\")" src/app/(platform)/settings/knowledge-bases/[id]/page.tsx &amp;&amp; grep -q "notFound()" src/app/(platform)/settings/knowledge-bases/[id]/page.tsx &amp;&amp; grep -q "await params" src/app/(platform)/settings/knowledge-bases/[id]/page.tsx &amp;&amp; grep -q "animate-spin" src/components/settings/kb/kb-status-badge.tsx &amp;&amp; grep -q "Loader2" src/components/settings/kb/kb-status-badge.tsx &amp;&amp; npx tsc --noEmit</automated>
  </verify>
  <acceptance_criteria>
    - All 3 files exist
    - `detail.ts` imports `"server-only"` and exports `getKnowledgeBaseDetail`
    - `detail.ts` enforces IDOR via `eq(knowledgeBases.userId, userId)` in the WHERE clause
    - `page.tsx` awaits `params` (Next.js 15 async params)
    - `page.tsx` contains `redirect("/auth/signin")` AND `notFound()`
    - `kb-status-badge.tsx` maps all 4 statuses with correct shadcn variants AND icons per D-16:
      - queued → variant="secondary" + Clock
      - processing → variant="default" + Loader2 with `animate-spin`
      - indexed → green-themed Badge + CheckCircle2
      - failed → variant="destructive" + AlertCircle
    - Verified `bg-green-600` resolves at runtime by EITHER (a) confirming Tailwind v4's default palette includes `green-600` for this project's content paths — evidenced by `grep -rE 'bg-green-(500|600|700)' src/` returning at least one prior usage; OR (b) defining a `--kb-success` CSS variable in `src/app/globals.css` and switching the indexed-badge class to `bg-[oklch(var(--kb-success))] text-white`. Recommended path: (a) — this project already uses standard Tailwind v4 palette tokens; verify with grep before locking the choice. If (a) fails, fall back to (b) and update `src/app/globals.css`.
    - `npx tsc --noEmit` exits 0
  </acceptance_criteria>
  <done>Detail RSC renders with auth guard, IDOR-safe server fetch, and 404 on miss. Status badge component implements the locked D-16 mapping.</done>
</task>

<task type="auto" tdd="false">
  <id>28-05-T2</id>
  <name>Task 2: SSE consumer hook (D-13, D-14, D-15)</name>
  <files>src/components/settings/kb/use-kb-status-stream.ts</files>
  <read_first>
    - .planning/phases/28-canvas-integration-settings-ui/28-CONTEXT.md (D-13 single page-level EventSource; D-14 reconnect strategy mirrors use-execution-stream.ts:321-399; D-15 local React state)
    - .planning/phases/27-rest-api-mcp-slash-command/27-CONTEXT.md D-19..D-22 (SSE message format, Last-Event-ID resume, terminal-event auto-close)
    - .planning/phases/26-document-ingestion-queue-worker-handler/26-CONTEXT.md (KBProgressEvent shape)
    - src/hooks/use-execution-stream.ts lines 315-405 (pattern to mirror — copy structure, adapt for KB events)
    - ./CLAUDE.md (surgical: do NOT modify use-execution-stream.ts; D-14 deferred §useResourceStream extraction — only extract if duplication exceeds 50 lines, which we will assess via line count)
  </read_first>
  <action>
    Create `src/components/settings/kb/use-kb-status-stream.ts`:

    ```typescript
    'use client'
    import { useEffect, useRef, useState } from 'react'
    import type { KbDocStatus } from './kb-status-badge'

    interface KbProgressEvent {
      event: 'document:queued' | 'document:processing' | 'document:indexed' | 'document:failed'
      documentId: string
      kbId: string
      progress?: number
      chunkCount?: number
      errorMessage?: string
    }

    interface KbStatusInfo {
      status: KbDocStatus
      chunkCount?: number
      errorMessage?: string
    }

    const STALENESS_THRESHOLD_MS = 3000

    /**
     * Subscribe to /api/knowledge-bases/[kbId]/events and merge progress events
     * into a Record<documentId, KbStatusInfo>. Mirrors useExecutionStream:
     * - visibility-aware reconnect (pause on hidden, reconnect on visible if stale)
     * - Last-Event-ID resume via ?lastEventId=N
     * - EventSource closed on unmount
     */
    export function useKbStatusStream(
      kbId: string,
      initial: Record<string, KbStatusInfo>,
    ): Record<string, KbStatusInfo> {
      const [statuses, setStatuses] = useState<Record<string, KbStatusInfo>>(initial)
      const esRef = useRef<EventSource | null>(null)
      const lastEventIdRef = useRef<number>(-1)
      const lastEventReceivedAtRef = useRef<number>(0)

      useEffect(() => {
        // Re-seed when initial changes (e.g., RSC refresh after upload)
        setStatuses(initial)
      }, [initial])

      useEffect(() => {
        if (!kbId) return

        const close = () => {
          if (esRef.current) {
            esRef.current.close()
            esRef.current = null
          }
        }

        const applyEvent = (raw: MessageEvent) => {
          lastEventReceivedAtRef.current = Date.now()
          if (raw.lastEventId) {
            const parsed = parseInt(raw.lastEventId, 10)
            if (Number.isFinite(parsed)) lastEventIdRef.current = parsed
          }
          let payload: KbProgressEvent
          try {
            payload = JSON.parse(raw.data) as KbProgressEvent
          } catch {
            return
          }
          const docId = payload.documentId
          if (!docId) return
          let newStatus: KbDocStatus
          switch (payload.event) {
            case 'document:queued':
              newStatus = 'queued'
              break
            case 'document:processing':
              newStatus = 'processing'
              break
            case 'document:indexed':
              newStatus = 'indexed'
              break
            case 'document:failed':
              newStatus = 'failed'
              break
            default:
              return
          }
          setStatuses((prev) => ({
            ...prev,
            [docId]: {
              status: newStatus,
              chunkCount: payload.chunkCount ?? prev[docId]?.chunkCount,
              errorMessage: payload.errorMessage ?? prev[docId]?.errorMessage,
            },
          }))
        }

        const connect = () => {
          close()
          const url =
            lastEventIdRef.current >= 0
              ? `/api/knowledge-bases/${kbId}/events?lastEventId=${lastEventIdRef.current}`
              : `/api/knowledge-bases/${kbId}/events`
          // Same-origin EventSource sends cookies by default; no withCredentials needed for same-origin.
          const es = new EventSource(url)
          esRef.current = es

          // Phase 27 D-21: events arrive as standard `data:` frames; addEventListener('message') captures default events.
          // If Phase 27 names events explicitly (e.g., `event: document:processing\n`), add named listeners too.
          es.addEventListener('message', applyEvent)
          es.addEventListener('document:queued', applyEvent)
          es.addEventListener('document:processing', applyEvent)
          es.addEventListener('document:indexed', applyEvent)
          es.addEventListener('document:failed', applyEvent)

          es.addEventListener('error', () => {
            // Browser auto-reconnects on transient errors; only force-close on hard failures.
            // For Phase 28 we let the browser retry; visibility handler handles stalls.
          })
        }

        connect()

        const onVisibilityChange = () => {
          if (document.visibilityState === 'hidden') {
            // Optional: close to free TCP; browser may keep it open anyway in modern desktops.
            // D-14 specifies "pause on hidden"; for simplicity, leave es open but rely on stale-check on visible.
            return
          }
          // visible: check staleness
          const sinceLast = Date.now() - lastEventReceivedAtRef.current
          if (sinceLast > STALENESS_THRESHOLD_MS) {
            connect()
          }
        }
        document.addEventListener('visibilitychange', onVisibilityChange)

        return () => {
          document.removeEventListener('visibilitychange', onVisibilityChange)
          close()
        }
      }, [kbId])

      return statuses
    }
    ```

    Constraints (D-14):
    - MUST close EventSource on unmount via `return close` in the useEffect
    - MUST use `?lastEventId=N` on reconnect (Phase 27 D-21 supports this query param)
    - MUST be visibility-aware (visibilitychange listener)
    - MUST mirror the pattern from `use-execution-stream.ts` — DO NOT modify that file
    - Stale threshold = 3000ms (matches STALENESS_THRESHOLD_MS in use-execution-stream.ts line 319)
    - If this file ends up >150 lines AND another consumer needs the same pattern in a future plan, consider extracting `useResourceStream` (D-14 Claude's Discretion); for THIS phase, duplication is acceptable
    - Per-event `chunkCount` and `errorMessage` carry through to row UI (consumed by kb-document-row.tsx in Task 4)
  </action>
  <verify>
    <automated>test -f src/components/settings/kb/use-kb-status-stream.ts &amp;&amp; grep -q "new EventSource" src/components/settings/kb/use-kb-status-stream.ts &amp;&amp; grep -q "lastEventId" src/components/settings/kb/use-kb-status-stream.ts &amp;&amp; grep -q "visibilitychange" src/components/settings/kb/use-kb-status-stream.ts &amp;&amp; grep -q "STALENESS_THRESHOLD_MS" src/components/settings/kb/use-kb-status-stream.ts &amp;&amp; grep -q "es.close" src/components/settings/kb/use-kb-status-stream.ts &amp;&amp; npx tsc --noEmit</automated>
  </verify>
  <acceptance_criteria>
    - File exports `useKbStatusStream(kbId, initial)`
    - Opens EventSource on mount; closes on unmount (cleanup function returns close)
    - Resumes via `?lastEventId=N` query param
    - Listens for `document:queued`, `document:processing`, `document:indexed`, `document:failed` + default `message` event
    - Adds visibilitychange listener with STALENESS_THRESHOLD_MS = 3000
    - Returns `Record<documentId, { status, chunkCount?, errorMessage? }>`
    - Does NOT modify `src/hooks/use-execution-stream.ts`
    - `npx tsc --noEmit` exits 0
  </acceptance_criteria>
  <done>SSE consumer hook is ready for the detail-view to call with the KB id + seed map. Status updates flow live without page refresh; reconnect after tab focus loss works.</done>
</task>

<task type="auto" tdd="false">
  <id>28-05-T3</id>
  <name>Task 3: Upload tabs (drag-drop files + URL ingest) (D-08, D-23)</name>
  <files>src/components/settings/kb/kb-upload-tabs.tsx</files>
  <read_first>
    - .planning/phases/28-canvas-integration-settings-ui/28-CONTEXT.md (D-08 upload section layout; D-23 multi-file concurrency — sequential default; deferred §SSRF — server-side responsibility, UI must not preview URL client-side)
    - .planning/phases/27-rest-api-mcp-slash-command/27-CONTEXT.md (D-09 4MB cap + 413 status; D-10 mime whitelist + 415; D-12 URL ingest body shape; D-14 502 on Firecrawl failure)
    - src/components/ui/tabs.tsx (shadcn Tabs API)
  </read_first>
  <action>
    Create `src/components/settings/kb/kb-upload-tabs.tsx`:
    ```typescript
    'use client'
    import { useState, useRef, useCallback } from 'react'
    import { useRouter } from 'next/navigation'
    import { Upload, Link2, Loader2 } from 'lucide-react'
    import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
    import { Input } from '@/components/ui/input'
    import { Button } from '@/components/ui/button'
    import { Label } from '@/components/ui/label'

    interface Props {
      kbId: string
    }

    const ACCEPT_MIME = '.pdf,.docx,.md,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/markdown,text/plain'
    const MAX_BYTES = 4 * 1024 * 1024  // matches Phase 27 D-09 server-side cap

    export function KbUploadTabs({ kbId }: Props) {
      const router = useRouter()
      const inputRef = useRef<HTMLInputElement | null>(null)
      const [dragOver, setDragOver] = useState(false)
      const [uploading, setUploading] = useState(false)
      const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
      const [error, setError] = useState<string | null>(null)
      const [url, setUrl] = useState('')
      const [submittingUrl, setSubmittingUrl] = useState(false)

      const uploadOne = useCallback(async (file: File): Promise<void> => {
        if (file.size > MAX_BYTES) {
          throw new Error(`"${file.name}" exceeds 4MB upload limit`)
        }
        const fd = new FormData()
        fd.append('file', file)
        const res = await fetch(`/api/knowledge-bases/${kbId}/documents`, {
          method: 'POST',
          body: fd,
          credentials: 'same-origin',
        })
        if (!res.ok) {
          const body = await res.json().catch(() => ({ error: `HTTP ${res.status}` }))
          throw new Error(body.error ?? `HTTP ${res.status}`)
        }
      }, [kbId])

      const uploadAll = useCallback(async (files: File[]) => {
        if (files.length === 0) return
        setUploading(true)
        setError(null)
        setProgress({ done: 0, total: files.length })
        try {
          // D-23: sequential upload for v1.5 simplicity
          for (let i = 0; i < files.length; i++) {
            await uploadOne(files[i])
            setProgress({ done: i + 1, total: files.length })
          }
          router.refresh()
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Upload failed')
        } finally {
          setUploading(false)
          setProgress(null)
        }
      }, [router, uploadOne])

      const onFilePick = useCallback((ev: React.ChangeEvent<HTMLInputElement>) => {
        const list = ev.target.files
        if (!list) return
        const arr = Array.from(list)
        if (inputRef.current) inputRef.current.value = ''  // allow re-pick same file
        void uploadAll(arr)
      }, [uploadAll])

      const onDrop = useCallback((ev: React.DragEvent<HTMLDivElement>) => {
        ev.preventDefault()
        setDragOver(false)
        const arr = Array.from(ev.dataTransfer.files)
        void uploadAll(arr)
      }, [uploadAll])

      const onSubmitUrl = useCallback(async (ev: React.FormEvent) => {
        ev.preventDefault()
        const trimmed = url.trim()
        if (!trimmed) return
        setSubmittingUrl(true)
        setError(null)
        try {
          const res = await fetch(`/api/knowledge-bases/${kbId}/documents/url`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url: trimmed }),
            credentials: 'same-origin',
          })
          if (!res.ok) {
            const body = await res.json().catch(() => ({ error: `HTTP ${res.status}` }))
            throw new Error(body.error ?? `HTTP ${res.status}`)
          }
          setUrl('')
          router.refresh()
        } catch (err) {
          setError(err instanceof Error ? err.message : 'URL ingest failed')
        } finally {
          setSubmittingUrl(false)
        }
      }, [kbId, router, url])

      return (
        <Tabs defaultValue="upload" className="w-full">
          <TabsList>
            <TabsTrigger value="upload"><Upload className="h-4 w-4 mr-2" />Upload Files</TabsTrigger>
            <TabsTrigger value="url"><Link2 className="h-4 w-4 mr-2" />Add URL</TabsTrigger>
          </TabsList>
          <TabsContent value="upload">
            <div
              onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
              onDragLeave={() => setDragOver(false)}
              onDrop={onDrop}
              className={`rounded-lg border-2 border-dashed p-8 text-center transition-colors ${dragOver ? 'border-foreground bg-muted' : 'border-border'}`}
            >
              <Upload className="h-8 w-8 mx-auto text-muted-foreground mb-3" />
              <p className="text-sm text-foreground">Drag and drop files here, or</p>
              <Button
                variant="link"
                onClick={() => inputRef.current?.click()}
                disabled={uploading}
                className="px-1"
              >
                browse
              </Button>
              <p className="text-xs text-muted-foreground mt-2">
                PDF, DOCX, MD, TXT · up to 4MB per file
              </p>
              <input
                ref={inputRef}
                type="file"
                multiple
                accept={ACCEPT_MIME}
                hidden
                onChange={onFilePick}
              />
              {progress && (
                <p className="text-xs text-muted-foreground mt-3 flex items-center justify-center gap-1">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Uploading {progress.done} of {progress.total}…
                </p>
              )}
              {error && <p className="text-xs text-destructive mt-3">{error}</p>}
            </div>
          </TabsContent>
          <TabsContent value="url">
            <form onSubmit={onSubmitUrl} className="space-y-3">
              <div>
                <Label htmlFor="kb-url">URL</Label>
                <Input
                  id="kb-url"
                  type="url"
                  placeholder="https://example.com/article"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  required
                  disabled={submittingUrl}
                />
              </div>
              <Button type="submit" disabled={submittingUrl || !url.trim()}>
                {submittingUrl ? 'Fetching…' : 'Ingest URL'}
              </Button>
              {error && <p className="text-xs text-destructive">{error}</p>}
            </form>
          </TabsContent>
        </Tabs>
      )
    }
    ```

    Constraints:
    - D-23: sequential upload (`for` loop with `await`) — NOT parallel
    - MUST NOT preview/fetch the URL client-side (T-28-05-SSRF) — only forward the string to the server
    - Client-side size check (4MB) is belt-and-suspenders only; server enforces (Phase 27 D-09)
    - Mime whitelist surfaced via `accept` attribute (browsers still allow other types; server enforces — Phase 27 D-10)
    - 4xx errors from the server are surfaced as toast/inline message (NOT swallowed)
  </action>
  <verify>
    <automated>test -f src/components/settings/kb/kb-upload-tabs.tsx &amp;&amp; grep -q "FormData" src/components/settings/kb/kb-upload-tabs.tsx &amp;&amp; grep -q "/documents/url" src/components/settings/kb/kb-upload-tabs.tsx &amp;&amp; grep -q "for (let i = 0" src/components/settings/kb/kb-upload-tabs.tsx &amp;&amp; ! grep "Promise.all" src/components/settings/kb/kb-upload-tabs.tsx &amp;&amp; ! grep "dangerouslySetInnerHTML" src/components/settings/kb/kb-upload-tabs.tsx &amp;&amp; npx tsc --noEmit</automated>
  </verify>
  <acceptance_criteria>
    - File exports `KbUploadTabs({ kbId })`
    - Sequential upload via `for` loop + `await` (NOT `Promise.all` — D-23)
    - POST multipart to `/api/knowledge-bases/${kbId}/documents` with `FormData`
    - POST JSON to `/api/knowledge-bases/${kbId}/documents/url`
    - No `dangerouslySetInnerHTML`
    - No client-side preview of the URL (T-28-05-SSRF — URL is only forwarded server-side)
    - `npx tsc --noEmit` exits 0
  </acceptance_criteria>
  <done>Upload Tabs panel works for drag-drop files (sequential), file picker, and URL ingest; surfaces server errors inline.</done>
</task>

<task type="auto" tdd="false">
  <id>28-05-T4</id>
  <name>Task 4: Document row + delete dialog + reindex (D-10, D-17)</name>
  <files>src/components/settings/kb/kb-document-row.tsx</files>
  <read_first>
    - .planning/phases/28-canvas-integration-settings-ui/28-CONTEXT.md (D-10 doc-delete copy — Claude's Discretion; D-17 retry/reindex affordance — Claude's Discretion within D-13/D-14 spirit)
    - .planning/phases/27-rest-api-mcp-slash-command/27-CONTEXT.md D-15 (reindex flow — file sources return 400), D-18 (doc delete needs no confirm param)
    - src/components/settings/kb/kb-status-badge.tsx (Task 1 output — KbDocStatus type)
    - src/components/ui/alert-dialog.tsx (AlertDialog API surface — match Plan 02 delete-kb-dialog.tsx usage)
  </read_first>
  <action>
    Create `src/components/settings/kb/kb-document-row.tsx`:
    ```typescript
    'use client'
    import { useState } from 'react'
    import { useRouter } from 'next/navigation'
    import { Eye, RefreshCw, Trash2, FileText } from 'lucide-react'
    import { Button } from '@/components/ui/button'
    import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from '@/components/ui/alert-dialog'
    import { KbStatusBadge, type KbDocStatus } from './kb-status-badge'
    import type { KbDocumentRow as KbDocumentRowData } from '@/lib/knowledge-base/detail'

    interface LiveInfo {
      status?: KbDocStatus
      chunkCount?: number
      errorMessage?: string
    }

    interface Props {
      kbId: string
      doc: KbDocumentRowData
      live?: LiveInfo
      onViewChunks: (docId: string) => void
    }

    export function KbDocumentRow({ kbId, doc, live, onViewChunks }: Props) {
      const router = useRouter()
      const [deleting, setDeleting] = useState(false)
      const [reindexing, setReindexing] = useState(false)
      const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false)
      const [error, setError] = useState<string | null>(null)

      const status: KbDocStatus = live?.status ?? doc.status
      const chunkCount = live?.chunkCount ?? doc.chunkCount
      const errorMessage = live?.errorMessage ?? doc.errorMessage
      const isUrl = doc.sourceType === 'url'

      async function handleDelete() {
        setDeleting(true)
        setError(null)
        try {
          const res = await fetch(`/api/knowledge-bases/${kbId}/documents/${doc.id}`, {
            method: 'DELETE',
            credentials: 'same-origin',
          })
          if (!res.ok) {
            const body = await res.json().catch(() => ({ error: `HTTP ${res.status}` }))
            throw new Error(body.error ?? `HTTP ${res.status}`)
          }
          setConfirmDeleteOpen(false)
          router.refresh()
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Delete failed')
        } finally {
          setDeleting(false)
        }
      }

      async function handleReindex() {
        setReindexing(true)
        setError(null)
        try {
          const res = await fetch(`/api/knowledge-bases/${kbId}/documents/${doc.id}/reindex`, {
            method: 'POST',
            credentials: 'same-origin',
          })
          if (!res.ok) {
            const body = await res.json().catch(() => ({ error: `HTTP ${res.status}` }))
            throw new Error(body.error ?? `HTTP ${res.status}`)
          }
          router.refresh()
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Reindex failed')
        } finally {
          setReindexing(false)
        }
      }

      return (
        <div className="rounded-lg border border-border bg-card p-4 flex items-center gap-3">
          <FileText className="h-5 w-5 text-muted-foreground flex-shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-foreground truncate">{doc.sourceRef}</p>
            <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground">
              <KbStatusBadge status={status} />
              <span>· {chunkCount} chunks</span>
              {status === 'failed' && errorMessage && (
                <span className="text-destructive truncate">· {errorMessage}</span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1 flex-shrink-0">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onViewChunks(doc.id)}
              disabled={status !== 'indexed'}
              title={status === 'indexed' ? 'View chunks' : 'Chunks available once indexed'}
            >
              <Eye className="h-4 w-4 mr-1" />
              Chunks
            </Button>
            {isUrl && (
              <Button
                variant="ghost"
                size="sm"
                onClick={handleReindex}
                disabled={reindexing || status === 'processing' || status === 'queued'}
                title="Re-fetch and re-embed this URL"
              >
                <RefreshCw className={`h-4 w-4 mr-1 ${reindexing ? 'animate-spin' : ''}`} />
                Reindex
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Delete ${doc.sourceRef}`}
              onClick={() => setConfirmDeleteOpen(true)}
            >
              <Trash2 className="h-4 w-4 text-destructive" />
            </Button>
          </div>

          <AlertDialog open={confirmDeleteOpen} onOpenChange={setConfirmDeleteOpen}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete document</AlertDialogTitle>
                <AlertDialogDescription>
                  {/* D-10 Claude's Discretion wording, smaller-scope than KB delete */}
                  {`Delete "${doc.sourceRef}"? This removes its chunks from the knowledge base.`}
                </AlertDialogDescription>
              </AlertDialogHeader>
              {error && <p className="text-sm text-destructive">{error}</p>}
              <AlertDialogFooter>
                <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={handleDelete}
                  disabled={deleting}
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  {deleting ? 'Deleting…' : 'Delete'}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      )
    }
    ```

    Constraints:
    - DELETE has NO `?confirm=true` (Phase 27 D-18 — single-doc op doesn't require it)
    - Reindex button only shown for `sourceType === 'url'` (Phase 27 D-15 — file sources return 400; UI hides the affordance proactively for better UX — D-17 Claude's Discretion)
    - "View Chunks" button disabled unless status === 'indexed' (chunks don't exist until ingest completes)
    - Failed status surfaces `errorMessage` inline (D-15 carry-through from SSE)
    - Delete copy uses D-10's locked template: `Delete "{doc sourceRef}"? This removes its chunks from the knowledge base.`
  </action>
  <verify>
    <automated>test -f src/components/settings/kb/kb-document-row.tsx &amp;&amp; grep -q "method: 'DELETE'" src/components/settings/kb/kb-document-row.tsx &amp;&amp; ! grep -E "confirm=true.*documents" src/components/settings/kb/kb-document-row.tsx &amp;&amp; grep -q "/reindex" src/components/settings/kb/kb-document-row.tsx &amp;&amp; grep -q "removes its chunks from the knowledge base" src/components/settings/kb/kb-document-row.tsx &amp;&amp; npx tsc --noEmit</automated>
  </verify>
  <acceptance_criteria>
    - File exports `KbDocumentRow`
    - DELETE call does NOT include `?confirm=true` (per Phase 27 D-18)
    - Reindex affordance shown only when `sourceType === 'url'`
    - "Chunks" button disabled unless `status === 'indexed'`
    - Failed status surfaces `errorMessage` inline
    - Delete copy contains `removes its chunks from the knowledge base.` (D-10 template)
    - `npx tsc --noEmit` exits 0
  </acceptance_criteria>
  <done>Document row UI is complete: status badge live-updates via the `live` prop passed in by detail-view, delete + reindex actions work, view-chunks button hands off to the drawer.</done>
</task>

<task type="auto" tdd="false">
  <id>28-05-T5</id>
  <name>Task 5: Chunk drawer (D-18, D-19, D-20)</name>
  <files>src/components/settings/kb/kb-chunk-drawer.tsx</files>
  <read_first>
    - .planning/phases/28-canvas-integration-settings-ui/28-CONTEXT.md (D-18 drawer mirroring live-preview-drawer; D-19 chunk row metadata — first ~200 chars, sourceRef, "Chunk X of Y"; D-20 pagination — Claude's Discretion, fall back to "Showing first 200" notice for >200 chunks; D-11 no-chunks empty state copy verbatim)
    - src/components/canvas/live-preview-drawer.tsx (drawer pattern reference — slide-in from right, Esc + backdrop close)
    - .planning/phases/27-rest-api-mcp-slash-command/27-CONTEXT.md (does GET /api/knowledge-bases/[id]/documents/[docId] exist that returns chunks? — D-23 status route returns status fields only; chunks are NOT yet exposed by Phase 27 routes)
  </read_first>
  <action>
    NOTE TO EXECUTOR: Phase 27 ships `GET /api/knowledge-bases/[id]` which embeds the document list but does NOT include chunk text. Phase 28 owns chunk exposure for the drawer.

    Pre-step (DO NOT skip — confirms we don't accidentally overwrite Phase 27 work):
    ```bash
    git ls-files src/app/api/knowledge-bases/\[id\]/documents/\[docId\]/chunks/route.ts
    git ls-files src/lib/knowledge-base/chunks.ts
    ```
    If BOTH files already exist in the tree (Phase 27 shipped them ahead of schedule), this task becomes a no-op for those files — you consume the existing route as-is. The plan's `files_modified` still declares responsibility for them, and the `<verify>` block below still confirms they exist on disk.

    If they DO NOT exist (the expected case for Phase 28): create both files UNCONDITIONALLY.

    Required file 1: `src/lib/knowledge-base/chunks.ts` — server-only helper exporting `getChunksForDocument(userId, kbId, docId, limit=200)` that:
    - Imports `"server-only"` as the first import
    - Performs an IDOR check via Drizzle: `WHERE kb_documents.user_id = userId AND kb_documents.id = docId AND kb_documents.kb_id = kbId` (join through kb_documents to confirm ownership; do NOT trust the URL params alone)
    - Returns `Array<{ id: string, text: string, sourceRef: string, position: number, total: number }>` truncated to 200 rows ordered by `chunk_index ASC` (so position = chunkIndex + 1 for display)
    - `total` is the COUNT of chunks for the doc (so the UI can render "Showing first 200 of N" when total > 200)

    Required file 2: `src/app/api/knowledge-bases/[id]/documents/[docId]/chunks/route.ts` — Next.js route handler:
    - Exports `GET(request, { params })` (Next 15 async params signature)
    - Uses `resolveAuthenticatedUserId(request)` from `src/lib/api-key-auth.ts` (Phase 27 D-07 dual-auth contract)
    - Reads optional `?limit=` query param (default 200, clamp 1..200)
    - Calls `getChunksForDocument` and returns `{ chunks: ChunkRow[], total: number }` as JSON
    - Returns 401 on auth fail, 404 if helper returns empty (or on IDOR miss — no 403 vs 404 distinction per Phase 27 D-08)

    Keep both files surgical. Confirm exact `knowledgeChunks` / `kbDocuments` column names by reading `src/lib/db/schema.ts` BEFORE writing.

    Then create `src/components/settings/kb/kb-chunk-drawer.tsx`:
    ```typescript
    'use client'
    import { useEffect, useState } from 'react'
    import { X, Layers } from 'lucide-react'
    import { Button } from '@/components/ui/button'

    interface ChunkRow {
      id: string
      text: string
      sourceRef: string
      position: number
      total: number
    }

    interface Props {
      kbId: string
      docId: string | null
      onClose: () => void
    }

    const PREVIEW_CHARS = 200
    const MAX_CHUNKS = 200  // D-20: fall back to "Showing first 200" notice for very large docs

    export function KbChunkDrawer({ kbId, docId, onClose }: Props) {
      const [chunks, setChunks] = useState<ChunkRow[] | null>(null)
      const [loading, setLoading] = useState(false)
      const [error, setError] = useState<string | null>(null)
      const [expanded, setExpanded] = useState<Set<string>>(new Set())

      useEffect(() => {
        if (!docId) {
          setChunks(null)
          setExpanded(new Set())
          return
        }
        let cancelled = false
        async function load() {
          setLoading(true)
          setError(null)
          try {
            const res = await fetch(`/api/knowledge-bases/${kbId}/documents/${docId}/chunks?limit=${MAX_CHUNKS}`, {
              credentials: 'same-origin',
            })
            if (!res.ok) {
              const body = await res.json().catch(() => ({ error: `HTTP ${res.status}` }))
              throw new Error(body.error ?? `HTTP ${res.status}`)
            }
            const body = (await res.json()) as { chunks: ChunkRow[] }
            if (!cancelled) setChunks(body.chunks ?? [])
          } catch (err) {
            if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load chunks')
          } finally {
            if (!cancelled) setLoading(false)
          }
        }
        void load()
        return () => { cancelled = true }
      }, [kbId, docId])

      useEffect(() => {
        if (!docId) return
        const onKey = (e: KeyboardEvent) => {
          if (e.key === 'Escape') onClose()
        }
        document.addEventListener('keydown', onKey)
        return () => document.removeEventListener('keydown', onKey)
      }, [docId, onClose])

      if (!docId) return null

      const total = chunks && chunks[0]?.total
      const showingFirstN = total !== undefined && total > MAX_CHUNKS

      return (
        <>
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black/40 z-40"
            onClick={onClose}
            aria-hidden
          />
          {/* Drawer */}
          <aside
            role="dialog"
            aria-label="Document chunks"
            className="fixed right-0 top-0 bottom-0 w-full sm:w-[480px] bg-background border-l border-border z-50 flex flex-col"
          >
            <header className="flex items-center justify-between p-4 border-b border-border">
              <h2 className="text-base font-semibold flex items-center gap-2">
                <Layers className="h-4 w-4" />
                Chunks
              </h2>
              <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close drawer">
                <X className="h-4 w-4" />
              </Button>
            </header>
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {loading && <p className="text-sm text-muted-foreground">Loading chunks…</p>}
              {error && <p className="text-sm text-destructive">{error}</p>}
              {!loading && !error && chunks && chunks.length === 0 && (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <Layers className="h-8 w-8 text-muted-foreground mb-3" />
                  <h3 className="text-sm font-medium text-foreground">No chunks indexed yet</h3>
                  <p className="text-xs text-muted-foreground mt-1 max-w-sm">
                    Chunks appear once ingestion completes. Watch the status badge.
                  </p>
                </div>
              )}
              {!loading && !error && chunks && chunks.length > 0 && (
                <>
                  {showingFirstN && (
                    <p className="text-xs text-muted-foreground">
                      Showing first {MAX_CHUNKS} of {total} chunks.
                    </p>
                  )}
                  {chunks.map((c) => {
                    const isExpanded = expanded.has(c.id)
                    const display = isExpanded || c.text.length <= PREVIEW_CHARS
                      ? c.text
                      : c.text.slice(0, PREVIEW_CHARS) + '…'
                    return (
                      <button
                        key={c.id}
                        onClick={() => {
                          const next = new Set(expanded)
                          if (next.has(c.id)) next.delete(c.id)
                          else next.add(c.id)
                          setExpanded(next)
                        }}
                        className="block w-full text-left rounded-md border border-border p-3 hover:bg-muted transition-colors"
                      >
                        <p className="text-xs text-muted-foreground mb-1">
                          Chunk {c.position} of {c.total} · {c.sourceRef}
                        </p>
                        <p className="text-sm whitespace-pre-wrap break-words">{display}</p>
                      </button>
                    )
                  })}
                </>
              )}
            </div>
          </aside>
        </>
      )
    }
    ```

    Constraints:
    - Drawer slides from RIGHT (`right-0 top-0 bottom-0`)
    - Closes on backdrop click AND Esc key (matches live-preview-drawer pattern per D-18)
    - First ~200 chars preview; click to expand (D-19)
    - Per-chunk row shows `Chunk {position} of {total} · {sourceRef}` (D-19)
    - No similarity score (D-19 explicit — this is the document-detail viewer, not retrieval-results inspector)
    - Pagination: load first 200; show "Showing first 200 of N" notice if N > 200 (D-20)
    - No-chunks empty state copy verbatim from D-11 specifics
    - NO `dangerouslySetInnerHTML` — chunk `text` is rendered as plain text via JSX interpolation with `whitespace-pre-wrap` styling
    - If the chunks endpoint doesn't exist (per the pre-step check), the executor MUST create the supporting `chunks.ts` helper + route handler before writing this component
  </action>
  <verify>
    <automated>test -f src/components/settings/kb/kb-chunk-drawer.tsx &amp;&amp; test -f src/lib/knowledge-base/chunks.ts &amp;&amp; test -f "src/app/api/knowledge-bases/[id]/documents/[docId]/chunks/route.ts" &amp;&amp; grep -q "No chunks indexed yet" src/components/settings/kb/kb-chunk-drawer.tsx &amp;&amp; grep -q "Chunks appear once ingestion completes" src/components/settings/kb/kb-chunk-drawer.tsx &amp;&amp; grep -q "Escape" src/components/settings/kb/kb-chunk-drawer.tsx &amp;&amp; grep -q "PREVIEW_CHARS = 200" src/components/settings/kb/kb-chunk-drawer.tsx &amp;&amp; grep -q "getChunksForDocument" src/lib/knowledge-base/chunks.ts &amp;&amp; grep -q "server-only" src/lib/knowledge-base/chunks.ts &amp;&amp; grep -q "resolveAuthenticatedUserId" "src/app/api/knowledge-bases/[id]/documents/[docId]/chunks/route.ts" &amp;&amp; ! grep "dangerouslySetInnerHTML" src/components/settings/kb/kb-chunk-drawer.tsx &amp;&amp; npx tsc --noEmit</automated>
  </verify>
  <acceptance_criteria>
    - `kb-chunk-drawer.tsx` exists
    - Slides in from right; backdrop click closes; Esc key closes
    - No-chunks empty state: verbatim D-11 copy `No chunks indexed yet` + `Chunks appear once ingestion completes. Watch the status badge.`
    - First 200 chars preview; click row to expand (uses `expanded` Set state)
    - Per-chunk shows `Chunk X of Y · {sourceRef}` (D-19)
    - No `dangerouslySetInnerHTML`
    - `src/lib/knowledge-base/chunks.ts` exists, imports `"server-only"`, exports `getChunksForDocument`, and performs IDOR check on `userId`
    - `src/app/api/knowledge-bases/[id]/documents/[docId]/chunks/route.ts` exists and uses `resolveAuthenticatedUserId`
    - GET request to the chunks route returns `{ chunks: [...], total: N }` with chunks ordered by `chunkIndex` ascending (verifiable manually via curl after a document indexes: `curl -b "next-auth.session-token=..." http://localhost:3000/api/knowledge-bases/{kbId}/documents/{docId}/chunks` → 200 + JSON shape)
    - `npx tsc --noEmit` exits 0
  </acceptance_criteria>
  <done>Drawer renders chunks for the selected document; no-chunks empty state matches the lock; pagination falls back to "Showing first 200" notice for very large docs; supporting chunks helper + route handler ship as part of this plan (no-op only if Phase 27 already landed them).</done>
</task>

<task type="auto" tdd="false">
  <id>28-05-T6</id>
  <name>Task 6: Top-level KbDetailView container + no-docs empty state (D-11, D-15)</name>
  <files>src/components/settings/kb/kb-detail-view.tsx</files>
  <read_first>
    - .planning/phases/28-canvas-integration-settings-ui/28-CONTEXT.md (D-11 no-documents empty state copy verbatim; D-15 status state container — seed from SSR row.status, merge SSE events)
    - All Task 1-5 outputs (KbDocStatus, useKbStatusStream, KbUploadTabs, KbDocumentRow, KbChunkDrawer)
  </read_first>
  <action>
    Create `src/components/settings/kb/kb-detail-view.tsx`:
    ```typescript
    'use client'
    import { useMemo, useState } from 'react'
    import { FileText } from 'lucide-react'
    import { KbUploadTabs } from './kb-upload-tabs'
    import { KbDocumentRow } from './kb-document-row'
    import { KbChunkDrawer } from './kb-chunk-drawer'
    import { useKbStatusStream } from './use-kb-status-stream'
    import type { KbDetail } from '@/lib/knowledge-base/detail'
    import type { KbDocStatus } from './kb-status-badge'

    interface Props {
      kb: KbDetail
    }

    export function KbDetailView({ kb }: Props) {
      // D-15: seed status map from server-fetched documents, merge SSE events
      const initial = useMemo(() => {
        const map: Record<string, { status: KbDocStatus; chunkCount: number; errorMessage?: string }> = {}
        for (const d of kb.documents) {
          map[d.id] = {
            status: d.status,
            chunkCount: d.chunkCount,
            errorMessage: d.errorMessage ?? undefined,
          }
        }
        return map
      }, [kb.documents])

      const live = useKbStatusStream(kb.id, initial)
      const [openDocId, setOpenDocId] = useState<string | null>(null)

      return (
        <div className="space-y-8">
          <section>
            <h2 className="text-sm font-medium mb-3">Add documents</h2>
            <KbUploadTabs kbId={kb.id} />
          </section>

          <section>
            <h2 className="text-sm font-medium mb-3">
              Documents <span className="text-xs text-muted-foreground">({kb.documents.length})</span>
            </h2>
            {kb.documents.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center rounded-lg border border-dashed border-border">
                <FileText className="h-8 w-8 text-muted-foreground mb-3" />
                <h3 className="text-base font-medium text-foreground">No documents</h3>
                <p className="text-sm text-muted-foreground mt-1 max-w-sm">
                  Upload files or add a URL above to start ingesting content.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {kb.documents.map((d) => (
                  <KbDocumentRow
                    key={d.id}
                    kbId={kb.id}
                    doc={d}
                    live={live[d.id]}
                    onViewChunks={setOpenDocId}
                  />
                ))}
              </div>
            )}
          </section>

          <KbChunkDrawer kbId={kb.id} docId={openDocId} onClose={() => setOpenDocId(null)} />
        </div>
      )
    }
    ```

    Constraints:
    - Seed `initial` from `kb.documents` (server-fetched in the RSC parent — D-15)
    - Call `useKbStatusStream(kb.id, initial)` once at the top (D-13 — single page-level EventSource)
    - Pass each row's live entry via `live={live[d.id]}` so the row UI re-renders on status flips
    - Empty state copy MUST be verbatim D-11: heading `No documents`, helper `Upload files or add a URL above to start ingesting content.`
    - Drawer is rendered ONCE at the page level (not per-row) — controlled by `openDocId`
  </action>
  <verify>
    <automated>test -f src/components/settings/kb/kb-detail-view.tsx &amp;&amp; grep -q "useKbStatusStream" src/components/settings/kb/kb-detail-view.tsx &amp;&amp; grep -q "No documents" src/components/settings/kb/kb-detail-view.tsx &amp;&amp; grep -q "Upload files or add a URL above to start ingesting content" src/components/settings/kb/kb-detail-view.tsx &amp;&amp; npx tsc --noEmit &amp;&amp; npm run lint</automated>
  </verify>
  <acceptance_criteria>
    - File exports `KbDetailView({ kb })`
    - Calls `useKbStatusStream(kb.id, initial)` exactly once
    - No-documents empty state copy verbatim from D-11
    - Renders ONE `KbChunkDrawer` at the bottom (controlled by `openDocId` state)
    - Renders `KbUploadTabs` + a list of `KbDocumentRow` with `live` prop fed from the hook
    - `npx tsc --noEmit` exits 0
    - `npm run lint` exits 0
  </acceptance_criteria>
  <done>Detail view ties everything together: single SSE consumer, no-docs empty state, upload tabs, doc list with live status, single drawer instance. All Phase 28 detail-page requirements satisfied.</done>
</task>

<task type="auto" tdd="false">
  <id>28-05-T7</id>
  <name>Task 7: Inline rename in detail page header (D-08)</name>
  <files>src/components/settings/kb/kb-detail-view.tsx</files>
  <read_first>
    - .planning/phases/28-canvas-integration-settings-ui/28-CONTEXT.md (D-08 — page header: "KB name, rename action" — LOCKED, not Claude's Discretion)
    - .planning/phases/27-rest-api-mcp-slash-command/27-CONTEXT.md D-06 (PATCH /api/knowledge-bases/[id] body shape + 200 response)
    - src/components/settings/kb/kb-detail-view.tsx (Task 6 output — confirm component structure)
    - src/components/ui/ (grep for `useToast` first; fall back to console.error + alert if absent)
    - ./CLAUDE.md (commit + push after this edit; surgical changes only — do NOT refactor T6's component beyond adding the rename affordance)
  </read_first>
  <action>
    Edit `src/components/settings/kb/kb-detail-view.tsx` from Task 6.

    Background: D-08 locks the detail-page header as "KB name, rename action". Task 1's RSC page renders the heading as `<h1>{kb.name}</h1>` directly. We move that responsibility into `KbDetailView` so the rename UI can co-locate with the local name state.

    Step 0 — Edit the RSC parent (`src/app/(platform)/settings/knowledge-bases/[id]/page.tsx` from Task 1) to remove the inline `<h1>{kb.name}</h1>` block from the header div and instead let `KbDetailView` render the heading. The RSC keeps only the back-arrow + Separator; the heading + description + rename action all live in `KbDetailView`. Net change to the RSC: delete the `<div><h1>...</h1>{kb.description && <p>...</p>}</div>` block; everything else (back arrow, Separator, `<KbDetailView kb={kb} />`) stays. This is the smallest cut that lets the heading state live in the client tree.

    Step 1 — Add to `KbDetailView` (alongside existing imports):
    ```typescript
    import { useState, useMemo, useRef, useEffect } from 'react'
    import { useRouter } from 'next/navigation'
    import { Pencil } from 'lucide-react'
    ```
    (Keep the existing `FileText` import.)

    Step 2 — Inside `KbDetailView`, add rename state below the existing `useMemo`/`useKbStatusStream` hooks:
    ```typescript
    const router = useRouter()
    const [name, setName] = useState(kb.name)
    const [editingName, setEditingName] = useState(false)
    const [draftName, setDraftName] = useState(kb.name)
    const [renameError, setRenameError] = useState<string | null>(null)
    const inputRef = useRef<HTMLInputElement | null>(null)

    // Re-sync from server if the kb prop changes (e.g., router.refresh after upload)
    useEffect(() => { setName(kb.name) }, [kb.name])

    // Focus the input when entering edit mode
    useEffect(() => {
      if (editingName) inputRef.current?.focus()
    }, [editingName])

    async function commitRename() {
      const trimmed = draftName.trim()
      if (trimmed.length === 0) {
        setRenameError('Name cannot be empty')
        return
      }
      if (trimmed === name) {
        setEditingName(false)
        return
      }
      setRenameError(null)
      try {
        const res = await fetch(`/api/knowledge-bases/${kb.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ name: trimmed }),
        })
        if (!res.ok) {
          const body = await res.json().catch(() => ({ error: `HTTP ${res.status}` }))
          throw new Error(body.error ?? `HTTP ${res.status}`)
        }
        setName(trimmed)
        setEditingName(false)
        router.refresh()
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Rename failed'
        setRenameError(msg)
        // Best-effort user feedback — toast hook is optional in this codebase
        console.error('[kb rename]', msg)
      }
    }

    function cancelRename() {
      setDraftName(name)
      setEditingName(false)
      setRenameError(null)
    }
    ```

    Step 3 — At the TOP of the returned JSX (before the existing `<section>` blocks), render the header with click-to-edit:
    ```tsx
    <header className="space-y-1">
      {editingName ? (
        <div className="flex items-center gap-2">
          <input
            ref={inputRef}
            type="text"
            value={draftName}
            onChange={(e) => setDraftName(e.target.value)}
            onBlur={commitRename}
            onKeyDown={(e) => {
              if (e.key === 'Enter') { e.preventDefault(); void commitRename() }
              else if (e.key === 'Escape') { e.preventDefault(); cancelRename() }
            }}
            maxLength={120}
            className="text-lg font-semibold text-foreground bg-background border border-border rounded-md px-2 py-1 min-w-[260px]"
            aria-label="Rename knowledge base"
          />
        </div>
      ) : (
        <button
          type="button"
          onClick={() => { setDraftName(name); setEditingName(true) }}
          className="group inline-flex items-center gap-2 text-left"
          aria-label="Click to rename knowledge base"
        >
          <h1 className="text-lg font-semibold text-foreground">{name}</h1>
          <Pencil className="h-3.5 w-3.5 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
        </button>
      )}
      {kb.description && !editingName && (
        <p className="text-sm text-muted-foreground">{kb.description}</p>
      )}
      {renameError && <p className="text-xs text-destructive">{renameError}</p>}
    </header>
    ```

    Constraints:
    - PATCH body MUST be `JSON.stringify({ name: trimmed })` — no other fields (Phase 27 D-06)
    - Enter commits, Escape cancels, blur commits (matches common click-to-edit ergonomics)
    - Trim + min-length-1 client-side guard BEFORE the PATCH call
    - `router.refresh()` on success to revalidate the RSC parent
    - On failure: set `renameError` (inline display) + `console.error` (no toast dependency — use `useToast` only if grep finds it already imported elsewhere)
    - Do NOT modify the RSC parent's auth guard, the back arrow, or the Separator
    - Do NOT touch any of the other six T1-T6 outputs
  </action>
  <verify>
    <automated>grep -q "fetch.*PATCH.*knowledge-bases" src/components/settings/kb/kb-detail-view.tsx &amp;&amp; grep -q "JSON.stringify({ name" src/components/settings/kb/kb-detail-view.tsx &amp;&amp; grep -q "method: 'PATCH'" src/components/settings/kb/kb-detail-view.tsx &amp;&amp; grep -q "editingName" src/components/settings/kb/kb-detail-view.tsx &amp;&amp; grep -q "Escape" src/components/settings/kb/kb-detail-view.tsx &amp;&amp; ! grep -E "&lt;h1&gt;{kb\.name}" src/app/\(platform\)/settings/knowledge-bases/\[id\]/page.tsx &amp;&amp; npx tsc --noEmit &amp;&amp; npm run lint</automated>
  </verify>
  <acceptance_criteria>
    - `kb-detail-view.tsx` contains a PATCH call to `/api/knowledge-bases/${kb.id}` with `method: 'PATCH'` and `JSON.stringify({ name: ... })`
    - `grep -q "fetch.*PATCH.*knowledge-bases" src/components/settings/kb/kb-detail-view.tsx` exits 0
    - `grep -q "JSON.stringify({ name" src/components/settings/kb/kb-detail-view.tsx` exits 0
    - Heading enters edit mode on click; Enter commits, Escape cancels, blur commits
    - Empty / whitespace-only names are blocked client-side BEFORE the PATCH call
    - On success: local name state updates + `router.refresh()` is invoked (no full page reload)
    - On failure: `renameError` text is rendered inline; `console.error` logs the failure
    - The RSC parent (`page.tsx`) no longer renders the `<h1>{kb.name}</h1>` (heading responsibility moved to client)
    - `npx tsc --noEmit` exits 0
    - `npm run lint` exits 0
    - Manual browser check: open detail page → click name → input appears → type new name → Enter → heading updates without page reload → hard-refresh confirms persistence
  </acceptance_criteria>
  <done>D-08 rename action is fully implemented. Detail header is click-to-edit: PATCH /api/knowledge-bases/[id] persists the change, the local state + router.refresh() update the UI without a full page reload, and validation/error handling is in place.</done>
</task>

</tasks>

<threat_model>
## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| browser → RSC | session cookie; auth() guard; IDOR-safe DB query in detail.ts |
| browser → POST /api/knowledge-bases/[id]/documents | multipart; server enforces 4MB cap + mime whitelist + ownership |
| browser → POST .../documents/url | server validates URL + calls Firecrawl; UI never previews URL client-side |
| browser → GET .../events (SSE) | session cookie via same-origin EventSource |
| browser → GET .../chunks (new endpoint if needed) | session cookie; IDOR check in chunks.ts helper |

## STRIDE Threat Register

| Threat ID | Category | Component | Disposition | Mitigation Plan |
|-----------|----------|-----------|-------------|-----------------|
| T-28-05-01 | Tampering (XSS) | doc.sourceRef + doc.errorMessage rendered in rows + AlertDialog | mitigate | React JSX auto-escapes; no `dangerouslySetInnerHTML` (acceptance_criteria asserts) |
| T-28-05-02 | Tampering (XSS) | Chunk text rendered in drawer | mitigate | `<p className="whitespace-pre-wrap break-words">{display}</p>` — plain text JSX, no innerHTML; `whitespace-pre-wrap` preserves linebreaks but does NOT interpret HTML |
| T-28-05-03 | IDOR (KB) | Visiting /settings/knowledge-bases/[id] with another user's KB id | mitigate | `getKnowledgeBaseDetail(userId, kbId)` WHERE-clauses on userId; returns null → `notFound()` → framework 404. No 403 vs 404 distinction (matches Phase 27 D-08). |
| T-28-05-04 | IDOR (chunks) | GET /chunks endpoint (if added) | mitigate | New `chunks.ts` helper performs identical userId scoping; route handler MUST call `resolveAuthenticatedUserId` (Phase 27 D-07) |
| T-28-05-05 | SSRF | URL ingest form | mitigate | UI ONLY forwards the URL string; server-side Firecrawl call enforces validation (Phase 27 D-12..D-14); no client-side preview/fetch of arbitrary user-supplied URL (T-28-05-SSRF — explicitly not implemented in upload-tabs.tsx) |
| T-28-05-06 | File upload spoofing | Multipart upload | mitigate | UI sets `accept` for hint only; server enforces mime whitelist (Phase 27 D-10) and 4MB cap (D-09); 4xx error surfaced inline |
| T-28-05-07 | SSE auth | EventSource cannot set custom headers | mitigate | Same-origin EventSource auto-sends NextAuth session cookie (httpOnly + SameSite=Lax); no token-in-URL pattern; route handler enforces ownership before subscribing (Phase 27 D-22) |
| T-28-05-08 | CSRF | DELETE/POST mutations | accept | Same-origin fetch from authed page; NextAuth session cookie SameSite=Lax blocks cross-site POSTs; uniform shape with rest of app |
| T-28-05-09 | DoS | Very large doc → 10,000 chunks → drawer crashes | mitigate | MAX_CHUNKS=200 in drawer; server endpoint also caps via `?limit=200` query param; UI surfaces "Showing first 200 of N" notice (D-20) |
| T-28-05-10 | Information Disclosure | Reindex error from server | accept | Errors bubble to UI for user feedback; no sensitive data leak (errors are user-actionable strings) |
| T-28-05-11 | UX-security control | Accidental document delete | mitigate | AlertDialog confirmation with sourceRef in copy (D-10); destructive variant on Delete button |
</threat_model>

<verification>
- `npx tsc --noEmit` exits 0
- `npm run lint` exits 0
- All 7 client files contain `'use client'` first directive
- Manual E2E (executor in `pnpm dev`):
  1. Sign in, create a KB in `/settings/knowledge-bases` (from Plan 02)
  2. Click "Open" → land on `/settings/knowledge-bases/[id]` → see KB name in header
  3. Document list shows "No documents" empty state (verbatim D-11 copy)
  4. "Upload Files" tab: drag a small PDF → progress shows "Uploading 1 of 1…" → router refreshes → 1 doc row appears with status `queued`
  5. Within ~2s SSE flips status to `processing` (Loader2 spin), then `indexed` (green badge + CheckCircle2)
  6. Click "Chunks" button → drawer slides in from right → shows chunk rows with "Chunk 1 of N · {filename}" header + 200-char preview; click row to expand; Esc closes; backdrop click closes
  7. "Add URL" tab: paste https://example.com → Ingest → another row appears, watches it ingest
  8. Reindex button shown only on URL row → click → status flips back to queued → indexed
  9. Delete a doc → AlertDialog with `Delete "{name}"? This removes its chunks from the knowledge base.` → confirm → row vanishes
  10. Visit /settings/knowledge-bases/00000000-0000-0000-0000-000000000000 (wrong UUID) → framework 404 page (NOT 403)
  11. Background the tab for 10s, foreground → SSE reconnects with `?lastEventId=N` (verifiable in DevTools Network)
- IDOR smoke: create KB as user A, copy URL, sign out, sign in as user B, paste URL → 404
</verification>

<success_criteria>
- KB-UI-05: detail page with upload + URL + chunk drawer + doc list + inline rename — full
- KB-UI-06: live SSE status badges — full
- KB-UI-07: no-documents + no-chunks empty states — full (combined with Plan 02 no-KBs + Plan 04 no-results = all 4 empty states landed across the phase)
- D-08 (page layout + rename action), D-10, D-11 (no-docs + no-chunks), D-13, D-14, D-15, D-16, D-17 (Claude's Discretion within constraints), D-18, D-19, D-20, D-21 (detail slice), D-23 — full
- IDOR-safe (server WHERE-clauses on userId)
- No `dangerouslySetInnerHTML` anywhere in the plan
- Single page-level EventSource (D-13), closed on unmount
</success_criteria>

<output>
After completion, create `.planning/phases/28-canvas-integration-settings-ui/28-05-SUMMARY.md`. SUMMARY must note:
1. Plan 06 (SSE-status-stream) from the original suggested partitioning was MERGED into this plan because the SSE consumer must live inside the detail-page client subtree (same-file conflict otherwise).
2. This plan ships `src/lib/knowledge-base/chunks.ts` and `src/app/api/knowledge-bases/[id]/documents/[docId]/chunks/route.ts` (declared unconditionally in `files_modified`). If Phase 27 already landed equivalent files, the executor consumes them as-is and the verify step still confirms presence on disk — both files are IDOR-safe via `resolveAuthenticatedUserId`.
3. T7 ships the inline rename affordance required by D-08 (locked header decision). Detail RSC no longer renders the heading directly; `KbDetailView` owns the click-to-edit `<h1>` and the PATCH call.
3. Decisions D-17 (failed retry UX) was implemented as: surface `errorMessage` inline on failed rows; the existing Reindex button is the retry affordance for URL sources; file sources use the existing Delete + re-upload flow.
4. `useResourceStream` hook extraction (D-14 Claude's Discretion) was NOT performed — the duplication between `use-execution-stream.ts` and `use-kb-status-stream.ts` came in under 150 lines, well below the >50-lines threshold for extraction; flagged as a v1.6 backlog candidate if a third consumer appears.
</output>

## Plan Ships
- **Decisions:** D-08, D-10, D-11 (no-docs + no-chunks slices), D-13, D-14, D-15, D-16, D-17 (Claude's Discretion), D-18, D-19, D-20, D-21 (detail slice), D-23
- **Requirements:** KB-UI-05 (full), KB-UI-06 (full), KB-UI-07 (no-docs + no-chunks slices)
