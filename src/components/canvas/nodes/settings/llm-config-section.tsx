'use client'

// Per-node LLM configuration: temperature, max tokens, system prompt.
// Settings state lives in the dialog shell (Save persists it to the node).

import { Textarea } from '@/components/ui/textarea'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Slider } from '@/components/ui/slider'
import type { AdvancedSettings } from '@/lib/canvas/advanced-settings-defaults'

interface LlmConfigSectionProps {
  settings: AdvancedSettings
  patch: (partial: Partial<AdvancedSettings>) => void
}

export function LlmConfigSection({ settings, patch }: LlmConfigSectionProps) {
  return (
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
          onChange={(e) => patch({ maxTokens: Math.max(1, parseInt(e.target.value) || 1) })}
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
  )
}
