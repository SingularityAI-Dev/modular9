'use client'

// Knowledge-base section of the settings dialog: pick/create a KB, ingest a
// document, tune retrieval. Owns the KB list + ingest state (not needed by
// Save); the retrieval config lives in the dialog shell so Save can persist
// it. Fetches the KB list on mount (mount == dialog open; Radix unmounts
// dialog content when closed).

import { useEffect, useState, useCallback } from 'react'
import { Database, Plus, Loader2, CheckCircle, AlertCircle, Upload } from 'lucide-react'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Slider } from '@/components/ui/slider'
import type { KBRetrievalConfig } from '@/lib/knowledge-base/retriever'
import {
  DEFAULT_NODE_FAILURE_POLICY,
  type NodeFailurePolicy,
} from '@/lib/execution/node-failure-policy'
import { getErrorMessage } from '@/lib/error-message'

interface KBConfigSectionProps {
  config: KBRetrievalConfig
  onConfigChange: (updater: (c: KBRetrievalConfig) => KBRetrievalConfig) => void
}

export function KBConfigSection({ config, onConfigChange }: KBConfigSectionProps) {
  const [knowledgeBases, setKnowledgeBases] = useState<Array<{ id: string; name: string; chunkCount: number }>>([])
  const [kbLoading, setKbLoading] = useState(false)
  const [newKbName, setNewKbName] = useState('')
  const [ingestFile, setIngestFile] = useState<File | null>(null)
  const [ingestStatus, setIngestStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle')
  const [ingestMessage, setIngestMessage] = useState('')

  const fetchKnowledgeBases = useCallback(async () => {
    setKbLoading(true)
    try {
      const res = await fetch('/api/knowledge-bases')
      const data = await res.json()
      setKnowledgeBases(data.bases ?? [])
    } catch {
      setKnowledgeBases([])
    } finally {
      setKbLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchKnowledgeBases()
  }, [fetchKnowledgeBases])

  async function handleCreateKB() {
    if (!newKbName.trim()) return
    try {
      const res = await fetch('/api/knowledge-bases', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newKbName.trim() }),
      })
      const data = await res.json()
      if (data.knowledgeBase) {
        setKnowledgeBases((prev) => [...prev, data.knowledgeBase])
        onConfigChange((c) => ({ ...c, knowledgeBaseId: data.knowledgeBase.id }))
        setNewKbName('')
      }
    } catch {
      // Non-fatal
    }
  }

  async function handleIngest() {
    if (!ingestFile || !config.knowledgeBaseId) return
    setIngestStatus('loading')
    setIngestMessage('')
    try {
      const formData = new FormData()
      formData.append('file', ingestFile)
      const res = await fetch(`/api/knowledge-bases/${config.knowledgeBaseId}/documents`, {
        method: 'POST',
        body: formData,
      })
      const data = await res.json()
      if (res.ok) {
        setIngestStatus('success')
        setIngestMessage(`File queued for ingestion (id: ${data.documentId})`)
        setIngestFile(null)
        fetchKnowledgeBases() // refresh counts
      } else {
        setIngestStatus('error')
        setIngestMessage(data.error ?? 'Ingestion failed')
      }
    } catch (err) {
      setIngestStatus('error')
      setIngestMessage(getErrorMessage(err) || 'Ingestion failed')
    }
  }

  return (
    <section className="space-y-3">
      <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
        <Database className="size-3 text-cyan-400" />
        Knowledge Base
      </h4>

      {/* KB Selector */}
      <div className="space-y-1.5">
        <Label className="text-sm">Select Knowledge Base</Label>
        {kbLoading ? (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="size-3 animate-spin" /> Loading...
          </div>
        ) : (
          <Select
            value={config.knowledgeBaseId || undefined}
            onValueChange={(id) => onConfigChange((c) => ({ ...c, knowledgeBaseId: id }))}
          >
            <SelectTrigger className="h-8 text-xs">
              <SelectValue placeholder="Select a knowledge base..." />
            </SelectTrigger>
            <SelectContent>
              {knowledgeBases.map((kb) => (
                <SelectItem key={kb.id} value={kb.id} className="text-xs">
                  {kb.name} ({kb.chunkCount} chunks)
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>

      {/* Create New KB */}
      <div className="flex gap-1.5">
        <Input
          value={newKbName}
          onChange={(e) => setNewKbName(e.target.value)}
          placeholder="New knowledge base name"
          className="h-8 text-xs flex-1"
          onKeyDown={(e) => e.key === 'Enter' && handleCreateKB()}
        />
        <Button
          size="sm"
          variant="outline"
          onClick={handleCreateKB}
          disabled={!newKbName.trim()}
          className="text-xs shrink-0"
        >
          <Plus className="size-3 mr-1" /> Create
        </Button>
      </div>

      {/* Ingest Documents */}
      {config.knowledgeBaseId && (
        <div className="space-y-2 rounded-md border border-border p-3">
          <Label className="text-sm flex items-center gap-1.5">
            <Upload className="size-3" /> Ingest Document
          </Label>
          <input
            type="file"
            accept=".pdf,.txt,.md,.mdx,.csv,.json,.log,.yml,.yaml,.xml,.html"
            onChange={(e) => setIngestFile(e.target.files?.[0] ?? null)}
            className="text-xs file:mr-2 file:py-1 file:px-3 file:rounded-md file:border-0 file:text-xs file:bg-muted file:text-muted-foreground"
          />
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={handleIngest}
              disabled={!ingestFile || ingestStatus === 'loading'}
              className="text-xs"
            >
              {ingestStatus === 'loading' ? (
                <Loader2 className="size-3 animate-spin mr-1" />
              ) : (
                <Upload className="size-3 mr-1" />
              )}
              Upload & Embed
            </Button>
            {ingestStatus === 'success' && (
              <span className="flex items-center gap-1 text-xs text-green-400">
                <CheckCircle className="size-3" /> {ingestMessage}
              </span>
            )}
            {ingestStatus === 'error' && (
              <span className="flex items-center gap-1 text-xs text-red-400">
                <AlertCircle className="size-3" /> {ingestMessage}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Retrieval Settings */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label className="text-sm">Top-K Chunks</Label>
          <span className="text-xs tabular-nums text-muted-foreground">{config.topK}</span>
        </div>
        <Slider
          value={[config.topK]}
          onValueChange={([v]) => onConfigChange((c) => ({ ...c, topK: v }))}
          min={1}
          max={10}
          step={1}
        />
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label className="text-sm">Similarity Threshold</Label>
          <span className="text-xs tabular-nums text-muted-foreground">
            {config.similarityThreshold.toFixed(2)}
          </span>
        </div>
        <Slider
          value={[config.similarityThreshold]}
          onValueChange={([v]) => onConfigChange((c) => ({ ...c, similarityThreshold: v }))}
          min={0}
          max={1}
          step={0.05}
        />
      </div>

      <div className="space-y-1.5">
        <Label className="text-sm">Context Position</Label>
        <Select
          value={config.contextPosition}
          onValueChange={(v) => onConfigChange((c) => ({ ...c, contextPosition: v as 'before' | 'after' | 'replace' }))}
        >
          <SelectTrigger className="h-8 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="before" className="text-xs">Before input (prepend)</SelectItem>
            <SelectItem value="after" className="text-xs">After input (append)</SelectItem>
            <SelectItem value="replace" className="text-xs">Replace input</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-1.5">
        <Label className="text-sm">On Retrieval Failure</Label>
        <Select
          value={config.onFailure ?? DEFAULT_NODE_FAILURE_POLICY}
          onValueChange={(v) => onConfigChange((c) => ({ ...c, onFailure: v as NodeFailurePolicy }))}
        >
          <SelectTrigger className="h-8 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="halt" className="text-xs">Stop the run (default)</SelectItem>
            <SelectItem value="continue" className="text-xs">Continue without context</SelectItem>
          </SelectContent>
        </Select>
        <p className="text-[11px] leading-snug text-muted-foreground">
          {(config.onFailure ?? DEFAULT_NODE_FAILURE_POLICY) === 'halt'
            ? 'A retrieval failure stops the run and is attributed to this node, matching connector behaviour.'
            : 'Downstream specialists will run with no retrieved context, so the run can finish with ungrounded output.'}
        </p>
      </div>
    </section>
  )
}
