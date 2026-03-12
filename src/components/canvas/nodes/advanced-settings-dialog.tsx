'use client'

import { useState, useEffect, useCallback } from 'react'
import { GitBranch, Lock, Zap, Plus, Trash2, Loader2, CheckCircle, AlertCircle } from 'lucide-react'
import { CustomSkillSelector } from './custom-skill-selector'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Slider } from '@/components/ui/slider'
import { useCanvasStore } from '@/lib/canvas/store'

// ---- Types ----

export interface AdvancedSettings {
  // Look-Ahead
  lookAheadEnabled: boolean
  lookAheadInstruction: string
  // LLM Config
  temperature: number
  maxTokens: number
  systemPrompt: string
}

export const DEFAULT_ADVANCED_SETTINGS: AdvancedSettings = {
  lookAheadEnabled: false,
  lookAheadInstruction: '',
  temperature: 0.7,
  maxTokens: 4096,
  systemPrompt: '',
}

// ---- Zapier Config ----

export interface ZapierConfig {
  webhookUrl: string
  httpMethod: 'POST' | 'GET'
  includeFullContext: boolean
  customHeaders: Record<string, string>
  timeoutSeconds: number
}

export const DEFAULT_ZAPIER_CONFIG: ZapierConfig = {
  webhookUrl: '',
  httpMethod: 'POST',
  includeFullContext: false,
  customHeaders: {},
  timeoutSeconds: 30,
}

// ---- Props ----

interface AdvancedSettingsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  nodeId: string
  initialSettings: AdvancedSettings
  pluginName: string | null
  pluginId: string | null
  activeCustomSkills?: string[]
  /** User's jurisdiction — filters custom skills by region */
  jurisdiction?: string | null
  /** Zapier-specific webhook config */
  initialZapierConfig?: ZapierConfig
}

// ---- Component ----

export function AdvancedSettingsDialog({
  open,
  onOpenChange,
  nodeId,
  initialSettings,
  pluginName,
  pluginId,
  activeCustomSkills: initialCustomSkills,
  jurisdiction,
  initialZapierConfig,
}: AdvancedSettingsDialogProps) {
  const isZapier = pluginId === 'zapier'
  const [settings, setSettings] = useState<AdvancedSettings>(initialSettings)
  const [customSkills, setCustomSkills] = useState<string[]>(initialCustomSkills ?? [])
  const [zapierConfig, setZapierConfig] = useState<ZapierConfig>(initialZapierConfig ?? DEFAULT_ZAPIER_CONFIG)
  const [testStatus, setTestStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle')
  const [testMessage, setTestMessage] = useState('')

  // Sync local state when dialog opens
  useEffect(() => {
    if (open) {
      setSettings(initialSettings)
      setCustomSkills(initialCustomSkills ?? [])
      setZapierConfig(initialZapierConfig ?? DEFAULT_ZAPIER_CONFIG)
      setTestStatus('idle')
      setTestMessage('')
    }
  }, [open, initialSettings, initialCustomSkills, initialZapierConfig])

  function patch(partial: Partial<AdvancedSettings>) {
    setSettings((s) => ({ ...s, ...partial }))
  }

  async function handleTestWebhook() {
    if (!zapierConfig.webhookUrl) return
    setTestStatus('loading')
    setTestMessage('')
    try {
      const res = await fetch(zapierConfig.webhookUrl, {
        method: zapierConfig.httpMethod,
        headers: {
          'Content-Type': 'application/json',
          ...zapierConfig.customHeaders,
        },
        body: zapierConfig.httpMethod === 'POST' ? JSON.stringify({
          vulpin_test: true,
          content: 'Test payload from Vulpin Modular',
          timestamp: new Date().toISOString(),
        }) : undefined,
        signal: AbortSignal.timeout(zapierConfig.timeoutSeconds * 1000),
      })
      setTestStatus(res.ok ? 'success' : 'error')
      setTestMessage(res.ok ? `${res.status} OK` : `${res.status} ${res.statusText}`)
    } catch (err: any) {
      setTestStatus('error')
      setTestMessage(err?.name === 'TimeoutError' ? 'Timed out' : (err?.message ?? 'Failed'))
    }
  }

  function handleSave() {
    const store = useCanvasStore.getState()

    // Save settings + custom skills + zapier config to node data
    store.updateNodeData(nodeId, {
      advancedSettings: settings,
      activeCustomSkills: customSkills,
      ...(isZapier ? { zapierConfig } : {}),
    })

    // Sync look-ahead to all outgoing edges from this node
    const outgoingEdges = store.edges.filter((e) => e.source === nodeId)
    for (const edge of outgoingEdges) {
      store.updateEdgeData(edge.id, {
        filterEnabled: settings.lookAheadEnabled,
        filterInstruction: settings.lookAheadInstruction || null,
      })
    }

    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Advanced Settings</DialogTitle>
          <DialogDescription>
            Configure{' '}
            <span className="font-medium text-foreground">
              {pluginName || 'this node'}
            </span>
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          {/* ---- Zapier Config Section (shown only for Zapier nodes) ---- */}
          {isZapier && (
            <>
              <section className="space-y-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Zap className="size-3" style={{ color: '#FF4A00' }} />
                  Zapier Webhook
                </h4>

                {/* Webhook URL */}
                <div className="space-y-1.5">
                  <Label className="text-sm">Webhook URL</Label>
                  <Input
                    value={zapierConfig.webhookUrl}
                    onChange={(e) => setZapierConfig((c) => ({ ...c, webhookUrl: e.target.value }))}
                    placeholder="https://hooks.zapier.com/hooks/catch/..."
                    className="h-8 text-xs font-mono"
                    type="url"
                  />
                </div>

                {/* HTTP Method */}
                <div className="flex items-center justify-between">
                  <Label className="text-sm">HTTP Method</Label>
                  <div className="flex rounded-md border border-border overflow-hidden">
                    {(['POST', 'GET'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setZapierConfig((c) => ({ ...c, httpMethod: m }))}
                        className={`px-3 py-1 text-xs font-medium transition-colors ${
                          zapierConfig.httpMethod === m
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-transparent text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Include full context */}
                <div className="flex items-center justify-between">
                  <div>
                    <Label className="text-sm">Include full context</Label>
                    <p className="text-[10px] text-muted-foreground mt-0.5">
                      Send all previous node outputs, not just the upstream node
                    </p>
                  </div>
                  <Switch
                    size="sm"
                    checked={zapierConfig.includeFullContext}
                    onCheckedChange={(checked) =>
                      setZapierConfig((c) => ({ ...c, includeFullContext: checked === true }))
                    }
                  />
                </div>

                {/* Timeout */}
                <div className="space-y-1.5">
                  <Label className="text-sm">Timeout (seconds)</Label>
                  <Input
                    type="number"
                    value={zapierConfig.timeoutSeconds}
                    onChange={(e) =>
                      setZapierConfig((c) => ({
                        ...c,
                        timeoutSeconds: Math.max(1, Math.min(120, parseInt(e.target.value) || 30)),
                      }))
                    }
                    min={1}
                    max={120}
                    className="h-8 text-xs w-24"
                  />
                </div>

                {/* Custom Headers */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-sm">Custom Headers</Label>
                    <button
                      type="button"
                      onClick={() =>
                        setZapierConfig((c) => ({
                          ...c,
                          customHeaders: { ...c.customHeaders, '': '' },
                        }))
                      }
                      className="text-xs text-primary hover:text-primary/80 flex items-center gap-1"
                    >
                      <Plus className="size-3" /> Add
                    </button>
                  </div>
                  {Object.entries(zapierConfig.customHeaders).map(([key, value], i) => (
                    <div key={i} className="flex gap-1.5 items-center">
                      <Input
                        value={key}
                        onChange={(e) => {
                          const entries = Object.entries(zapierConfig.customHeaders)
                          entries[i] = [e.target.value, value]
                          setZapierConfig((c) => ({
                            ...c,
                            customHeaders: Object.fromEntries(entries),
                          }))
                        }}
                        placeholder="Header name"
                        className="h-7 text-xs flex-1"
                      />
                      <Input
                        value={value}
                        onChange={(e) => {
                          setZapierConfig((c) => ({
                            ...c,
                            customHeaders: { ...c.customHeaders, [key]: e.target.value },
                          }))
                        }}
                        placeholder="Value"
                        className="h-7 text-xs flex-1"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const { [key]: _, ...rest } = zapierConfig.customHeaders
                          setZapierConfig((c) => ({ ...c, customHeaders: rest }))
                        }}
                        className="p-1 text-muted-foreground hover:text-destructive transition-colors shrink-0"
                      >
                        <Trash2 className="size-3" />
                      </button>
                    </div>
                  ))}
                </div>

                {/* Test Button */}
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleTestWebhook}
                    disabled={!zapierConfig.webhookUrl || testStatus === 'loading'}
                    className="text-xs"
                  >
                    {testStatus === 'loading' ? (
                      <Loader2 className="size-3 animate-spin mr-1" />
                    ) : (
                      <Zap className="size-3 mr-1" style={{ color: '#FF4A00' }} />
                    )}
                    Test Webhook
                  </Button>
                  {testStatus === 'success' && (
                    <span className="flex items-center gap-1 text-xs text-green-400">
                      <CheckCircle className="size-3" /> {testMessage}
                    </span>
                  )}
                  {testStatus === 'error' && (
                    <span className="flex items-center gap-1 text-xs text-red-400">
                      <AlertCircle className="size-3" /> {testMessage}
                    </span>
                  )}
                </div>
              </section>

              <hr className="border-border" />
            </>
          )}

          {/* ---- Look-Ahead Section ---- */}
          <section className="space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Look-Ahead Filter
            </h4>
            <div className="flex items-center justify-between">
              <Label htmlFor="lookahead-toggle" className="text-sm">
                Enable outgoing look-ahead
              </Label>
              <Switch
                id="lookahead-toggle"
                size="sm"
                checked={settings.lookAheadEnabled}
                onCheckedChange={(checked) =>
                  patch({ lookAheadEnabled: checked === true })
                }
              />
            </div>
            {settings.lookAheadEnabled && (
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">
                  Filter instruction
                </Label>
                <Textarea
                  value={settings.lookAheadInstruction}
                  onChange={(e) =>
                    patch({ lookAheadInstruction: e.target.value })
                  }
                  placeholder="e.g., Extract only email addresses and names"
                  className="min-h-[60px] text-xs resize-y"
                  rows={3}
                />
              </div>
            )}
          </section>

          <hr className="border-border" />

          {/* ---- LLM Configuration Section ---- */}
          <section className="space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              LLM Configuration
            </h4>

            {/* Temperature */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-sm">Temperature</Label>
                <span className="text-xs tabular-nums text-muted-foreground">
                  {settings.temperature.toFixed(2)}
                </span>
              </div>
              <Slider
                value={[settings.temperature]}
                onValueChange={([v]) => patch({ temperature: v })}
                min={0}
                max={2}
                step={0.05}
              />
            </div>

            {/* Max Tokens */}
            <div className="space-y-1.5">
              <Label className="text-sm">Max Tokens</Label>
              <Input
                type="number"
                value={settings.maxTokens}
                onChange={(e) =>
                  patch({
                    maxTokens: Math.max(1, parseInt(e.target.value) || 1),
                  })
                }
                min={1}
                max={128000}
                className="h-8 text-xs"
              />
            </div>

            {/* System Prompt */}
            <div className="space-y-1.5">
              <Label className="text-sm">System Prompt</Label>
              <Textarea
                value={settings.systemPrompt}
                onChange={(e) => patch({ systemPrompt: e.target.value })}
                placeholder="Optional system prompt override for this node..."
                className="min-h-[60px] text-xs resize-y"
                rows={3}
              />
            </div>
          </section>

          <hr className="border-border" />

          {/* ---- Custom Skills — Modifier Injection Stack ---- */}
          <section className="space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Custom Skills
            </h4>
            <CustomSkillSelector
              pluginId={pluginId}
              activeSkillIds={customSkills}
              onChange={setCustomSkills}
              jurisdiction={jurisdiction}
            />
          </section>

          {/* ---- Community / Git Section (Coming Soon) ---- */}
          <section className="space-y-3 opacity-50">
            <div className="flex items-center gap-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Community
              </h4>
              <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                Coming soon
              </span>
            </div>
            <div className="flex items-center gap-2 rounded-md border border-dashed border-border p-3">
              <GitBranch className="size-4 text-muted-foreground" />
              <p className="text-xs text-muted-foreground">
                Connect Git repos or browse open community skill libraries.
              </p>
            </div>
            <div className="flex items-center gap-2 rounded-md border border-dashed border-border p-3">
              <Lock className="size-4 text-muted-foreground" />
              <p className="text-xs text-muted-foreground">
                Private skill marketplace with team sharing and access control.
              </p>
            </div>
          </section>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleSave}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
