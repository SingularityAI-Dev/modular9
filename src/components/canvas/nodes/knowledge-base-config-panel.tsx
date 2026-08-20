'use client'
import { useEffect, useState, useCallback } from 'react'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { useCanvasStore } from '@/lib/canvas/store'
import { DEFAULT_KB_TOP_K, DEFAULT_KB_SIMILARITY_THRESHOLD } from '@/lib/knowledge-base/constants'
import type { KBRetrievalConfig } from '@/lib/knowledge-base/retriever'

interface KbOption {
  id: string
  name: string
  documentCount: number
}

interface Props {
  nodeId: string
  kbConfig?: KBRetrievalConfig
}

// D-04: contextPosition is hidden from UI and always "before".
// D-05: queryOverride empty string -> undefined so worker falls back to nodeInput.
function mergeKbConfig(
  current: KBRetrievalConfig | undefined,
  patch: Partial<KBRetrievalConfig>,
): KBRetrievalConfig {
  const merged: KBRetrievalConfig = {
    knowledgeBaseId: patch.knowledgeBaseId ?? current?.knowledgeBaseId ?? '',
    topK: patch.topK ?? current?.topK ?? DEFAULT_KB_TOP_K,
    similarityThreshold: patch.similarityThreshold ?? current?.similarityThreshold ?? DEFAULT_KB_SIMILARITY_THRESHOLD,
    contextPosition: 'before',
  }
  const rawOverride = patch.queryOverride !== undefined ? patch.queryOverride : current?.queryOverride
  if (rawOverride && rawOverride.trim().length > 0) {
    merged.queryOverride = rawOverride
  }
  return merged
}

// KB dropdown with its loading / error / empty states.
function KbSelectField({
  nodeId,
  loading,
  loadError,
  options,
  selectedId,
  onSelect,
}: {
  nodeId: string
  loading: boolean
  loadError: string | null
  options: Array<{ id: string; name: string; documentCount: number }>
  selectedId: string
  onSelect: (id: string) => void
}) {
  if (loading) return <p className="text-xs text-muted-foreground">Loading…</p>
  if (loadError) return <p className="text-xs text-destructive">Failed to load: {loadError}</p>
  if (options.length === 0) {
    return (
      <p className="text-xs text-muted-foreground">
        No knowledge bases yet. Create one in Settings → Knowledge Bases.
      </p>
    )
  }
  return (
    <Select value={selectedId || undefined} onValueChange={onSelect}>
      <SelectTrigger id={`kb-select-${nodeId}`}>
        <SelectValue placeholder="Pick a knowledge base" />
      </SelectTrigger>
      <SelectContent>
        {options.map((opt) => (
          <SelectItem key={opt.id} value={opt.id}>
            {opt.name} ({opt.documentCount} docs)
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function KnowledgeBaseConfigPanel({ nodeId, kbConfig }: Props) {
  const updateNodeData = useCanvasStore((s) => s.updateNodeData)
  const [options, setOptions] = useState<KbOption[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const res = await fetch('/api/knowledge-bases', { credentials: 'same-origin' })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const body = (await res.json()) as { bases: KbOption[] }
        if (!cancelled) setOptions(body.bases ?? [])
      } catch (err) {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : 'Failed to load')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => { cancelled = true }
  }, [])

  const writeConfig = useCallback(
    (patch: Partial<KBRetrievalConfig>) => {
      const merged = mergeKbConfig(kbConfig, patch)
      // Cache the selected KB name for the on-canvas badge body
      const selectedKbName = options.find((o) => o.id === merged.knowledgeBaseId)?.name
      updateNodeData(nodeId, { kbConfig: merged, ...(selectedKbName ? { selectedKbName } : {}) })
    },
    [kbConfig, nodeId, options, updateNodeData],
  )

  const topK = kbConfig?.topK ?? DEFAULT_KB_TOP_K
  const threshold = kbConfig?.similarityThreshold ?? DEFAULT_KB_SIMILARITY_THRESHOLD
  const queryOverride = kbConfig?.queryOverride ?? ''
  const selectedId = kbConfig?.knowledgeBaseId ?? ''

  return (
    <div
      className="bg-popover border border-border rounded-md p-4 shadow-md w-80 space-y-4"
      data-testid="kb-config-panel"
    >
      <div className="space-y-1.5">
        <Label htmlFor={`kb-select-${nodeId}`}>Knowledge base</Label>
        <KbSelectField
          nodeId={nodeId}
          loading={loading}
          loadError={loadError}
          options={options}
          selectedId={selectedId}
          onSelect={(value) => writeConfig({ knowledgeBaseId: value })}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor={`kb-topk-${nodeId}`}>topK</Label>
          <Input
            id={`kb-topk-${nodeId}`}
            type="number"
            min={1}
            max={50}
            step={1}
            value={topK}
            onChange={(e) => {
              const n = parseInt(e.target.value, 10)
              if (Number.isFinite(n) && n >= 1 && n <= 50) writeConfig({ topK: n })
            }}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`kb-thresh-${nodeId}`}>Threshold</Label>
          <Input
            id={`kb-thresh-${nodeId}`}
            type="number"
            min={0}
            max={1}
            step={0.05}
            value={threshold}
            onChange={(e) => {
              const n = parseFloat(e.target.value)
              if (Number.isFinite(n) && n >= 0 && n <= 1) writeConfig({ similarityThreshold: n })
            }}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={`kb-override-${nodeId}`}>Query override (optional)</Label>
        <Textarea
          id={`kb-override-${nodeId}`}
          rows={2}
          maxLength={500}
          placeholder="Used verbatim as the retrieval query. Leave empty to use the upstream node output."
          value={queryOverride}
          onChange={(e) => writeConfig({ queryOverride: e.target.value })}
        />
      </div>
    </div>
  )
}
