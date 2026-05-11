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
const MAX_CHUNKS = 200 // D-20: fall back to "Showing first 200" notice for very large docs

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
        const res = await fetch(
          `/api/knowledge-bases/${kbId}/documents/${docId}/chunks?limit=${MAX_CHUNKS}`,
          { credentials: 'same-origin' },
        )
        if (!res.ok) {
          const body = await res.json().catch(() => ({ error: `HTTP ${res.status}` }))
          throw new Error((body as { error?: string }).error ?? `HTTP ${res.status}`)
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
    return () => {
      cancelled = true
    }
  }, [kbId, docId])

  // Esc key closes drawer (D-18 — mirrors live-preview-drawer pattern)
  useEffect(() => {
    if (!docId) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [docId, onClose])

  if (!docId) return null

  const total = chunks && chunks.length > 0 ? chunks[0].total : 0
  const showingFirstN = total > MAX_CHUNKS

  return (
    <>
      {/* Backdrop — click closes drawer (D-18) */}
      <div
        className="fixed inset-0 bg-black/40 z-40"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer — slides in from right (D-18) */}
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

          {/* D-11: no-chunks empty state — verbatim copy */}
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
              {/* D-20: pagination fallback notice */}
              {showingFirstN && (
                <p className="text-xs text-muted-foreground">
                  Showing first {MAX_CHUNKS} of {total} chunks.
                </p>
              )}

              {chunks.map((c) => {
                const isExpanded = expanded.has(c.id)
                // D-19: first ~200 chars preview; click row to expand to full text
                const display =
                  isExpanded || c.text.length <= PREVIEW_CHARS
                    ? c.text
                    : c.text.slice(0, PREVIEW_CHARS) + '…'

                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      const next = new Set(expanded)
                      if (next.has(c.id)) next.delete(c.id)
                      else next.add(c.id)
                      setExpanded(next)
                    }}
                    className="block w-full text-left rounded-md border border-border p-3 hover:bg-muted transition-colors"
                  >
                    {/* D-19: Chunk X of Y · sourceRef */}
                    <p className="text-xs text-muted-foreground mb-1">
                      Chunk {c.position} of {c.total} · {c.sourceRef}
                    </p>
                    {/* T-28-05-02: plain text via JSX — whitespace-pre-wrap preserves linebreaks
                        but does NOT interpret HTML; no dangerouslySetInnerHTML */}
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
