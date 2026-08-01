'use client'

import { useState, useEffect, useCallback } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Copy, Check } from 'lucide-react'
import { CRON_PRESETS } from '@/lib/triggers/cron-presets'
import { getErrorMessage } from '@/lib/error-message'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface TriggerConfig {
  /** Cron schedule pattern (e.g. "0 9 * * 1") */
  cronPattern?: string
  /** Human-readable cron label (e.g. "Weekly on Monday") */
  cronLabel?: string
  /** Chat trigger prompt — sent as payload when Run is clicked */
  chatPrompt?: string
  /** DB trigger ID — set after first save/sync */
  triggerId?: string
  /** Webhook URL — populated after trigger is created */
  webhookUrl?: string
  /** Webhook secret — populated after trigger is created */
  webhookSecret?: string
}

interface TriggerSettingsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  triggerType: 'cron' | 'webhook' | 'chat'
  config: TriggerConfig
  onSave: (config: TriggerConfig) => void
  /** Current workflow ID — null if unsaved */
  workflowId: string | null
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function TriggerSettingsDialog({
  open,
  onOpenChange,
  triggerType,
  config,
  onSave,
  workflowId,
}: TriggerSettingsDialogProps) {
  const [localConfig, setLocalConfig] = useState<TriggerConfig>(config)
  const [copiedField, setCopiedField] = useState<string | null>(null)
  const [syncing, setSyncing] = useState(false)
  const [syncError, setSyncError] = useState<string | null>(null)

  // Reset local state when dialog opens or config changes externally
  useEffect(() => {
    if (open) {
      setLocalConfig(config)
      setSyncError(null)
    }
  }, [open, config])

  const copyToClipboard = useCallback((text: string, field: string) => {
    navigator.clipboard.writeText(text)
    setCopiedField(field)
    setTimeout(() => setCopiedField(null), 2000)
  }, [])

  // Sync trigger to DB (create or update)
  const syncTriggerToDb = useCallback(async (cfg: TriggerConfig) => {
    if (!workflowId) return cfg

    setSyncing(true)
    setSyncError(null)

    try {
      if (cfg.triggerId) {
        // Update existing trigger
        const res = await fetch('/api/triggers', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            triggerId: cfg.triggerId,
            config: triggerType === 'cron' ? { pattern: cfg.cronPattern } : {},
          }),
        })
        if (!res.ok) {
          // If trigger was deleted externally, create a new one
          if (res.status === 404) {
            return syncTriggerToDb({ ...cfg, triggerId: undefined })
          }
          throw new Error('Failed to update trigger')
        }
        const data = await res.json()
        return {
          ...cfg,
          triggerId: data.trigger.id,
          ...(triggerType === 'webhook' && {
            webhookUrl: data.trigger.webhookUrl,
            webhookSecret: data.trigger.config?.webhookSecret,
          }),
        }
      } else {
        // Create new trigger
        const res = await fetch('/api/triggers', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            workflowId,
            type: triggerType,
            config: triggerType === 'cron' ? { pattern: cfg.cronPattern } : {},
          }),
        })
        if (!res.ok) throw new Error('Failed to create trigger')
        const data = await res.json()
        return {
          ...cfg,
          triggerId: data.trigger.id,
          ...(triggerType === 'webhook' && {
            webhookUrl: data.trigger.webhookUrl,
            webhookSecret: data.trigger.config?.webhookSecret,
          }),
        }
      }
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Sync failed')
      return cfg
    } finally {
      setSyncing(false)
    }
  }, [workflowId, triggerType])

  const handleSave = useCallback(async () => {
    let finalConfig = localConfig

    // For cron and webhook, sync to DB if workflow is saved
    if (triggerType !== 'chat' && workflowId) {
      finalConfig = await syncTriggerToDb(localConfig)
    }

    onSave(finalConfig)
    onOpenChange(false)
  }, [localConfig, triggerType, workflowId, syncTriggerToDb, onSave, onOpenChange])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {triggerType === 'cron' && 'Cron Schedule Settings'}
            {triggerType === 'webhook' && 'Webhook Settings'}
            {triggerType === 'chat' && 'Chat Trigger Input'}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 pt-2">
          {/* ---- CRON ---- */}
          {triggerType === 'cron' && (
            <CronSettings
              config={localConfig}
              onChange={setLocalConfig}
            />
          )}

          {/* ---- WEBHOOK ---- */}
          {triggerType === 'webhook' && (
            <WebhookSettings
              config={localConfig}
              workflowId={workflowId}
              copiedField={copiedField}
              onCopy={copyToClipboard}
            />
          )}

          {/* ---- CHAT ---- */}
          {triggerType === 'chat' && (
            <ChatSettings
              config={localConfig}
              onChange={setLocalConfig}
            />
          )}

          {/* Sync error */}
          {syncError && (
            <p className="text-xs text-red-400">{syncError}</p>
          )}

          {/* Save / Close */}
          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={handleSave}
              disabled={syncing}
            >
              {syncing ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

// ---------------------------------------------------------------------------
// Cron Settings Panel
// ---------------------------------------------------------------------------

function CronSettings({
  config,
  onChange,
}: {
  config: TriggerConfig
  onChange: (c: TriggerConfig) => void
}) {
  const isCustom = !CRON_PRESETS.some((p) => p.pattern === config.cronPattern)

  return (
    <>
      <div className="space-y-2">
        <Label className="text-xs">Schedule Preset</Label>
        <Select
          value={isCustom ? 'custom' : config.cronPattern ?? ''}
          onValueChange={(val) => {
            if (val === 'custom') {
              onChange({ ...config, cronPattern: config.cronPattern || '', cronLabel: 'Custom' })
            } else {
              const preset = CRON_PRESETS.find((p) => p.pattern === val)
              onChange({ ...config, cronPattern: val, cronLabel: preset?.label ?? val })
            }
          }}
        >
          <SelectTrigger className="h-8 text-xs">
            <SelectValue placeholder="Select a schedule…" />
          </SelectTrigger>
          <SelectContent>
            {CRON_PRESETS.map((p) => (
              <SelectItem key={p.pattern} value={p.pattern} className="text-xs">
                {p.label} <span className="text-muted-foreground ml-1">({p.pattern})</span>
              </SelectItem>
            ))}
            <SelectItem value="custom" className="text-xs">
              Custom expression…
            </SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <Label className="text-xs">Cron Expression</Label>
        <Input
          className="h-8 text-xs font-mono"
          placeholder="* * * * *"
          value={config.cronPattern ?? ''}
          onChange={(e) =>
            onChange({ ...config, cronPattern: e.target.value, cronLabel: 'Custom' })
          }
        />
        <p className="text-[10px] text-muted-foreground">
          Format: minute hour day-of-month month day-of-week
        </p>
      </div>

      {config.cronPattern && (
        <div className="rounded-md bg-muted/50 px-3 py-2">
          <p className="text-xs text-muted-foreground">
            Schedule: <span className="text-foreground font-medium">{config.cronLabel || config.cronPattern}</span>
          </p>
          <p className="text-[10px] text-muted-foreground mt-0.5">
            Workflow must be saved for the cron schedule to activate.
          </p>
        </div>
      )}
    </>
  )
}

// ---------------------------------------------------------------------------
// Webhook Settings Panel
// ---------------------------------------------------------------------------

function WebhookSettings({
  config,
  workflowId,
  copiedField,
  onCopy,
}: {
  config: TriggerConfig
  workflowId: string | null
  copiedField: string | null
  onCopy: (text: string, field: string) => void
}) {
  if (!workflowId) {
    return (
      <div className="rounded-md bg-muted/50 px-3 py-4 text-center">
        <p className="text-xs text-muted-foreground">
          Save this workflow first to generate a webhook URL.
        </p>
      </div>
    )
  }

  if (!config.webhookUrl) {
    return (
      <div className="rounded-md bg-muted/50 px-3 py-4 text-center">
        <p className="text-xs text-muted-foreground">
          Click <span className="font-medium text-foreground">Save</span> to create the webhook endpoint.
        </p>
      </div>
    )
  }

  return (
    <>
      <div className="space-y-2">
        <Label className="text-xs">Webhook URL</Label>
        <div className="flex items-center gap-1.5">
          <Input
            className="h-8 text-xs font-mono flex-1"
            value={config.webhookUrl}
            readOnly
          />
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 shrink-0"
            onClick={() => onCopy(config.webhookUrl!, 'url')}
            title="Copy URL"
          >
            {copiedField === 'url' ? <Check className="size-3.5 text-green-400" /> : <Copy className="size-3.5" />}
          </Button>
        </div>
      </div>

      <div className="space-y-2">
        <Label className="text-xs">HMAC Secret</Label>
        <div className="flex items-center gap-1.5">
          <Input
            className="h-8 text-xs font-mono flex-1"
            value={config.webhookSecret ?? '••••••••'}
            readOnly
            type="password"
          />
          {config.webhookSecret && (
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 shrink-0"
              onClick={() => onCopy(config.webhookSecret!, 'secret')}
              title="Copy secret"
            >
              {copiedField === 'secret' ? <Check className="size-3.5 text-green-400" /> : <Copy className="size-3.5" />}
            </Button>
          )}
        </div>
      </div>

      <div className="rounded-md bg-muted/50 px-3 py-2 space-y-1">
        <p className="text-[10px] text-muted-foreground">
          Send a POST request with headers:
        </p>
        <p className="text-[10px] font-mono text-foreground">
          x-modular9-timestamp: unix seconds
        </p>
        <p className="text-[10px] font-mono text-foreground">
          x-modular9-signature: HMAC-SHA256(timestamp.body, secret)
        </p>
        <p className="text-[10px] text-muted-foreground">
          Requests older than 5 minutes are rejected (replay protection).
        </p>
      </div>
    </>
  )
}

// ---------------------------------------------------------------------------
// Chat Settings Panel
// ---------------------------------------------------------------------------

function ChatSettings({
  config,
  onChange,
}: {
  config: TriggerConfig
  onChange: (c: TriggerConfig) => void
}) {
  const [improving, setImproving] = useState(false)
  const [improveError, setImproveError] = useState<string | null>(null)
  const localClaude = process.env.NEXT_PUBLIC_LOCAL_CLAUDE_IMPROVE === 'true'

  async function handleImprovePrompt() {
    const prompt = config.chatPrompt?.trim()
    if (!prompt || improving) return

    setImproving(true)
    setImproveError(null)

    try {
      const { improvePrompt } = await import('@/actions/improve-prompt')
      const result = await improvePrompt(prompt)
      if (result.error) {
        setImproveError(result.error)
      } else {
        onChange({ ...config, chatPrompt: result.improved })
      }
    } catch (err) {
      setImproveError(getErrorMessage(err) || 'Failed to improve prompt')
    } finally {
      setImproving(false)
    }
  }

  return (
    <div className="space-y-2">
      <Label className="text-xs">Input Prompt</Label>
      <Textarea
        className="min-h-[120px] text-xs resize-y"
        placeholder="Enter the prompt or input text for this workflow…"
        value={config.chatPrompt ?? ''}
        onChange={(e) => onChange({ ...config, chatPrompt: e.target.value })}
      />
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={!config.chatPrompt?.trim() || improving}
          onClick={handleImprovePrompt}
          className="flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-[11px] font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          title={localClaude ? 'Improving with Claude Code (local)' : 'Use AI to enhance and structure your prompt'}
        >
          {improving ? (
            <>
              <span className="size-3 rounded-full border-2 border-current border-t-transparent animate-spin" />
              Improving…
            </>
          ) : localClaude ? (
            <>
              <ClaudeGlyph className="size-3 text-[#cc785c]" />
              Improve Prompt
            </>
          ) : (
            <>
              ✨ Improve Prompt
            </>
          )}
        </button>
        {improveError && (
          <span className="text-[10px] text-red-400">{improveError}</span>
        )}
      </div>
      <p className="text-[10px] text-muted-foreground">
        This text is sent as input to the first specialist node when you click Run.
      </p>
    </div>
  )
}

function ClaudeGlyph({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M12 2 13.6 9.2 20.8 10.8 13.6 12.4 12 22 10.4 12.4 3.2 10.8 10.4 9.2Z" />
    </svg>
  )
}
