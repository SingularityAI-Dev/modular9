'use client'

import { useState, useTransition } from 'react'
import { Plus, Clock, Globe, MessageSquare, Trash2, Check, Copy, Eye, EyeOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import {
  getTriggers,
  createTrigger,
  deleteTrigger,
  toggleTrigger,
  type TriggerRecord,
  type TriggerType,
} from '@/actions/triggers'
import { CRON_PRESETS } from '@/lib/triggers/cron-presets'
import { Zap } from 'lucide-react'
import { cn } from '@/lib/utils'

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface TriggersPopoverProps {
  workflowId: string | null
}

// ---------------------------------------------------------------------------
// Type icons
// ---------------------------------------------------------------------------

function TriggerTypeIcon({ type }: { type: TriggerType }) {
  switch (type) {
    case 'cron':
      return <Clock className="size-3.5 text-purple-400" />
    case 'webhook':
      return <Globe className="size-3.5 text-blue-400" />
    case 'chat':
      return <MessageSquare className="size-3.5 text-green-400" />
  }
}

// ---------------------------------------------------------------------------
// Trigger summary text
// ---------------------------------------------------------------------------

function triggerSummary(trigger: TriggerRecord): string {
  switch (trigger.type) {
    case 'cron': {
      const pattern = trigger.config.pattern as string | undefined
      if (!pattern) return 'Cron'
      const preset = CRON_PRESETS.find((p) => p.pattern === pattern)
      return preset ? `Cron — ${preset.label}` : `Cron — ${pattern}`
    }
    case 'webhook':
      return trigger.enabled ? 'Webhook — Enabled' : 'Webhook — Disabled'
    case 'chat':
      return trigger.enabled ? 'Chat — Active' : 'Chat — Inactive'
  }
}

// ---------------------------------------------------------------------------
// Copy button with flash
// ---------------------------------------------------------------------------

function CopyButton({ value, className }: { value: string; className?: string }) {
  const [copied, setCopied] = useState(false)

  async function handleCopy() {
    await navigator.clipboard.writeText(value)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <button
      type="button"
      className={cn(
        'rounded p-1 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors',
        className
      )}
      onClick={handleCopy}
      title="Copy to clipboard"
    >
      {copied ? <Check className="size-3.5 text-green-400" /> : <Copy className="size-3.5" />}
    </button>
  )
}

// ---------------------------------------------------------------------------
// Cron form
// ---------------------------------------------------------------------------

interface CronFormProps {
  workflowId: string
  onDone: () => void
}

function CronForm({ workflowId, onDone }: CronFormProps) {
  const [selectedPattern, setSelectedPattern] = useState(CRON_PRESETS[0].pattern as string)
  const [advanced, setAdvanced] = useState(false)
  const [customPattern, setCustomPattern] = useState('')
  const [isPending, startTransition] = useTransition()

  function handleSave() {
    const pattern = advanced ? customPattern.trim() : selectedPattern
    if (!pattern) return
    startTransition(async () => {
      await createTrigger(workflowId, 'cron', { pattern })
      onDone()
    })
  }

  return (
    <div className="space-y-2">
      <Select value={selectedPattern} onValueChange={setSelectedPattern} disabled={advanced}>
        <SelectTrigger className="h-7 text-xs w-full">
          <SelectValue placeholder="Select schedule…" />
        </SelectTrigger>
        <SelectContent>
          {CRON_PRESETS.map((p) => (
            <SelectItem key={p.pattern} value={p.pattern} className="text-xs">
              {p.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {/* Advanced toggle */}
      <div className="flex items-center gap-2">
        <Switch
          id="advanced-cron"
          checked={advanced}
          onCheckedChange={setAdvanced}
          className="scale-75 origin-left"
        />
        <label htmlFor="advanced-cron" className="text-xs text-muted-foreground cursor-pointer">
          Advanced (raw cron)
        </label>
      </div>

      {advanced && (
        <Input
          placeholder="e.g. 0 9 * * 1-5"
          value={customPattern}
          onChange={(e) => setCustomPattern(e.target.value)}
          className="h-7 text-xs font-mono"
        />
      )}

      <div className="flex justify-end gap-1.5 pt-1">
        <Button variant="ghost" size="sm" className="h-6 text-xs" onClick={onDone}>
          Cancel
        </Button>
        <Button
          size="sm"
          className="h-6 text-xs"
          onClick={handleSave}
          disabled={isPending || (advanced && !customPattern.trim())}
        >
          {isPending ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Webhook form
// ---------------------------------------------------------------------------

interface WebhookFormProps {
  workflowId: string
  onDone: () => void
}

function WebhookForm({ workflowId, onDone }: WebhookFormProps) {
  const [isPending, startTransition] = useTransition()
  const [created, setCreated] = useState<TriggerRecord | null>(null)
  const [secretVisible, setSecretVisible] = useState(false)

  function handleEnable() {
    startTransition(async () => {
      const trigger = await createTrigger(workflowId, 'webhook', {})
      setCreated(trigger)
    })
  }

  if (created) {
    const webhookUrl = created.webhookUrl ?? ''
    const secret = (created.config.webhookSecret as string | undefined) ?? ''

    return (
      <div className="space-y-2">
        <p className="text-xs text-muted-foreground">Webhook created. Save these credentials.</p>

        {/* Webhook URL */}
        <div>
          <p className="text-[10px] text-muted-foreground mb-0.5">Webhook URL</p>
          <div className="flex items-center gap-1">
            <Input
              readOnly
              value={webhookUrl}
              className="h-6 text-[10px] font-mono flex-1"
            />
            <CopyButton value={webhookUrl} />
          </div>
        </div>

        {/* HMAC Secret */}
        <div>
          <p className="text-[10px] text-muted-foreground mb-0.5">HMAC Secret</p>
          <div className="flex items-center gap-1">
            <Input
              readOnly
              type={secretVisible ? 'text' : 'password'}
              value={secret}
              className="h-6 text-[10px] font-mono flex-1"
            />
            <button
              type="button"
              className="rounded p-1 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
              onClick={() => setSecretVisible((v) => !v)}
              title={secretVisible ? 'Hide secret' : 'Reveal secret'}
            >
              {secretVisible ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
            </button>
            <CopyButton value={secret} />
          </div>
        </div>

        {/* Header name info */}
        <p className="text-[10px] text-muted-foreground">
          Sign requests with <code className="bg-muted px-1 rounded">x-vulpin-signature</code>
        </p>

        <div className="flex justify-end pt-1">
          <Button size="sm" className="h-6 text-xs" onClick={onDone}>
            Done
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">
        Generates an HMAC-secured URL. The system auto-generates the URL and signing secret.
      </p>
      <div className="flex justify-end gap-1.5 pt-1">
        <Button variant="ghost" size="sm" className="h-6 text-xs" onClick={onDone}>
          Cancel
        </Button>
        <Button size="sm" className="h-6 text-xs" onClick={handleEnable} disabled={isPending}>
          {isPending ? 'Enabling…' : 'Enable webhook'}
        </Button>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Chat form
// ---------------------------------------------------------------------------

interface ChatFormProps {
  workflowId: string
  onDone: () => void
}

function ChatForm({ workflowId, onDone }: ChatFormProps) {
  const [isPending, startTransition] = useTransition()

  function handleEnable() {
    startTransition(async () => {
      await createTrigger(workflowId, 'chat', {})
      onDone()
    })
  }

  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">
        Chat matching uses the workflow name and description automatically. No extra configuration needed.
      </p>
      <div className="flex justify-end gap-1.5 pt-1">
        <Button variant="ghost" size="sm" className="h-6 text-xs" onClick={onDone}>
          Cancel
        </Button>
        <Button size="sm" className="h-6 text-xs" onClick={handleEnable} disabled={isPending}>
          {isPending ? 'Enabling…' : 'Enable chat trigger'}
        </Button>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Add trigger section
// ---------------------------------------------------------------------------

interface AddTriggerSectionProps {
  workflowId: string
  onDone: () => void
}

function AddTriggerSection({ workflowId, onDone }: AddTriggerSectionProps) {
  const [selectedType, setSelectedType] = useState<TriggerType | null>(null)

  if (selectedType === 'cron') {
    return (
      <div className="space-y-2">
        <p className="text-xs font-medium">New Cron Trigger</p>
        <CronForm workflowId={workflowId} onDone={onDone} />
      </div>
    )
  }
  if (selectedType === 'webhook') {
    return (
      <div className="space-y-2">
        <p className="text-xs font-medium">New Webhook Trigger</p>
        <WebhookForm workflowId={workflowId} onDone={onDone} />
      </div>
    )
  }
  if (selectedType === 'chat') {
    return (
      <div className="space-y-2">
        <p className="text-xs font-medium">New Chat Trigger</p>
        <ChatForm workflowId={workflowId} onDone={onDone} />
      </div>
    )
  }

  // Type selection step
  return (
    <div className="space-y-1.5">
      <p className="text-xs font-medium text-foreground">Select trigger type</p>
      {(
        [
          { type: 'cron', label: 'Cron', desc: 'Run on a schedule', icon: <Clock className="size-3.5 text-purple-400" /> },
          { type: 'webhook', label: 'Webhook', desc: 'Trigger via HTTP', icon: <Globe className="size-3.5 text-blue-400" /> },
          { type: 'chat', label: 'Chat', desc: 'Natural language trigger', icon: <MessageSquare className="size-3.5 text-green-400" /> },
        ] as const
      ).map((opt) => (
        <button
          key={opt.type}
          type="button"
          className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-muted transition-colors"
          onClick={() => setSelectedType(opt.type)}
        >
          {opt.icon}
          <div>
            <p className="text-xs font-medium">{opt.label}</p>
            <p className="text-[10px] text-muted-foreground">{opt.desc}</p>
          </div>
        </button>
      ))}
      <div className="flex justify-end pt-1">
        <Button variant="ghost" size="sm" className="h-6 text-xs" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Main TriggersPopover component
// ---------------------------------------------------------------------------

/**
 * TriggersPopover
 *
 * Popover attached to the canvas toolbar Triggers button.
 * Shows all configured triggers for the workflow with enable/disable toggles and delete.
 * Supports adding new cron, webhook, and chat triggers.
 */
export function TriggersPopover({ workflowId }: TriggersPopoverProps) {
  const [open, setOpen] = useState(false)
  const [triggers, setTriggers] = useState<TriggerRecord[]>([])
  const [loading, setLoading] = useState(false)
  const [showAdd, setShowAdd] = useState(false)
  const [togglingId, setTogglingId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  // Fetch triggers when popover opens (not on mount)
  async function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen)
    if (nextOpen && workflowId) {
      setLoading(true)
      setShowAdd(false)
      try {
        const data = await getTriggers(workflowId)
        setTriggers(data)
      } catch (err) {
        console.error('[TriggersPopover] Failed to fetch triggers:', err)
      } finally {
        setLoading(false)
      }
    }
  }

  async function handleToggle(triggerId: string, enabled: boolean) {
    setTogglingId(triggerId)
    try {
      await toggleTrigger(triggerId, enabled)
      setTriggers((prev) =>
        prev.map((t) => (t.id === triggerId ? { ...t, enabled } : t))
      )
    } catch (err) {
      console.error('[TriggersPopover] Failed to toggle trigger:', err)
    } finally {
      setTogglingId(null)
    }
  }

  async function handleDelete(triggerId: string) {
    setDeletingId(triggerId)
    try {
      await deleteTrigger(triggerId)
      setTriggers((prev) => prev.filter((t) => t.id !== triggerId))
    } catch (err) {
      console.error('[TriggersPopover] Failed to delete trigger:', err)
    } finally {
      setDeletingId(null)
    }
  }

  function handleAddDone() {
    setShowAdd(false)
    // Refresh trigger list
    if (workflowId) {
      getTriggers(workflowId)
        .then(setTriggers)
        .catch((err) => console.error('[TriggersPopover] Failed to refresh triggers:', err))
    }
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="h-7 gap-1.5 text-xs text-muted-foreground"
          title="Configure triggers"
        >
          <Zap className="size-3.5" />
          Triggers
        </Button>
      </PopoverTrigger>

      <PopoverContent className="w-72 p-0" align="end">
        {/* Unsaved workflow message */}
        {!workflowId ? (
          <div className="px-3 py-4 text-center">
            <p className="text-xs text-muted-foreground">
              Save the workflow first to configure triggers.
            </p>
          </div>
        ) : showAdd ? (
          /* Add trigger form */
          <div className="px-3 py-3">
            <AddTriggerSection workflowId={workflowId} onDone={handleAddDone} />
          </div>
        ) : (
          /* Trigger list */
          <>
            {/* Header */}
            <div className="flex items-center justify-between px-3 py-2 border-b border-border">
              <span className="text-sm font-semibold">Triggers</span>
              <Button
                variant="ghost"
                size="icon"
                className="size-6"
                onClick={() => setShowAdd(true)}
                title="Add trigger"
              >
                <Plus className="size-3.5" />
              </Button>
            </div>

            {/* Content */}
            <div className="max-h-64 overflow-y-auto">
              {loading ? (
                <div className="px-3 py-4 text-center">
                  <p className="text-xs text-muted-foreground">Loading…</p>
                </div>
              ) : triggers.length === 0 ? (
                <div className="px-3 py-4 text-center">
                  <p className="text-xs text-muted-foreground">
                    No triggers yet. Click + to add one.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-border">
                  {triggers.map((trigger) => (
                    <li key={trigger.id} className="flex items-center gap-2 px-3 py-2">
                      {/* Type icon */}
                      <TriggerTypeIcon type={trigger.type} />

                      {/* Summary */}
                      <div className="flex-1 min-w-0">
                        <p className="text-xs truncate">{triggerSummary(trigger)}</p>
                      </div>

                      {/* Enable toggle */}
                      <Switch
                        checked={trigger.enabled}
                        onCheckedChange={(enabled) => handleToggle(trigger.id, enabled)}
                        disabled={togglingId === trigger.id}
                        className="scale-75 origin-right"
                        aria-label={`${trigger.enabled ? 'Disable' : 'Enable'} trigger`}
                      />

                      {/* Delete button */}
                      <button
                        type="button"
                        className={cn(
                          'rounded p-0.5 text-muted-foreground hover:text-red-400 hover:bg-muted transition-colors',
                          deletingId === trigger.id && 'opacity-50 pointer-events-none'
                        )}
                        onClick={() => handleDelete(trigger.id)}
                        title="Delete trigger"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}
      </PopoverContent>
    </Popover>
  )
}
