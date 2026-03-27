'use client'

import { memo, useCallback } from 'react'
import { Handle, Position, type NodeProps, useReactFlow } from '@xyflow/react'
import { Clock, Globe, MessageSquare } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface TriggerNodeData {
  type: 'chat' | 'cron' | 'webhook'
  enabled: boolean
  label?: string
}

const TRIGGER_OPTIONS = [
  { type: 'cron' as const, label: 'Cron', Icon: Clock, color: 'text-purple-400', activeBg: 'bg-purple-500/20' },
  { type: 'webhook' as const, label: 'Webhook', Icon: Globe, color: 'text-blue-400', activeBg: 'bg-blue-500/20' },
  { type: 'chat' as const, label: 'Chat', Icon: MessageSquare, color: 'text-green-400', activeBg: 'bg-green-500/20' },
] as const

const LABELS: Record<string, string> = {
  chat: 'Chat Trigger',
  cron: 'Cron Schedule',
  webhook: 'Webhook Entry',
}

export const TriggerNode = memo(({ id, data, selected }: NodeProps) => {
  const nodeData = data as unknown as TriggerNodeData
  const { setNodes } = useReactFlow()

  const handleTypeChange = useCallback(
    (newType: 'cron' | 'webhook' | 'chat') => {
      setNodes((nds) =>
        nds.map((n) =>
          n.id === id ? { ...n, data: { ...n.data, type: newType } } : n
        )
      )
    },
    [id, setNodes]
  )

  const label = nodeData.label || LABELS[nodeData.type] || 'Trigger'

  return (
    <div
      className={cn(
        'relative w-52 rounded-xl border bg-background shadow-lg transition-all duration-300',
        selected ? 'ring-2 ring-primary' : 'border-border'
      )}
    >
      {/* Header */}
      <div className="px-3 pt-3 pb-2">
        <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground leading-none mb-0.5">
          Workflow Start
        </p>
        <p className="text-sm font-semibold text-foreground">{label}</p>
      </div>

      {/* Type selector */}
      <div className="flex gap-1 px-3 pb-3">
        {TRIGGER_OPTIONS.map((opt) => {
          const isActive = nodeData.type === opt.type
          return (
            <button
              key={opt.type}
              type="button"
              onClick={() => handleTypeChange(opt.type)}
              className={cn(
                'flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 text-[10px] font-medium transition-colors cursor-pointer',
                isActive
                  ? `${opt.activeBg} ${opt.color}`
                  : 'bg-muted/40 text-muted-foreground hover:bg-muted'
              )}
            >
              <opt.Icon className="size-3" />
              {opt.label}
            </button>
          )
        })}
      </div>

      {/* OUT handle — triggers only have output */}
      <Handle
        type="source"
        position={Position.Right}
        id="out"
        style={{
          width: 14,
          height: 14,
          background: 'hsl(var(--primary))',
          border: '2px solid hsl(var(--background))',
          right: -7,
        }}
      />
    </div>
  )
})

TriggerNode.displayName = 'TriggerNode'
