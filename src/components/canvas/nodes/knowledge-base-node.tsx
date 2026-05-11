'use client'

import { memo } from 'react'
import { Handle, Position, type NodeProps } from '@xyflow/react'
import { Database } from 'lucide-react'
import type { KBRetrievalConfig } from '@/lib/knowledge-base/retriever'

export interface KnowledgeBaseNodeData {
  pluginId: 'knowledge-base'
  pluginName: string
  pluginColor: string  // stays #06b6d4 from manifest; not used for on-canvas badge
  pluginIcon: string
  status: 'idle' | 'pending' | 'running' | 'complete' | 'error'
  kbConfig?: KBRetrievalConfig
  /** Optional cached display name for the selected KB, hydrated by config panel (Plan 04) */
  selectedKbName?: string
}

function KnowledgeBaseNodeInner({ data: rawData, selected }: NodeProps) {
  const data = rawData as unknown as KnowledgeBaseNodeData
  const topK = data.kbConfig?.topK ?? 5
  const threshold = data.kbConfig?.similarityThreshold ?? 0.7
  const kbLabel = data.selectedKbName ?? (data.kbConfig?.knowledgeBaseId ? 'Knowledge base' : 'Pick a KB')
  return (
    <div
      className={`rounded-lg bg-muted border ${selected ? 'border-foreground' : 'border-border'} px-3 py-2 min-w-[220px] text-foreground`}
      data-testid="knowledge-base-node"
    >
      <Handle type="target" position={Position.Top} id="input" />
      <div className="flex items-center gap-2 text-sm font-medium">
        <Database className="h-4 w-4" />
        <span>Knowledge Base</span>
      </div>
      <div className="mt-1 text-xs text-muted-foreground truncate">{kbLabel}</div>
      <div className="mt-0.5 text-[10px] text-muted-foreground">topK {topK} · threshold {threshold}</div>
      <Handle type="source" position={Position.Bottom} id="output" />
    </div>
  )
}
export const KnowledgeBaseNode = memo(KnowledgeBaseNodeInner)
export default KnowledgeBaseNode
