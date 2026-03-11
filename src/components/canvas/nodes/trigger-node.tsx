'use client'

import { memo } from 'react'
import { Handle, Position, type NodeProps } from '@xyflow/react'
import { Zap, Clock, Globe, MessageSquare } from 'lucide-react'

export interface TriggerNodeData {
  type: 'chat' | 'cron' | 'webhook'
  enabled: boolean
  label?: string
}

const ICONS = {
  chat: MessageSquare,
  cron: Clock,
  webhook: Globe,
}

const LABELS = {
  chat: 'Chat Trigger',
  cron: 'Cron Schedule',
  webhook: 'Webhook Entry',
}

export const TriggerNode = memo(({ data, selected }: NodeProps) => {
  const nodeData = data as unknown as TriggerNodeData
  const Icon = ICONS[nodeData.type] || Zap
  const label = nodeData.label || LABELS[nodeData.type] || 'Trigger'

  return (
    <div className={`relative px-4 py-3 rounded-xl border bg-background shadow-lg transition-all duration-300 ${selected ? 'ring-2 ring-primary' : 'border-border'}`}>
      <div className="flex items-center gap-3">
        <div className="size-8 rounded-lg bg-primary/10 flex items-center justify-center">
          <Icon className="size-4 text-primary" />
        </div>
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground leading-none mb-1">
            Workflow Start
          </p>
          <p className="text-sm font-semibold text-foreground">
            {label}
          </p>
        </div>
      </div>

      {/* OUT handle — triggers only have output */}
      <Handle
        type="source"
        position={Position.Right}
        id="out"
        style={{
          width: 10,
          height: 10,
          background: 'hsl(var(--primary))',
          border: '2px solid hsl(var(--background))',
          right: -5,
        }}
      />
    </div>
  )
})

TriggerNode.displayName = 'TriggerNode'
