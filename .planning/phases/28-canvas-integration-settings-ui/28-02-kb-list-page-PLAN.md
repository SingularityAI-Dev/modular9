---
phase: 28-canvas-integration-settings-ui
plan: 02
name: KB list page + create modal + nav entry
type: execute
wave: 1
depends_on: []
files_modified:
  - src/app/(platform)/settings/knowledge-bases/page.tsx
  - src/components/settings/kb/kb-list.tsx
  - src/components/settings/kb/create-kb-dialog.tsx
  - src/components/settings/kb/delete-kb-dialog.tsx
  - src/app/(platform)/settings/page.tsx
  - src/lib/knowledge-base/list.ts
autonomous: true
requirements: [KB-UI-04, KB-UI-07]
requirements_addressed: [KB-UI-04, KB-UI-07]
decisions_implemented: [D-07, D-09, D-11, D-12, D-21]
must_haves:
  truths:
    - "Authenticated user visiting /settings/knowledge-bases sees a 3-column card grid of their KBs (1 col mobile, 2 col tablet, 3 col desktop)"
    - "User with zero KBs sees the locked 'No knowledge bases yet' empty state with Create CTA"
    - "Clicking Create opens a shadcn Dialog with name + description inputs that POSTs to /api/knowledge-bases and router.refresh()es"
    - "Clicking Delete on a card opens an AlertDialog with the locked cascade-count copy and calls DELETE /api/knowledge-bases/[id]?confirm=true"
    - "/settings landing page exposes a 'Knowledge Bases' link in the existing nav-link section"
    - "Unauthenticated visit to /settings/knowledge-bases redirects to /auth/signin"
  artifacts:
    - path: "src/app/(platform)/settings/knowledge-bases/page.tsx"
      provides: "RSC list page with auth guard + server fetch + KB list rendering"
      contains: "auth()"
      min_lines: 40
    - path: "src/components/settings/kb/kb-list.tsx"
      provides: "Client component rendering the 3-column card grid + empty state"
      min_lines: 60
    - path: "src/components/settings/kb/create-kb-dialog.tsx"
      provides: "Create-KB modal client component"
      min_lines: 50
    - path: "src/components/settings/kb/delete-kb-dialog.tsx"
      provides: "Delete-KB AlertDialog client component with cascade-count copy"
      min_lines: 40
    - path: "src/lib/knowledge-base/list.ts"
      provides: "Server-side helper listKnowledgeBasesForUser(userId) returning {id, name, description, documentCount, chunkCount, updatedAt}[]"
      contains: "export async function listKnowledgeBasesForUser"
      min_lines: 20
  key_links:
    - from: "src/app/(platform)/settings/knowledge-bases/page.tsx"
      to: "listKnowledgeBasesForUser(session.user.id)"
      via: "RSC server fetch"
      pattern: "listKnowledgeBasesForUser"
    - from: "create-kb-dialog.tsx onSubmit"
      to: "POST /api/knowledge-bases"
      via: "fetch + router.refresh()"
      pattern: "fetch\\(['\"]\\/api\\/knowledge-bases['\"]"
    - from: "delete-kb-dialog.tsx onConfirm"
      to: "DELETE /api/knowledge-bases/[id]?confirm=true"
      via: "fetch + router.refresh()"
      pattern: "confirm=true"
    - from: "src/app/(platform)/settings/page.tsx"
      to: "/settings/knowledge-bases"
      via: "next/link"
      pattern: "href=['\"]\\/settings\\/knowledge-bases['\"]"
---

<objective>
Ship the `/settings/knowledge-bases` list page (RSC), a Create-KB modal, a per-card Delete AlertDialog with cascade-count copy, the locked "No knowledge bases yet" empty state, and a nav-link entry on `/settings`.

Purpose: Give users a single page to see, create, and delete their knowledge bases — built on top of the Phase 27 REST API (`GET /api/knowledge-bases` for the seed list, `POST` for create, `DELETE /api/knowledge-bases/[id]?confirm=true` for cascade delete) per D-07, D-09, D-11, D-12, D-21.

Output:
- New RSC at `/settings/knowledge-bases` with auth guard and server-fetched KB list
- Client components for the 3-column grid, Create dialog, and Delete AlertDialog
- New server-side helper `listKnowledgeBasesForUser()` that the RSC calls directly (per D-21, the implementation choice between calling the API route vs reading DB directly is "direct DB read via shared helper" for efficiency in this plan)
- Edit to `/settings/page.tsx` adding the "Knowledge Bases" nav link section

Implements D-07, D-09, D-11 (no-KBs empty state), D-12, D-21 (RSC + router.refresh, no SWR).
Addresses requirements KB-UI-04 (list page with create + delete) and KB-UI-07 (no-KBs empty state).
</objective>

<execution_context>
@/Users/rainierpotgieter/.claude/get-shit-done/workflows/execute-plan.md
@/Users/rainierpotgieter/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/PROJECT.md
@.planning/ROADMAP.md
@.planning/phases/28-canvas-integration-settings-ui/28-CONTEXT.md
@.planning/phases/27-rest-api-mcp-slash-command/27-CONTEXT.md
@src/app/(platform)/settings/api-keys/page.tsx
@src/app/(platform)/settings/page.tsx
@src/lib/db/schema.ts

<interfaces>
<!-- Phase 27 KB API contract — LOCKED. Executor uses these endpoints. -->

GET /api/knowledge-bases
  Auth: resolveAuthenticatedUserId (Bearer OR session cookie)
  Response: { bases: Array<{ id, name, description, documentCount, chunkCount, updatedAt, createdAt }> }
  Errors: 401 { error: "Unauthorized" }

POST /api/knowledge-bases
  Body: { name: string, description?: string }
  Response: { id, name, description, ... }
  Errors: 400 (bad input), 401

DELETE /api/knowledge-bases/[id]?confirm=true
  Required query param: confirm=true (per Phase 27 D-17 — returns 400 otherwise)
  Response: 200 { deleted: { documents: N, chunks: M } } (cascade counts may be returned per route impl)
  Errors: 400 (missing confirm), 401, 404 (not owned)

DB tables (Phase 25 + Phase 26 schema):
  knowledge_bases: id, userId, name, description, documentCount, chunkCount, lastIngestedAt, createdAt, updatedAt
  kb_documents: id, kbId (FK), status, ...

From src/app/(platform)/settings/api-keys/page.tsx (template structure to mirror):
  - `import { auth } from "@/lib/auth"` + `redirect("/auth/signin")` if no session
  - max-w-2xl mx-auto py-8 px-4 space-y-8 layout
  - Header row with back-arrow Link to /settings
  - Separator between sections
  - Client component handles all state/mutations

From src/app/(platform)/settings/page.tsx (where the nav link goes per D-12):
  - Mirror the existing "API Keys (headless)" section (currently lines 108-121) — same Separator + section pattern with a Link to /settings/knowledge-bases.

shadcn UI primitives available (already in src/components/ui/):
  Dialog, AlertDialog, Input, Textarea, Button, Card, Separator
</interfaces>
</context>

<tasks>

<task type="auto" tdd="false">
  <id>28-02-T1</id>
  <name>Task 1: Server-side list helper + RSC list page + nav entry (D-07, D-12, D-21)</name>
  <files>src/lib/knowledge-base/list.ts, src/app/(platform)/settings/knowledge-bases/page.tsx, src/app/(platform)/settings/page.tsx</files>
  <read_first>
    - .planning/phases/28-canvas-integration-settings-ui/28-CONTEXT.md (D-07, D-11, D-12, D-21 + specifics §Empty-state copy)
    - .planning/phases/27-rest-api-mcp-slash-command/27-CONTEXT.md D-01..D-08 (KB API contract — list query owns userId filter)
    - src/app/(platform)/settings/api-keys/page.tsx (template — header + auth guard + max-w-2xl layout)
    - src/app/(platform)/settings/page.tsx (where to add the nav-link section per D-12)
    - src/lib/db/schema.ts (knowledgeBases + kbDocuments tables — column names for the helper)
    - src/lib/auth.ts (auth() helper signature) — confirm via Read tool before importing
    - ./CLAUDE.md (commit+push rules, surgical changes)
  </read_first>
  <action>
    Step 1 — Create `src/lib/knowledge-base/list.ts`:
    ```typescript
    /**
     * Server-side helper: list a user's knowledge bases with document + chunk counts.
     *
     * Used by /settings/knowledge-bases RSC per Phase 28 D-21 (RSC + direct DB read).
     * Mirrors the userId-scoping enforced by /api/knowledge-bases GET (Phase 27 D-08).
     * SERVER ONLY — never import from client components.
     */
    import "server-only"
    import { eq, desc } from "drizzle-orm"
    import { db } from "@/lib/db"
    import { knowledgeBases } from "@/lib/db/schema"

    export interface KnowledgeBaseListRow {
      id: string
      name: string
      description: string | null
      documentCount: number
      chunkCount: number
      updatedAt: Date
      createdAt: Date
    }

    export async function listKnowledgeBasesForUser(userId: string): Promise<KnowledgeBaseListRow[]> {
      const rows = await db
        .select({
          id: knowledgeBases.id,
          name: knowledgeBases.name,
          description: knowledgeBases.description,
          documentCount: knowledgeBases.documentCount,
          chunkCount: knowledgeBases.chunkCount,
          updatedAt: knowledgeBases.updatedAt,
          createdAt: knowledgeBases.createdAt,
        })
        .from(knowledgeBases)
        .where(eq(knowledgeBases.userId, userId))
        .orderBy(desc(knowledgeBases.updatedAt))
      return rows as KnowledgeBaseListRow[]
    }
    ```
    NOTE: Before writing, READ `src/lib/db/schema.ts` to confirm the exact column names (`documentCount` vs `document_count`, `userId` vs `user_id`). Drizzle ORM uses the JS-camelCase property; the SQL column may be snake_case. Use whatever the schema file exports.

    Step 2 — Create `src/app/(platform)/settings/knowledge-bases/page.tsx`:
    ```typescript
    import Link from "next/link"
    import { ArrowLeft } from "lucide-react"
    import { redirect } from "next/navigation"
    import { auth } from "@/lib/auth"
    import { Separator } from "@/components/ui/separator"
    import { listKnowledgeBasesForUser } from "@/lib/knowledge-base/list"
    import { KbList } from "@/components/settings/kb/kb-list"

    export const dynamic = "force-dynamic"

    export default async function KnowledgeBasesPage() {
      const session = await auth()
      if (!session?.user?.id) redirect("/auth/signin")

      const bases = await listKnowledgeBasesForUser(session.user.id)

      return (
        <div className="max-w-5xl mx-auto py-8 px-4 space-y-8">
          <div className="flex items-center gap-3">
            <Link
              href="/settings"
              className="rounded-md p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
              aria-label="Back to settings"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <h1 className="text-lg font-semibold text-foreground">Knowledge Bases</h1>
              <p className="text-sm text-muted-foreground mt-1">
                Upload documents and ground specialist outputs in your own content.
              </p>
            </div>
          </div>

          <Separator />

          <KbList bases={bases} />
        </div>
      )
    }
    ```
    Note: layout width is `max-w-5xl` (wider than api-keys' `max-w-2xl`) to accommodate the 3-column grid per D-07.

    Step 3 — Edit `src/app/(platform)/settings/page.tsx` to add the nav link section. Per D-12, place it in the same section grouping where the existing "API Keys (headless)" link lives (currently lines 108-121). Insert a NEW section BEFORE the existing "API Keys" section (or directly above it):
    ```tsx
    <Separator />

    <section className="space-y-4">
      <div>
        <h2 className="text-sm font-medium text-foreground">Knowledge Bases</h2>
        <p className="text-xs text-muted-foreground mt-0.5">
          Create document collections and ground specialist outputs in your own content.
        </p>
      </div>
      <Link
        href="/settings/knowledge-bases"
        className="inline-flex items-center gap-2 text-sm text-primary hover:underline"
      >
        Manage Knowledge Bases →
      </Link>
    </section>
    ```
    Do NOT modify anything else on the settings page. Surgical only.
  </action>
  <verify>
    <automated>test -f src/app/(platform)/settings/knowledge-bases/page.tsx &amp;&amp; test -f src/lib/knowledge-base/list.ts &amp;&amp; grep -q "listKnowledgeBasesForUser" src/app/(platform)/settings/knowledge-bases/page.tsx &amp;&amp; grep -q "redirect(\"/auth/signin\")" src/app/(platform)/settings/knowledge-bases/page.tsx &amp;&amp; grep -q "href=\"/settings/knowledge-bases\"" src/app/(platform)/settings/page.tsx &amp;&amp; npx tsc --noEmit</automated>
  </verify>
  <acceptance_criteria>
    - `src/lib/knowledge-base/list.ts` exists with `export async function listKnowledgeBasesForUser`
    - `src/lib/knowledge-base/list.ts` imports `"server-only"`
    - `src/app/(platform)/settings/knowledge-bases/page.tsx` exists
    - The page file contains `redirect("/auth/signin")` (auth guard)
    - The page file imports `listKnowledgeBasesForUser`
    - The page file exports `dynamic = "force-dynamic"`
    - `src/app/(platform)/settings/page.tsx` contains `href="/settings/knowledge-bases"`
    - `npx tsc --noEmit` exits 0
    - Manual: navigate to /settings, see "Knowledge Bases" section with link; click link, land on /settings/knowledge-bases (will be empty if no KBs exist — Task 2 fills the empty state)
  </acceptance_criteria>
  <done>RSC list page exists with auth guard, server-fetched KBs, and nav entry from /settings. KBs are rendered by the KbList client component created in Task 2.</done>
</task>

<task type="auto" tdd="false">
  <id>28-02-T2</id>
  <name>Task 2: KbList client + empty state + create + delete dialogs (D-09, D-11)</name>
  <files>src/components/settings/kb/kb-list.tsx, src/components/settings/kb/create-kb-dialog.tsx, src/components/settings/kb/delete-kb-dialog.tsx</files>
  <read_first>
    - .planning/phases/28-canvas-integration-settings-ui/28-CONTEXT.md (D-07 grid, D-09 cascade-count copy verbatim, D-11 no-KBs empty state copy verbatim, specifics §Empty-state copy + §KB delete confirmation copy)
    - src/components/settings/api-key-manager.tsx (shadcn Dialog + AlertDialog usage reference — if it exists; otherwise grep src/components/ui for Dialog usages)
    - src/components/ui/dialog.tsx, src/components/ui/alert-dialog.tsx, src/components/ui/button.tsx (shadcn API surface)
    - .planning/phases/27-rest-api-mcp-slash-command/27-CONTEXT.md D-17 (DELETE requires ?confirm=true), D-28 (error response shape)
  </read_first>
  <action>
    Step 1 — Create `src/components/settings/kb/kb-list.tsx`:
    ```typescript
    'use client'
    import { useState } from 'react'
    import Link from 'next/link'
    import { useRouter } from 'next/navigation'
    import { Database, Plus, Trash2, FileText, Layers } from 'lucide-react'
    import { Button } from '@/components/ui/button'
    import { CreateKbDialog } from './create-kb-dialog'
    import { DeleteKbDialog } from './delete-kb-dialog'
    import type { KnowledgeBaseListRow } from '@/lib/knowledge-base/list'

    function formatRelative(d: Date | string): string {
      const date = typeof d === 'string' ? new Date(d) : d
      const diff = Date.now() - date.getTime()
      const m = Math.floor(diff / 60000)
      if (m < 1) return 'just now'
      if (m < 60) return `${m}m ago`
      const h = Math.floor(m / 60)
      if (h < 24) return `${h}h ago`
      const days = Math.floor(h / 24)
      return `${days}d ago`
    }

    export function KbList({ bases }: { bases: KnowledgeBaseListRow[] }) {
      const router = useRouter()
      const [createOpen, setCreateOpen] = useState(false)
      const [deleteTarget, setDeleteTarget] = useState<KnowledgeBaseListRow | null>(null)

      if (bases.length === 0) {
        return (
          <>
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <Database className="h-8 w-8 text-muted-foreground mb-4" />
              <h2 className="text-base font-medium text-foreground">No knowledge bases yet</h2>
              <p className="text-sm text-muted-foreground mt-1 max-w-sm">
                Create one to ground specialist outputs in your own documents.
              </p>
              <Button onClick={() => setCreateOpen(true)} className="mt-6">
                <Plus className="h-4 w-4 mr-2" />
                Create knowledge base
              </Button>
            </div>
            <CreateKbDialog open={createOpen} onOpenChange={setCreateOpen} onCreated={() => router.refresh()} />
          </>
        )
      }

      return (
        <>
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">{bases.length} knowledge base{bases.length === 1 ? '' : 's'}</p>
            <Button onClick={() => setCreateOpen(true)} size="sm">
              <Plus className="h-4 w-4 mr-2" />
              Create
            </Button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {bases.map((kb) => (
              <div key={kb.id} className="rounded-lg border border-border p-4 space-y-3 bg-card">
                <div className="flex items-start justify-between gap-2">
                  <Link href={`/settings/knowledge-bases/${kb.id}`} className="flex-1 hover:underline">
                    <h3 className="font-medium text-foreground truncate">{kb.name}</h3>
                  </Link>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Delete ${kb.name}`}
                    onClick={() => setDeleteTarget(kb)}
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
                {kb.description && (
                  <p className="text-xs text-muted-foreground line-clamp-2">{kb.description}</p>
                )}
                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1"><FileText className="h-3 w-3" />{kb.documentCount} docs</span>
                  <span className="inline-flex items-center gap-1"><Layers className="h-3 w-3" />{kb.chunkCount} chunks</span>
                  <span>· {formatRelative(kb.updatedAt)}</span>
                </div>
              </div>
            ))}
          </div>
          <CreateKbDialog open={createOpen} onOpenChange={setCreateOpen} onCreated={() => router.refresh()} />
          <DeleteKbDialog
            target={deleteTarget}
            onClose={() => setDeleteTarget(null)}
            onDeleted={() => { setDeleteTarget(null); router.refresh() }}
          />
        </>
      )
    }
    ```

    Step 2 — Create `src/components/settings/kb/create-kb-dialog.tsx`:
    ```typescript
    'use client'
    import { useState } from 'react'
    import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
    import { Input } from '@/components/ui/input'
    import { Textarea } from '@/components/ui/textarea'
    import { Button } from '@/components/ui/button'

    interface Props {
      open: boolean
      onOpenChange: (open: boolean) => void
      onCreated: () => void
    }

    export function CreateKbDialog({ open, onOpenChange, onCreated }: Props) {
      const [name, setName] = useState('')
      const [description, setDescription] = useState('')
      const [submitting, setSubmitting] = useState(false)
      const [error, setError] = useState<string | null>(null)

      async function handleSubmit(e: React.FormEvent) {
        e.preventDefault()
        if (!name.trim()) { setError('Name is required'); return }
        setSubmitting(true)
        setError(null)
        try {
          const res = await fetch('/api/knowledge-bases', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: name.trim(), description: description.trim() || undefined }),
          })
          if (!res.ok) {
            const body = await res.json().catch(() => ({ error: 'Failed to create' }))
            throw new Error(body.error ?? `HTTP ${res.status}`)
          }
          setName('')
          setDescription('')
          onOpenChange(false)
          onCreated()
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Failed to create')
        } finally {
          setSubmitting(false)
        }
      }

      return (
        <Dialog open={open} onOpenChange={onOpenChange}>
          <DialogContent>
            <form onSubmit={handleSubmit}>
              <DialogHeader>
                <DialogTitle>Create knowledge base</DialogTitle>
                <DialogDescription>Give it a name. You can upload documents on the next screen.</DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-4">
                <div>
                  <label htmlFor="kb-name" className="text-sm font-medium">Name</label>
                  <Input id="kb-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} required />
                </div>
                <div>
                  <label htmlFor="kb-desc" className="text-sm font-medium">Description (optional)</label>
                  <Textarea id="kb-desc" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} rows={3} />
                </div>
                {error && <p className="text-sm text-destructive">{error}</p>}
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>Cancel</Button>
                <Button type="submit" disabled={submitting}>{submitting ? 'Creating…' : 'Create'}</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )
    }
    ```

    Step 3 — Create `src/components/settings/kb/delete-kb-dialog.tsx`:
    ```typescript
    'use client'
    import { useState } from 'react'
    import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from '@/components/ui/alert-dialog'
    import type { KnowledgeBaseListRow } from '@/lib/knowledge-base/list'

    interface Props {
      target: KnowledgeBaseListRow | null
      onClose: () => void
      onDeleted: () => void
    }

    export function DeleteKbDialog({ target, onClose, onDeleted }: Props) {
      const [submitting, setSubmitting] = useState(false)
      const [error, setError] = useState<string | null>(null)

      async function handleConfirm() {
        if (!target) return
        setSubmitting(true)
        setError(null)
        try {
          const res = await fetch(`/api/knowledge-bases/${target.id}?confirm=true`, { method: 'DELETE' })
          if (!res.ok) {
            const body = await res.json().catch(() => ({ error: 'Failed to delete' }))
            throw new Error(body.error ?? `HTTP ${res.status}`)
          }
          onDeleted()
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Failed to delete')
        } finally {
          setSubmitting(false)
        }
      }

      const open = target !== null
      // Locked cascade-count copy (D-09 + specifics §KB delete confirmation copy)
      const message = target
        ? `Delete "${target.name}"? This will permanently remove ${target.documentCount} documents and ${target.chunkCount} chunks. This cannot be undone.`
        : ''

      return (
        <AlertDialog open={open} onOpenChange={(o) => { if (!o) onClose() }}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete knowledge base</AlertDialogTitle>
              <AlertDialogDescription>{message}</AlertDialogDescription>
            </AlertDialogHeader>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <AlertDialogFooter>
              <AlertDialogCancel disabled={submitting}>Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={handleConfirm}
                disabled={submitting}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {submitting ? 'Deleting…' : 'Delete'}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )
    }
    ```

    Constraints across all three files:
    - MUST NOT use `dangerouslySetInnerHTML` (T-28-XSS).
    - All user-supplied strings (`kb.name`, `kb.description`) flow through React JSX text interpolation — auto-escaped.
    - DELETE call MUST include `?confirm=true` (per Phase 27 D-17 — endpoint returns 400 otherwise).
    - Cascade-count copy MUST be verbatim from D-09 specifics: `Delete "{KB name}"? This will permanently remove {N} documents and {M} chunks. This cannot be undone.`
    - Empty-state copy MUST be verbatim from D-11 specifics: heading `No knowledge bases yet`, helper `Create one to ground specialist outputs in your own documents.`, CTA `Create knowledge base`.
    - The shadcn primitives used (Dialog, AlertDialog, Input, Textarea, Button) must already exist in `src/components/ui/`. If `textarea.tsx` does not exist, READ `src/components/ui/` directory first and adapt (use Input as a textarea via the `as` prop or fall back to a native `<textarea>` styled with the same classes as Input).
  </action>
  <verify>
    <automated>test -f src/components/settings/kb/kb-list.tsx &amp;&amp; test -f src/components/settings/kb/create-kb-dialog.tsx &amp;&amp; test -f src/components/settings/kb/delete-kb-dialog.tsx &amp;&amp; grep -q "No knowledge bases yet" src/components/settings/kb/kb-list.tsx &amp;&amp; grep -q "Create one to ground specialist outputs" src/components/settings/kb/kb-list.tsx &amp;&amp; grep -q "?confirm=true" src/components/settings/kb/delete-kb-dialog.tsx &amp;&amp; grep -q "permanently remove" src/components/settings/kb/delete-kb-dialog.tsx &amp;&amp; ! grep -r "dangerouslySetInnerHTML" src/components/settings/kb/ &amp;&amp; npx tsc --noEmit &amp;&amp; npm run lint</automated>
  </verify>
  <acceptance_criteria>
    - All three files exist
    - `kb-list.tsx` contains the verbatim D-11 empty state copy: `No knowledge bases yet` AND `Create one to ground specialist outputs in your own documents.`
    - `kb-list.tsx` contains `grid-cols-1 md:grid-cols-2 lg:grid-cols-3` (3-column responsive grid per D-07)
    - `create-kb-dialog.tsx` POSTs to `/api/knowledge-bases` with JSON body
    - `delete-kb-dialog.tsx` calls `DELETE /api/knowledge-bases/[id]?confirm=true` (string `?confirm=true` MUST appear in the file)
    - `delete-kb-dialog.tsx` contains `permanently remove` (locked D-09 copy fragment)
    - No file contains `dangerouslySetInnerHTML`
    - `npx tsc --noEmit` exits 0
    - `npm run lint` exits 0
    - Smoke (executor manual): start dev server, sign in, visit /settings/knowledge-bases → empty state shows → click Create → fill name → submit → grid renders 1 card → click trash → AlertDialog shows cascade copy with 0 docs and 0 chunks → Cancel → click trash again → Delete → grid back to empty state
  </acceptance_criteria>
  <done>List page is fully interactive: empty state shows, Create modal works against POST /api/knowledge-bases, Delete AlertDialog shows the locked cascade copy and calls DELETE with ?confirm=true, router.refresh() revalidates the RSC parent after each mutation. No SWR/TanStack — only fetch + refresh per D-21.</done>
</task>

</tasks>

<threat_model>
## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| browser → RSC | session cookie; auth() guard rejects unauthenticated |
| RSC → DB | listKnowledgeBasesForUser scoped by session.user.id (no IDOR — user can't read other users' KBs) |
| browser → POST /api/knowledge-bases | session cookie OR Bearer; Phase 27 D-07 enforces |
| browser → DELETE /api/knowledge-bases/[id]?confirm=true | session cookie OR Bearer; ?confirm=true required; ownership check on server |

## STRIDE Threat Register

| Threat ID | Category | Component | Disposition | Mitigation Plan |
|-----------|----------|-----------|-------------|-----------------|
| T-28-02-01 | Tampering (XSS) | KB name/description rendered in cards + AlertDialog | mitigate | React JSX auto-escapes; verified by grep `! dangerouslySetInnerHTML` in acceptance_criteria; user-supplied strings (`kb.name`, `kb.description`) never injected as HTML |
| T-28-02-02 | IDOR | KB list query | mitigate | `listKnowledgeBasesForUser(userId)` server helper WHERE-clauses on session.user.id; cannot enumerate other users' KBs; DELETE route enforces ownership server-side (Phase 27 D-08) |
| T-28-02-03 | Information Disclosure | Page accessible without auth | mitigate | `redirect("/auth/signin")` if `!session?.user?.id`; verified by acceptance_criteria grep |
| T-28-02-04 | CSRF | POST /api/knowledge-bases, DELETE /api/knowledge-bases/[id] | mitigate | Same-origin fetch from RSC-served page; NextAuth session cookie is httpOnly + SameSite=Lax (NextAuth default); no token-in-URL pattern |
| T-28-02-05 | Tampering | Client could call DELETE without `?confirm=true` | accept | Phase 27 D-17 server-side requires confirm=true; UI always includes it; even if a malicious client omits it, server returns 400 |
| T-28-02-06 | UX-security control | Accidental cascade delete | mitigate | AlertDialog with exact cascade counts (D-09 locked copy) gives the user a clear "{N} documents and {M} chunks" disclosure before confirmation |
| T-28-02-07 | Open Redirect | After delete, `router.refresh()` only revalidates current route | accept | No URL parameters consumed; no redirect target from user input |
</threat_model>

<verification>
- `npx tsc --noEmit` exits 0
- `npm run lint` exits 0
- All 3 client component files contain `'use client'` first directive
- Manual end-to-end (executor in `pnpm dev`):
  1. Visit `http://localhost:3000/settings/knowledge-bases` without signing in → redirected to `/auth/signin`
  2. Sign in, revisit → empty state with "No knowledge bases yet" heading
  3. Click "Create knowledge base" → Dialog opens → fill name "Smoke test KB" → Create → grid renders 1 card with "0 docs · 0 chunks · just now"
  4. Click trash icon → AlertDialog shows `Delete "Smoke test KB"? This will permanently remove 0 documents and 0 chunks. This cannot be undone.`
  5. Click Cancel → AlertDialog closes, card still there
  6. Click trash → Delete → grid returns to empty state
  7. Visit `/settings` → see "Knowledge Bases" section with "Manage Knowledge Bases →" link
</verification>

<success_criteria>
- KB-UI-04: list page with create modal and per-row delete button — full
- KB-UI-07 (no-KBs partition): empty state with locked copy — full
- D-07, D-09, D-11 (no-KBs slice), D-12, D-21 — full
- No regression to /settings landing page (existing API Keys + Default Model + Jurisdiction sections still render)
</success_criteria>

<output>
After completion, create `.planning/phases/28-canvas-integration-settings-ui/28-02-SUMMARY.md`. SUMMARY must list each artifact created + reference D-09 cascade-count copy and D-11 no-KBs empty state copy as verbatim implemented.
</output>

## Plan Ships
- **Decisions:** D-07, D-09, D-11 (no-KBs slice), D-12, D-21 (list page slice)
- **Requirements:** KB-UI-04 (full), KB-UI-07 (no-KBs partition — other empty states in Plan 05 + Plan 04)
