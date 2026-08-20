'use client'

// Connector node card body: the 3 remapped slots (name, action selector
// synced with Advanced Settings, read-only auth status pill).

import { Plug, CheckCircle2, AlertCircle } from 'lucide-react'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { ConnectorConfig } from '@/lib/execution/connector-executor'
import type { ConnectorMeta } from '@/lib/canvas/connector-meta'

interface ConnectorNodeBodyProps {
  pluginColor: string
  pluginName: string | null
  meta: ConnectorMeta | null | undefined
  config: ConnectorConfig
  onActionChange: (action: string) => void
}

export function ConnectorNodeBody({ pluginColor, pluginName, meta, config, onActionChange }: ConnectorNodeBodyProps) {
  const hasAuth = Object.values(config.auth).some((v) => !!v)
  return (
    <div className="nodrag mt-1 space-y-1.5">
      {/* Slot 1: Connector name (static label with icon) */}
      <div className="flex items-center gap-1.5 rounded-md border border-border px-2 h-7">
        <Plug className="size-3 shrink-0" style={{ color: pluginColor }} />
        <span className="text-xs font-medium truncate">
          {meta?.label ?? pluginName ?? 'Connector'}
        </span>
      </div>

      {/* Slot 2: Action selector (synced with Advanced Settings) */}
      {meta && meta.actions.length > 0 ? (
        <Select value={config.action || undefined} onValueChange={onActionChange}>
          <SelectTrigger size="sm" className="nodrag nowheel w-full text-xs h-7">
            <SelectValue placeholder="Select action…" />
          </SelectTrigger>
          <SelectContent>
            {meta.actions.map((a) => (
              <SelectItem key={a.value} value={a.value} className="text-xs">
                {a.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : (
        <div className="flex items-center gap-1.5 rounded-md border border-dashed border-border px-2 h-7">
          <span className="text-[10px] text-muted-foreground truncate">
            Configure in settings
          </span>
        </div>
      )}

      {/* Slot 3: Auth status pill (read-only) */}
      <div
        className={`flex items-center gap-1.5 rounded-md border px-2 h-7 ${
          hasAuth
            ? 'border-green-800/40 bg-green-950/20'
            : 'border-amber-800/40 bg-amber-950/20'
        }`}
      >
        {hasAuth ? (
          <>
            <CheckCircle2 className="size-3 text-green-400 shrink-0" />
            <span className="text-[10px] text-green-400 font-medium truncate">Connected</span>
          </>
        ) : (
          <>
            <AlertCircle className="size-3 text-amber-400 shrink-0" />
            <span className="text-[10px] text-amber-400 font-medium truncate">Not connected</span>
          </>
        )}
      </div>
    </div>
  )
}
