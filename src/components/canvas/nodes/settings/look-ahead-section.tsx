'use client'

// Look-ahead filter toggle + instruction. Settings state lives in the dialog
// shell (Save syncs it to outgoing edges).

import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import type { AdvancedSettings } from '@/lib/canvas/advanced-settings-defaults'

interface LookAheadSectionProps {
  settings: AdvancedSettings
  patch: (partial: Partial<AdvancedSettings>) => void
}

export function LookAheadSection({ settings, patch }: LookAheadSectionProps) {
  return (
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
          onCheckedChange={(checked) => patch({ lookAheadEnabled: checked === true })}
        />
      </div>
      {settings.lookAheadEnabled && (
        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">
            Filter instruction
          </Label>
          <Textarea
            value={settings.lookAheadInstruction}
            onChange={(e) => patch({ lookAheadInstruction: e.target.value })}
            placeholder="e.g., Extract only email addresses and names"
            className="min-h-[60px] text-xs resize-y"
            rows={3}
          />
        </div>
      )}
    </section>
  )
}
