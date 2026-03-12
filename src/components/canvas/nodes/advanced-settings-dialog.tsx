'use client'

import { useState, useEffect, useCallback } from 'react'
import { GitBranch, Lock } from 'lucide-react'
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
}: AdvancedSettingsDialogProps) {
  const [settings, setSettings] = useState<AdvancedSettings>(initialSettings)
  const [customSkills, setCustomSkills] = useState<string[]>(initialCustomSkills ?? [])

  // Sync local state when dialog opens
  useEffect(() => {
    if (open) {
      setSettings(initialSettings)
      setCustomSkills(initialCustomSkills ?? [])
    }
  }, [open, initialSettings, initialCustomSkills])

  function patch(partial: Partial<AdvancedSettings>) {
    setSettings((s) => ({ ...s, ...partial }))
  }

  function handleSave() {
    const store = useCanvasStore.getState()

    // Save settings + custom skills to node data
    store.updateNodeData(nodeId, {
      advancedSettings: settings,
      activeCustomSkills: customSkills,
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
