'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Eye, RefreshCw, Trash2, FileText } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from '@/components/ui/alert-dialog'
import { KbStatusBadge, type KbDocStatus } from './kb-status-badge'
import type { KbDocumentRow as KbDocumentRowData } from '@/lib/knowledge-base/detail'
import type { KbStatusInfo } from './use-kb-status-stream'

interface Props {
  kbId: string
  doc: KbDocumentRowData
  live?: KbStatusInfo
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
      // Phase 27 D-18: document DELETE has NO ?confirm=true param
      const res = await fetch(`/api/knowledge-bases/${kbId}/documents/${doc.id}`, {
        method: 'DELETE',
        credentials: 'same-origin',
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({ error: `HTTP ${res.status}` }))
        throw new Error((body as { error?: string }).error ?? `HTTP ${res.status}`)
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
        throw new Error((body as { error?: string }).error ?? `HTTP ${res.status}`)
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
        <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground flex-wrap">
          <KbStatusBadge status={status} />
          {chunkCount != null && <span>· {chunkCount} chunks</span>}
          {status === 'failed' && errorMessage && (
            <span className="text-destructive truncate">· {errorMessage}</span>
          )}
          {error && <span className="text-destructive">· {error}</span>}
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

        {/* D-17: Reindex affordance shown only for URL sources (Phase 27 D-15: file sources return 400) */}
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
              {/* D-10: smaller-scope copy than KB delete */}
              {`Delete "${doc.sourceRef}"? This removes its chunks from the knowledge base.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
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
