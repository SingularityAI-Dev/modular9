'use client'

import { memo, useCallback, useState } from 'react'
import { Handle, Position, type NodeProps, useReactFlow } from '@xyflow/react'
import { Clock, Globe, MessageSquare, Settings } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useCanvasStore } from '@/lib/canvas/store'
import { useShallow } from 'zustand/react/shallow'
import {
  TriggerSettingsDialog,
  type TriggerConfig,
} from './trigger-settings-dialog'

export interface TriggerNodeData {
  type: 'chat' | 'cron' | 'webhook'
  enabled: boolean
  label?: string
  triggerConfig?: TriggerConfig
  /** Execution status — updated live by the runner; may be absent on older persisted nodes. */
  status?: 'idle' | 'pending' | 'running' | 'complete' | 'error'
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

const HANDLE_COLORS: Record<string, string> = {
  cron: '#a855f7',
  webhook: '#3b82f6',
  chat: '#22c55e',
}

function getTriggerRingClass(status: TriggerNodeData['status']): string {
  if (status === 'running') return 'node-ring-running'
  if (status === 'error') return 'node-ring-error'
  if (status === 'complete') return 'node-ring-complete'
  return ''
}

export const TriggerNode = memo(({ id, data, selected }: NodeProps) => {
  const nodeData = data as unknown as TriggerNodeData
  const { setNodes } = useReactFlow()
  const [settingsOpen, setSettingsOpen] = useState(false)

  const workflowId = useCanvasStore(useShallow((s) => s.workflow.id))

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

  const handleConfigSave = useCallback(
    (config: TriggerConfig) => {
      setNodes((nds) =>
        nds.map((n) =>
          n.id === id
            ? { ...n, data: { ...n.data, triggerConfig: config } }
            : n
        )
      )
    },
    [id, setNodes]
  )

  const label = nodeData.label || LABELS[nodeData.type] || 'Trigger'
  const triggerConfig = nodeData.triggerConfig ?? {}

  // Show a brief summary of the config below the type selector
  const configSummary = getConfigSummary(nodeData.type, triggerConfig)
  const triggerColor = HANDLE_COLORS[nodeData.type] ?? '#22c55e'
  const ringClass = getTriggerRingClass(nodeData.status)

  return (
    <>
      <div
        className={['relative w-52 rounded-xl border border-border bg-background shadow-lg transition-all duration-300', ringClass].filter(Boolean).join(' ')}
        style={selected && !ringClass ? {
          boxShadow: `0 0 0 1.5px ${triggerColor}44, 0 0 8px 0 ${triggerColor}22`,
        } : undefined}
      >
        {/* Header */}
        <div className="px-3 pt-3 pb-2 flex items-start justify-between">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground leading-none mb-0.5">
              Workflow Start
            </p>
            <p className="text-sm font-semibold text-foreground">{label}</p>
          </div>

          {/* Settings gear icon */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              setSettingsOpen(true)
            }}
            className="mt-0.5 rounded-md p-1 text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors cursor-pointer"
            title="Trigger settings"
          >
            <Settings className="size-3.5" />
          </button>
        </div>

        {/* Type selector */}
        <div className="flex gap-1 px-3 pb-2">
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

        {/* Config summary */}
        {configSummary && (
          <div className="px-3 pb-3">
            <p className="text-[10px] text-muted-foreground truncate">{configSummary}</p>
          </div>
        )}

        {/* If no config summary, add bottom padding */}
        {!configSummary && <div className="pb-1" />}

        {/* OUT handle — triggers only have output */}
        <Handle
          type="source"
          position={Position.Right}
          id="out"
          style={{
            width: 14,
            height: 14,
            background: HANDLE_COLORS[nodeData.type] ?? '#22c55e',
            border: '2px solid hsl(var(--background))',
            right: -7,
            transition: 'background 0.2s ease',
          }}
        />
      </div>

      {/* Settings dialog */}
      <TriggerSettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        triggerType={nodeData.type}
        config={triggerConfig}
        onSave={handleConfigSave}
        workflowId={workflowId}
      />
    </>
  )
})

TriggerNode.displayName = 'TriggerNode'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function getConfigSummary(type: string, config: TriggerConfig): string | null {
  if (type === 'cron' && config.cronPattern) {
    return config.cronLabel || config.cronPattern
  }
  if (type === 'webhook' && config.webhookUrl) {
    return 'Webhook active'
  }
  if (type === 'chat' && config.chatPrompt) {
    // Show first ~40 chars of the prompt
    const trimmed = config.chatPrompt.trim()
    return trimmed.length > 40 ? trimmed.slice(0, 40) + '…' : trimmed
  }
  return null
}
