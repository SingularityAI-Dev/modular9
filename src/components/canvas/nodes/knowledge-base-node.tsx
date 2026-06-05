'use client'

import { memo } from 'react'
import { Handle, Position, NodeToolbar, type NodeProps } from '@xyflow/react'
import { Database } from 'lucide-react'
import Link from 'next/link'
import type { KBRetrievalConfig } from '@/lib/knowledge-base/retriever'
import { DEFAULT_KB_TOP_K, DEFAULT_KB_SIMILARITY_THRESHOLD } from '@/lib/knowledge-base/constants'
import { KnowledgeBaseConfigPanel } from './knowledge-base-config-panel'
import { useCanvasStore } from '@/lib/canvas/store'

export interface KnowledgeBaseNodeData {
  pluginId: 'knowledge-base'
  pluginName: string
  pluginColor: string  // stays #06b6d4 from manifest; not used for on-canvas badge
  pluginIcon: string
  status: 'idle' | 'pending' | 'running' | 'complete' | 'error'
  kbConfig?: KBRetrievalConfig
  /** Optional cached display name for the selected KB, hydrated by config panel */
  selectedKbName?: string
}

function getKBRingClass(
  status: KnowledgeBaseNodeData['status'],
  hasCritical: boolean
): string {
  if (status === 'running') return 'node-ring-running'
  if (status === 'error' || hasCritical) return 'node-ring-error'
  if (status === 'complete') return 'node-ring-complete'
  return ''
}

function KnowledgeBaseNodeInner({ id, data: rawData, selected }: NodeProps) {
  const data = rawData as unknown as KnowledgeBaseNodeData
  // SSOT per CLAUDE.md — defaults imported from src/lib/knowledge-base/constants.ts.
  // NEVER hardcode 5 / 0.7 here; if the defaults change, change them ONCE in constants.ts.
  const topK = data.kbConfig?.topK ?? DEFAULT_KB_TOP_K
  const threshold = data.kbConfig?.similarityThreshold ?? DEFAULT_KB_SIMILARITY_THRESHOLD
  const kbLabel = data.selectedKbName ?? (data.kbConfig?.knowledgeBaseId ? 'Knowledge base' : 'Pick a KB')

  const flags = useCanvasStore((s) => s.nodeFlags.get(id))
  const hasCritical = flags?.some((f) => f.severity === 'critical') ?? false
  const ringClass = getKBRingClass(data.status, hasCritical)

  return (
    <div
      className={[`rounded-lg bg-muted border ${selected ? 'border-foreground' : 'border-border'} px-3 py-2 min-w-[220px] text-foreground`, ringClass].filter(Boolean).join(' ')}
      data-testid="knowledge-base-node"
    >
      <NodeToolbar isVisible={selected} position={Position.Right}>
        <KnowledgeBaseConfigPanel nodeId={id} kbConfig={data.kbConfig} />
      </NodeToolbar>
      <Handle type="target" position={Position.Top} id="input" />
      <div className="flex items-center gap-2 text-sm font-medium">
        <Database className="h-4 w-4" />
        <span>Knowledge Base</span>
      </div>
      <div className="mt-1 text-xs text-muted-foreground truncate">{kbLabel}</div>
      <div className="mt-0.5 text-[10px] text-muted-foreground">topK {topK} · threshold {threshold}</div>
      {!data.kbConfig?.knowledgeBaseId && (
        <div className="px-3 py-2 text-xs text-muted-foreground border-t border-border/40">
          Pick a knowledge base or{' '}
          <Link
            href="/settings/knowledge-bases"
            className="underline underline-offset-2 hover:text-foreground"
          >
            create one in Settings
          </Link>
        </div>
      )}
      <Handle type="source" position={Position.Bottom} id="output" />
    </div>
  )
}
export const KnowledgeBaseNode = memo(KnowledgeBaseNodeInner)
export default KnowledgeBaseNode
