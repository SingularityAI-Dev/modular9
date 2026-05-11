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
