'use client'

import { memo, useState, useEffect } from 'react'
import { Handle, Position, type NodeProps } from '@xyflow/react'
import { Code, Settings } from 'lucide-react'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useCanvasStore } from '@/lib/canvas/store'
import type { PluginManifest } from '@/types/plugin'

// ---- Types ----

export interface SpecialistNodeData {
  pluginId: string | null
  pluginName: string | null
  pluginColor: string
  pluginIcon: string
  skills: string[]         // available skill names for the selected plugin
  selectedSkill: string | null
  selectedModel: string | null
  status: 'idle' | 'pending' | 'running' | 'complete' | 'error'
}

// ---- Constants ----

const SUPPORTED_MODELS = [
  // NVIDIA NIM (via integrate.api.nvidia.com)
  { value: 'deepseek-ai/deepseek-r1', label: 'DeepSeek R1' },
  { value: 'nvidia/llama-3.1-nemotron-ultra-253b-v1', label: 'Nemotron Ultra 253B' },
  { value: 'meta/llama-3.3-70b-instruct', label: 'Llama 3.3 70B' },
  { value: 'mistralai/mistral-large-2-instruct', label: 'Mistral Large 2' },
  { value: 'qwen/qwen2.5-72b-instruct', label: 'Qwen 2.5 72B' },
  { value: 'nvidia/llama-3.1-nemotron-70b-instruct', label: 'Nemotron 70B' },
  // OpenAI
  { value: 'gpt-4o-mini', label: 'GPT-4o mini' },
  { value: 'gpt-4o', label: 'GPT-4o' },
  // Anthropic
  { value: 'claude-3-5-haiku-20241022', label: 'Claude 3.5 Haiku' },
  { value: 'claude-3-5-sonnet-20241022', label: 'Claude 3.5 Sonnet' },
] as const

const STATUS_COLORS: Record<SpecialistNodeData['status'], string> = {
  idle: 'bg-muted-foreground/40',
  pending: 'bg-yellow-400',
  running: 'bg-blue-400 animate-pulse',
  complete: 'bg-green-400',
  error: 'bg-red-400',
}

/**
 * Returns container className based on execution status.
 * Adds glowing border animations to provide visual feedback during execution:
 *   - blue + animate-pulse = running
 *   - green glow = complete
 *   - red glow = error
 *   - default = idle/pending with optional selection ring
 */
function getStatusClasses(status: SpecialistNodeData['status'], selected: boolean): string {
  const base = 'w-64 rounded-lg border bg-card shadow-md transition-all duration-300'

  switch (status) {
    case 'running':
      return `${base} border-blue-400 ring-2 ring-blue-400/50 animate-pulse shadow-blue-400/20 shadow-lg`
    case 'complete':
      return `${base} border-green-400 ring-1 ring-green-400/30 shadow-green-400/10 shadow-md`
    case 'error':
      return `${base} border-red-400 ring-2 ring-red-400/50 shadow-red-400/20 shadow-lg`
    case 'pending':
      return `${base} border-yellow-400/50 ${selected ? 'ring-2 ring-primary' : ''}`
    default: // idle
      return `${base} border-border ${selected ? 'ring-2 ring-primary' : ''}`
  }
}

const STATUS_LABELS: Record<SpecialistNodeData['status'], string> = {
  idle: 'Idle',
  pending: 'Pending',
  running: 'Running',
  complete: 'Complete',
  error: 'Error',
}

// ---- Module-level plugin cache (simple, no extra dependency) ----

let pluginCache: PluginManifest[] | null = null

function usePlugins() {
  const [plugins, setPlugins] = useState<PluginManifest[]>(pluginCache || [])

  useEffect(() => {
    if (pluginCache) return
    fetch('/api/plugins')
      .then((r) => r.json())
      .then((data: PluginManifest[]) => {
        pluginCache = data
        setPlugins(data)
      })
      .catch((err) => {
        console.error('[SpecialistNode] Failed to load plugins:', err)
      })
  }, [])

  return plugins
}

// ---- Component ----

export const SpecialistNode = memo(({ id, data, selected }: NodeProps) => {
  const nodeData = data as unknown as SpecialistNodeData
  const plugins = usePlugins()
  const updateNodeData = useCanvasStore.getState().updateNodeData

  const pluginColor = nodeData.pluginColor || '#6366f1'
  const status = nodeData.status || 'idle'

  function handlePluginChange(pluginId: string) {
    const plugin = plugins.find((p) => p.id === pluginId)
    if (!plugin) return
    updateNodeData(id, {
      pluginId: plugin.id,
      pluginName: plugin.name,
      pluginColor: plugin.color,
      pluginIcon: plugin.icon,
      skills: plugin.skills,
      selectedSkill: null,
    })
  }

  function handleSkillChange(skill: string) {
    updateNodeData(id, { selectedSkill: skill })
  }

  function handleModelChange(model: string) {
    updateNodeData(id, { selectedModel: model })
  }

  function handleJsonClick() {
    console.log('[SpecialistNode] JSON editor coming in v2 (ADVF-01 deferred)', {
      id,
      data: nodeData,
    })
  }

  function handleSettingsClick() {
    console.log('[SpecialistNode] Advanced settings coming soon (Phase 3)', { id })
  }

  return (
    <div className={getStatusClasses(status, selected ?? false)}>
      {/* Colored header strip */}
      <div
        className="h-1.5 rounded-t-lg"
        style={{ backgroundColor: pluginColor }}
      />

      {/* Content area */}
      <div className="px-3 py-2 space-y-2">
        {/* Header row: plugin name + status dot */}
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-foreground truncate max-w-[160px]">
            {nodeData.pluginName || 'No plugin selected'}
          </span>
          <div className="flex items-center gap-1.5">
            {/* Action buttons */}
            <button
              className="nodrag p-0.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
              onClick={handleJsonClick}
              title="JSON editor (coming in v2)"
              type="button"
            >
              <Code className="size-3" />
            </button>
            <button
              className="nodrag p-0.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
              onClick={handleSettingsClick}
              title="Advanced settings (coming soon)"
              type="button"
            >
              <Settings className="size-3" />
            </button>
            {/* Status dot */}
            <div
              /* eslint-disable-next-line security/detect-object-injection -- status is a typed string from server events, not user-controlled */
              className={['size-2 rounded-full', STATUS_COLORS[status]].join(' ')}
              /* eslint-disable-next-line security/detect-object-injection -- status is a typed string from server events, not user-controlled */
              title={STATUS_LABELS[status]}
            />
          </div>
        </div>

        {/* Inline Plugin / Skill / Model tabs */}
        {/* CRITICAL: nodrag class prevents React Flow intercepting clicks */}
        <Tabs defaultValue="plugin" className="nodrag">
          <TabsList className="w-full h-7 text-xs">
            <TabsTrigger value="plugin" className="flex-1 text-xs py-0.5">
              Plugin
            </TabsTrigger>
            <TabsTrigger value="skill" className="flex-1 text-xs py-0.5">
              Skill
            </TabsTrigger>
            <TabsTrigger value="model" className="flex-1 text-xs py-0.5">
              Model
            </TabsTrigger>
          </TabsList>

          {/* Plugin tab (NODE-01) */}
          <TabsContent value="plugin" className="mt-1.5">
            <Select
              value={nodeData.pluginId ?? ''}
              onValueChange={handlePluginChange}
            >
              <SelectTrigger
                size="sm"
                className="nodrag nowheel w-full text-xs h-7"
              >
                <SelectValue placeholder="Select plugin…" />
              </SelectTrigger>
              <SelectContent>
                {plugins.map((plugin) => (
                  <SelectItem key={plugin.id} value={plugin.id} className="text-xs">
                    {plugin.name}
                  </SelectItem>
                ))}
                {plugins.length === 0 && (
                  <SelectItem value="_loading" disabled className="text-xs text-muted-foreground">
                    Loading…
                  </SelectItem>
                )}
              </SelectContent>
            </Select>
          </TabsContent>

          {/* Skill tab (NODE-02) */}
          <TabsContent value="skill" className="mt-1.5">
            <Select
              value={nodeData.selectedSkill ?? ''}
              onValueChange={handleSkillChange}
              disabled={!nodeData.pluginId || nodeData.skills.length === 0}
            >
              <SelectTrigger
                size="sm"
                className="nodrag nowheel w-full text-xs h-7"
              >
                <SelectValue
                  placeholder={
                    nodeData.pluginId ? 'Select skill…' : 'Select plugin first'
                  }
                />
              </SelectTrigger>
              <SelectContent>
                {nodeData.skills.map((skill) => (
                  <SelectItem key={skill} value={skill} className="text-xs">
                    {skill}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </TabsContent>

          {/* Model tab (NODE-03) */}
          <TabsContent value="model" className="mt-1.5">
            <Select
              value={nodeData.selectedModel ?? ''}
              onValueChange={handleModelChange}
            >
              <SelectTrigger
                size="sm"
                className="nodrag nowheel w-full text-xs h-7"
              >
                <SelectValue placeholder="Select model…" />
              </SelectTrigger>
              <SelectContent>
                {SUPPORTED_MODELS.map((m) => (
                  <SelectItem key={m.value} value={m.value} className="text-xs">
                    {m.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </TabsContent>
        </Tabs>
      </div>

      {/* IN handle — left edge (NODE-06) */}
      <Handle
        type="target"
        position={Position.Left}
        id="in"
        style={{
          width: 10,
          height: 10,
          background: pluginColor,
          border: '2px solid hsl(var(--background))',
          left: -5,
        }}
      />

      {/* OUT handle — right edge (NODE-06) */}
      <Handle
        type="source"
        position={Position.Right}
        id="out"
        style={{
          width: 10,
          height: 10,
          background: pluginColor,
          border: '2px solid hsl(var(--background))',
          right: -5,
        }}
      />
    </div>
  )
})

SpecialistNode.displayName = 'SpecialistNode'
