'use client'
import { useMemo, useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { FileText, Pencil } from 'lucide-react'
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
    const map: Record<string, { status: KbDocStatus; chunkCount: number | null; errorMessage?: string | null }> = {}
    for (const d of kb.documents) {
      map[d.id] = {
        status: d.status,
        chunkCount: d.chunkCount,
        errorMessage: d.errorMessage ?? undefined,
      }
    }
    return map
  }, [kb.documents])

  // D-13: single page-level EventSource, closed on unmount
  const live = useKbStatusStream(kb.id, initial)

  // Chunk drawer state — one drawer for the whole page (D-18)
  const [openDocId, setOpenDocId] = useState<string | null>(null)

  // D-08: inline rename state
  const router = useRouter()
  const [name, setName] = useState(kb.name)
  const [editingName, setEditingName] = useState(false)
  const [draftName, setDraftName] = useState(kb.name)
  const [renameError, setRenameError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)

  // Re-sync from server if the kb prop changes (e.g., router.refresh after upload)
  useEffect(() => {
    setName(kb.name)
  }, [kb.name])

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
        throw new Error((body as { error?: string }).error ?? `HTTP ${res.status}`)
      }
      setName(trimmed)
      setEditingName(false)
      router.refresh()
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Rename failed'
      setRenameError(msg)
      console.error('[kb rename]', msg)
    }
  }

  function cancelRename() {
    setDraftName(name)
    setEditingName(false)
    setRenameError(null)
  }

  return (
    <div className="space-y-8">
      {/* D-08: KB header with click-to-edit inline rename */}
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
                if (e.key === 'Enter') {
                  e.preventDefault()
                  void commitRename()
                } else if (e.key === 'Escape') {
                  e.preventDefault()
                  cancelRename()
                }
              }}
              maxLength={120}
              className="text-lg font-semibold text-foreground bg-background border border-border rounded-md px-2 py-1 min-w-[260px]"
              aria-label="Rename knowledge base"
            />
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              setDraftName(name)
              setEditingName(true)
            }}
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

      {/* Upload section */}
      <section>
        <h2 className="text-sm font-medium mb-3">Add documents</h2>
        <KbUploadTabs kbId={kb.id} />
      </section>

      {/* Document list */}
      <section>
        <h2 className="text-sm font-medium mb-3">
          Documents{' '}
          <span className="text-xs text-muted-foreground">({kb.documents.length})</span>
        </h2>

        {/* D-11: no-documents empty state — verbatim copy */}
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

      {/* D-18: single chunk drawer instance for the whole page */}
      <KbChunkDrawer kbId={kb.id} docId={openDocId} onClose={() => setOpenDocId(null)} />
    </div>
  )
}
