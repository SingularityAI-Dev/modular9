'use client'

import { useState } from 'react'
import { Upload, Zap, Clock, Globe } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { WORKFLOW_TEMPLATES, type WorkflowTemplate } from '@/lib/templates'
import { PLUGIN_TO_PACK } from '@/lib/plugins/packs'
import { cn } from '@/lib/utils'

interface TemplateListProps {
  onLoad: (template: WorkflowTemplate) => void
}

const TRIGGER_META: Record<string, { label: string; icon: typeof Zap; className: string }> = {
  chat: { label: 'Chat', icon: Zap, className: 'bg-emerald-500/15 text-emerald-400' },
  cron: { label: 'Cron', icon: Clock, className: 'bg-amber-500/15 text-amber-400' },
  webhook: { label: 'Webhook', icon: Globe, className: 'bg-blue-500/15 text-blue-400' },
}

function PackBadge({ pluginId }: { pluginId: string }) {
  const pack = PLUGIN_TO_PACK[pluginId]
  if (!pack) return null
  return (
    <span
      className="inline-block rounded px-1.5 py-0.5 text-[10px] font-medium leading-none"
      style={{ backgroundColor: pack.color + '22', color: pack.color }}
    >
      {pack.label}
    </span>
  )
}

function TemplateCard({ template, onLoad }: { template: WorkflowTemplate; onLoad: () => void }) {
  const trigger = TRIGGER_META[template.triggerType]
  const TriggerIcon = trigger.icon
  const nodeCount = template.canvas.nodes.length

  // Dedupe pack badges — show each pack only once
  const seenPacks = new Set<string>()
  const uniquePlugins = template.pluginIds.filter((pid) => {
    const pack = PLUGIN_TO_PACK[pid]
    if (!pack || seenPacks.has(pack.id)) return false
    seenPacks.add(pack.id)
    return true
  })

  return (
    <div className="group rounded-lg border border-border bg-card p-3 hover:border-primary/40 transition-colors">
      {/* Header row: name + trigger badge */}
      <div className="flex items-start justify-between gap-2 mb-1.5">
        <h3 className="text-sm font-medium text-foreground leading-tight">{template.name}</h3>
        <span className={cn('flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium leading-none shrink-0', trigger.className)}>
          <TriggerIcon className="size-2.5" />
          {trigger.label}
        </span>
      </div>

      {/* Description */}
      <p className="text-xs text-muted-foreground mb-2 leading-relaxed">{template.description}</p>

      {/* Pack badges + node count */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1 min-w-0">
          {uniquePlugins.map((pid) => (
            <PackBadge key={pid} pluginId={pid} />
          ))}
        </div>
        <span className="text-[10px] text-muted-foreground shrink-0">
          {nodeCount} nodes
        </span>
      </div>

      {/* Load button — visible on hover */}
      <Button
        variant="outline"
        size="sm"
        className="w-full mt-2.5 h-7 text-xs opacity-0 group-hover:opacity-100 transition-opacity"
        onClick={onLoad}
      >
        <Upload className="size-3 mr-1.5" />
        Load Template
      </Button>
    </div>
  )
}

export function TemplateList({ onLoad }: TemplateListProps) {
  return (
    <div className="flex flex-col gap-2 p-3">
      <p className="text-xs text-muted-foreground mb-1">
        Pre-wired workflows — one click to load onto the canvas.
      </p>
      {WORKFLOW_TEMPLATES.map((tpl) => (
        <TemplateCard key={tpl.id} template={tpl} onLoad={() => onLoad(tpl)} />
      ))}
    </div>
  )
}
