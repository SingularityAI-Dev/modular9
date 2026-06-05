'use client'

import { memo, useState, useEffect, useMemo, useCallback } from 'react'
import { Handle, Position, type NodeProps } from '@xyflow/react'
import { Code, Settings, Layers, Plug, CheckCircle2, AlertCircle, Pin, Flag } from 'lucide-react'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { cn } from '@/lib/utils'
import { useCanvasStore } from '@/lib/canvas/store'
import { useShallow } from 'zustand/react/shallow'
import type { PluginManifest } from '@/types/plugin'
import { PLUGIN_PACKS, CONNECTOR_IDS } from '@/lib/plugins/packs'
import { ContentEditorDialog } from './content-editor-dialog'
import {
  AdvancedSettingsDialog,
  DEFAULT_ADVANCED_SETTINGS,
  CONNECTOR_META,
  type AdvancedSettings,
} from './advanced-settings-dialog'
import type { LookAheadEdgeData } from '@/lib/execution/look-ahead-filter'
import { getSkillsForPlugin, SKILL_BY_ID } from '@/lib/custom-skills'
import type { ConnectorConfig } from '@/lib/execution/connector-executor'
import type { KBRetrievalConfig } from '@/lib/knowledge-base/retriever'
import { LogicBadge } from '@/components/logic/logic-badge'
import { EXECUTION_FLAG_COLORS } from '@/lib/canvas/execution-flags'
import { useLogicConfig } from '@/components/logic/use-logic-config'
import { useLogicExecutionState } from '@/components/logic/use-logic-execution-state'
import { emitBadgeClicked, emitTabOpened } from '@/lib/logic/telemetry'
import { useUserId } from '@/lib/canvas/user-id-context'

// ---- Types ----

// SpecialistNodeData lives in @/types/canvas to avoid a circular dependency:
// use-logic-execution-state imports SpecialistNodeData; specialist-node imports
// use-logic-execution-state. Re-exported here for backward compatibility with
// canvas-shell.tsx, agent-runner.ts, and other consumers that import from this module.
import type { SpecialistNodeData } from '@/types/canvas'
export type { SpecialistNodeData } from '@/types/canvas'

// ---- Constants ----

const SUPPORTED_MODEL_GROUPS = [
  {
    group: 'NVIDIA Nemotron',
    models: [
      { value: 'nvidia/llama-3.3-nemotron-super-49b-v1', label: 'Nemotron Super 49B' },
      { value: 'nvidia/llama-3.3-nemotron-super-49b-v1.5', label: 'Nemotron Super 49B v1.5' },
      { value: 'nvidia/llama-3.1-nemotron-ultra-253b-v1', label: 'Nemotron Ultra 253B' },
      { value: 'nvidia/nemotron-4-340b-instruct', label: 'Nemotron 4 340B' },
      { value: 'nvidia/llama-3.1-nemotron-51b-instruct', label: 'Nemotron 51B' },
      { value: 'nvidia/nemotron-nano-3-30b-a3b', label: 'Nemotron Nano 30B' },
      { value: 'nvidia/llama-3.1-nemotron-nano-8b-v1', label: 'Nemotron Nano 8B' },
      { value: 'nvidia/nemotron-mini-4b-instruct', label: 'Nemotron Mini 4B' },
      { value: 'nvidia/mistral-nemo-minitron-8b-8k-instruct', label: 'Mistral Nemo Minitron 8B' },
    ],
  },
  {
    group: 'Meta Llama',
    models: [
      { value: 'meta/llama-4-maverick-17b-128e-instruct', label: 'Llama 4 Maverick' },
      { value: 'meta/llama-4-scout-17b-16e-instruct', label: 'Llama 4 Scout' },
      { value: 'meta/llama-3.3-70b-instruct', label: 'Llama 3.3 70B' },
      { value: 'meta/llama-3.1-405b-instruct', label: 'Llama 3.1 405B' },
      { value: 'meta/llama-3.1-70b-instruct', label: 'Llama 3.1 70B' },
      { value: 'meta/llama-3.1-8b-instruct', label: 'Llama 3.1 8B' },
    ],
  },
  {
    group: 'DeepSeek',
    models: [
      { value: 'deepseek-ai/deepseek-v3.2', label: 'DeepSeek V3.2' },
      { value: 'deepseek-ai/deepseek-v3.1', label: 'DeepSeek V3.1' },
      { value: 'deepseek-ai/deepseek-r1-distill-qwen-32b', label: 'R1 Distill Qwen 32B' },
      { value: 'deepseek-ai/deepseek-r1-distill-llama-8b', label: 'R1 Distill Llama 8B' },
    ],
  },
  {
    group: 'Mistral',
    models: [
      { value: 'mistralai/mistral-large-3-675b-instruct-2512', label: 'Mistral Large 3 675B' },
      { value: 'mistralai/mistral-large-2-instruct', label: 'Mistral Large 2' },
      { value: 'mistralai/mistral-medium-3-instruct', label: 'Mistral Medium 3' },
      { value: 'mistralai/mistral-small-3.1-24b-instruct-2503', label: 'Mistral Small 3.1 24B' },
      { value: 'mistralai/ministral-14b-instruct-2512', label: 'Ministral 14B' },
      { value: 'mistralai/codestral-22b-instruct-v0.1', label: 'Codestral 22B' },
      { value: 'mistralai/mixtral-8x22b-instruct-v0.1', label: 'Mixtral 8x22B' },
      { value: 'nv-mistralai/mistral-nemo-12b-instruct', label: 'Mistral Nemo 12B' },
    ],
  },
  {
    group: 'Qwen',
    models: [
      { value: 'qwen/qwen3.5-397b-a17b', label: 'Qwen 3.5 397B' },
      { value: 'qwen/qwen3.5-122b-a10b', label: 'Qwen 3.5 122B' },
      { value: 'qwen/qwq-32b', label: 'QwQ 32B' },
      { value: 'qwen/qwen3-coder-480b-a35b-instruct', label: 'Qwen3 Coder 480B' },
      { value: 'qwen/qwen3-next-80b-a3b-instruct', label: 'Qwen3 Next 80B' },
      { value: 'qwen/qwen2.5-72b-instruct', label: 'Qwen 2.5 72B' },
      { value: 'qwen/qwen2.5-coder-32b-instruct', label: 'Qwen 2.5 Coder 32B' },
    ],
  },
  {
    group: 'Google Gemma',
    models: [
      { value: 'google/gemma-4-31b-it', label: 'Gemma 4 31B' },
      { value: 'google/gemma-3-27b-it', label: 'Gemma 3 27B' },
      { value: 'google/gemma-3-12b-it', label: 'Gemma 3 12B' },
      { value: 'google/gemma-3-4b-it', label: 'Gemma 3 4B' },
    ],
  },
  {
    group: 'Microsoft Phi',
    models: [
      { value: 'microsoft/phi-4-mini-instruct', label: 'Phi-4 Mini' },
      { value: 'microsoft/phi-3.5-moe-instruct', label: 'Phi-3.5 MoE' },
      { value: 'microsoft/phi-3.5-mini-instruct', label: 'Phi-3.5 Mini' },
    ],
  },
  {
    group: 'Other NIM',
    models: [
      { value: 'moonshotai/kimi-k2-instruct', label: 'Kimi K2' },
      { value: 'openai/gpt-oss-120b', label: 'GPT OSS 120B' },
      { value: 'ibm/granite-3.3-8b-instruct', label: 'Granite 3.3 8B' },
      { value: 'mistralai/mistral-nemotron', label: 'Mistral Nemotron' },
    ],
  },
  {
    group: 'OpenAI',
    models: [
      { value: 'gpt-4o-mini', label: 'GPT-4o mini' },
      { value: 'gpt-4o', label: 'GPT-4o' },
    ],
  },
  {
    group: 'Anthropic',
    models: [
      { value: 'claude-3-5-haiku-20241022', label: 'Claude 3.5 Haiku' },
      { value: 'claude-3-5-sonnet-20241022', label: 'Claude 3.5 Sonnet' },
    ],
  },
]

/** Flat set of all valid model values derived from the dropdown options. */
const VALID_MODEL_VALUES = new Set(
  SUPPORTED_MODEL_GROUPS.flatMap((g) => g.models.map((m) => m.value))
)

const STATUS_COLORS: Record<SpecialistNodeData['status'], string> = {
  idle: 'bg-muted-foreground/40',
  pending: 'bg-yellow-400',
  running: 'bg-blue-400 animate-pulse',
  complete: 'bg-green-400',
  error: 'bg-red-400',
}

/**
 * Returns the execution-status ring CSS class for a node.
 *
 * Ring logic:
 *   running                       → node-ring-running  (blue pulse)
 *   error  OR  hasCritical flag   → node-ring-error    (red)
 *   complete (no critical flags)  → node-ring-complete (green)
 *   idle / pending / undefined    → '' (no ring)
 *
 * The box-shadow classes in globals.css override Tailwind's shadow-md/shadow-lg
 * while a ring is active, and include a depth shadow in the stack so the card
 * does not lose its resting elevation.
 */
function getNodeRingClass(
  status: SpecialistNodeData['status'],
  hasCritical: boolean
): string {
  if (status === 'running') return 'node-ring-running'
  if (status === 'error' || hasCritical) return 'node-ring-error'
  if (status === 'complete') return 'node-ring-complete'
  return ''
}

function getStatusClasses(status: SpecialistNodeData['status']): string {
  const base = 'relative w-52 rounded-lg border border-border bg-card shadow-md transition-all duration-300'
  // Status is conveyed via the header status dot, not the card border
  return base
}

const STATUS_LABELS: Record<SpecialistNodeData['status'], string> = {
  idle: 'Idle',
  pending: 'Pending',
  running: 'Running',
  complete: 'Complete',
  error: 'Error',
}

// ---- Module-level caches (simple, no extra dependency) ----

let pluginCache: PluginManifest[] | null = null

// Exported so workflow-output-renderer shares the same module-level cache —
// registry colors are authoritative now that the Composer no longer emits pluginColor.
export function usePlugins() {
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

let jurisdictionCache: string | null | undefined = undefined // undefined = not yet fetched

function useJurisdiction() {
  const [jurisdiction, setJurisdiction] = useState<string | null>(
    jurisdictionCache === undefined ? null : jurisdictionCache
  )

  useEffect(() => {
    if (jurisdictionCache !== undefined) return
    jurisdictionCache = null // mark as fetching
    fetch('/api/user/jurisdiction')
      .then((r) => r.json())
      .then((data: { jurisdiction: string | null }) => {
        jurisdictionCache = data.jurisdiction
        setJurisdiction(data.jurisdiction)
      })
      .catch((err) => {
        console.error('[SpecialistNode] Failed to load jurisdiction:', err)
      })
  }, [])

  return jurisdiction
}

// ---- Component ----

export const SpecialistNode = memo(({ id, data, selected }: NodeProps) => {
  const nodeData = data as unknown as SpecialistNodeData
  const plugins = usePlugins()
  const jurisdiction = useJurisdiction()
  const updateNodeData = useCanvasStore.getState().updateNodeData

  // Resolve color from the plugin registry by pluginId — the Composer no longer
  // emits pluginColor (slimmed to save output tokens), and registry colors are
  // authoritative anyway. Fall back to any stored value, then the default.
  const pluginColor =
    plugins.find((p) => p.id === nodeData.pluginId)?.color || nodeData.pluginColor || '#6366f1'
  const status = nodeData.status || 'idle'
  const isConnectorNode = !!nodeData.pluginId && CONNECTOR_IDS.includes(nodeData.pluginId)

  // Auto-clear orphaned selectedModel on mount — if the persisted value is not
  // in the current dropdown options, reset to null (use default) so the canvas
  // JSON stays in sync with what the UI displays. updateNodeData sets isDirty.
  useEffect(() => {
    const model = nodeData.selectedModel
    if (model && !VALID_MODEL_VALUES.has(model)) {
      if (process.env.NODE_ENV === 'development') {
        console.warn(`[SpecialistNode] Orphaned model on node ${id}: "${model}". Cleared to null.`)
      }
      updateNodeData(id, { selectedModel: null })
    }
    // Run once on mount — id and updateNodeData are stable refs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Narrow flag subscription — referentially stable when the flags array is unchanged
  const flags = useCanvasStore((s) => s.nodeFlags.get(id))
  const hasCritical = flags?.some((f) => f.severity === 'critical') ?? false

  // Logic visibility surface
  const logicSummary = useLogicConfig(nodeData.logicConfig)
  const logicExecState = useLogicExecutionState(id, nodeData.status)
  const userId = useUserId()

  // Dialog state
  const [contentEditorOpen, setContentEditorOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  // Controls which section of AdvancedSettingsDialog is scrolled into view on open.
  // 'logic' when the LogicBadge is clicked; 'general' for normal settings-icon entry.
  const [settingsInitialSection, setSettingsInitialSection] = useState<'general' | 'logic'>('general')

  // Subscribe to edges for look-ahead indicators
  const edges = useCanvasStore(useShallow((s) => s.edges))

  const { hasOutgoing, hasIncoming, outgoingFilterActive, incomingFilterActive } = useMemo(() => {
    let out = false
    let inc = false
    let outActive = false
    let incActive = false
    for (const edge of edges) {
      const d = edge.data as LookAheadEdgeData | undefined
      if (edge.source === id) {
        out = true
        if (d?.filterEnabled) outActive = true
      }
      if (edge.target === id) {
        inc = true
        if (d?.filterEnabled) incActive = true
      }
    }
    return { hasOutgoing: out, hasIncoming: inc, outgoingFilterActive: outActive, incomingFilterActive: incActive }
  }, [edges, id])

  function handlePluginChange(pluginId: string) {
    const plugin = plugins.find((p) => p.id === pluginId)
    if (!plugin) return
    updateNodeData(id, {
      pluginId: plugin.id,
      pluginName: plugin.name,
      pluginColor: plugin.color,
      pluginIcon: plugin.icon,
      skills: [],
      selectedSkill: null,
    })
  }

  function handleModelChange(model: string) {
    updateNodeData(id, { selectedModel: model === '__default__' ? null : model })
  }

  const activeCustomSkills = (nodeData.activeCustomSkills ?? []) as string[]
  const activeSkillCount = activeCustomSkills.length

  // Connector-specific derived state
  const connectorMeta = isConnectorNode && nodeData.pluginId ? CONNECTOR_META[nodeData.pluginId] : null
  const connectorConfig = (nodeData.connectorConfig ?? { action: '', auth: {}, params: {} }) as ConnectorConfig
  const hasAuth = Object.values(connectorConfig.auth).some((v) => !!v)

  function handleConnectorActionChange(action: string) {
    updateNodeData(id, {
      connectorConfig: { ...connectorConfig, action, params: {} },
    })
  }

  const ringClass = getNodeRingClass(status, hasCritical)

  return (
    <>
      <div
        className={[getStatusClasses(status), ringClass].filter(Boolean).join(' ')}
        style={selected && !ringClass ? {
          boxShadow: `0 0 0 1.5px ${pluginColor}44, 0 0 8px 0 ${pluginColor}22`,
        } : undefined}
      >
        {/* Look-ahead indicator: outgoing (top-right) — thin bar on card outline */}
        {hasOutgoing && (
          <div
            className={`absolute top-2 -right-px w-[3px] h-1.5 z-10 ${
              outgoingFilterActive
                ? 'bg-red-500 shadow-[0_0_6px_2px_rgba(239,68,68,0.6)] animate-[flash_0.6s_ease-in-out_infinite]'
                : 'bg-red-500/50'
            }`}
            title={outgoingFilterActive ? 'Look-ahead filter active (outgoing)' : 'Look-ahead available (outgoing)'}
          />
        )}

        {/* Look-ahead indicator: incoming (bottom-left) — thin bar on card outline */}
        {hasIncoming && (
          <div
            className={`absolute bottom-2 -left-px w-[3px] h-1.5 z-10 ${
              incomingFilterActive
                ? 'bg-red-500 shadow-[0_0_6px_2px_rgba(239,68,68,0.6)] animate-[flash_0.6s_ease-in-out_infinite]'
                : 'bg-red-500/50'
            }`}
            title={incomingFilterActive ? 'Look-ahead filter active (incoming)' : 'Look-ahead available (incoming)'}
          />
        )}

        {/* Colored header strip */}
        <div
          className="h-1.5 rounded-t-lg"
          style={{ backgroundColor: pluginColor }}
        />

        {/* Content area */}
        <div className="px-3 py-2 space-y-2">
          {/* Header row: plugin name + status dot */}
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-foreground truncate max-w-[110px]">
              {nodeData.pluginName || 'No plugin selected'}
            </span>
            <div className="flex items-center gap-1.5">
              {/* Active custom skills badge */}
              {activeSkillCount > 0 && (
                <span
                  className="rounded-full bg-primary/20 text-primary px-1.5 py-px text-[8px] font-bold leading-none"
                  title={`${activeSkillCount} custom skill${activeSkillCount !== 1 ? 's' : ''} active`}
                >
                  {activeSkillCount}S
                </span>
              )}
              {/* Execution flag chip — shows count + worst severity when flags are present */}
              {flags && flags.length > 0 && (() => {
                const isCritical = flags.some((f) => f.severity === 'critical')
                const tooltipText = flags
                  .map((f) => {
                    const msg = f.failureMessage
                      ? f.failureMessage.length > 80
                        ? f.failureMessage.slice(0, 80) + '…'
                        : f.failureMessage
                      : f.gateName
                    return `${f.gateName}: ${msg}`
                  })
                  .join(', ')
                const chipColor = isCritical ? EXECUTION_FLAG_COLORS.error : EXECUTION_FLAG_COLORS.warning
                const bgClass = isCritical ? 'bg-red-500/15' : 'bg-amber-500/15'
                return (
                  <span
                    className={cn('inline-flex items-center gap-0.5 rounded-full px-1.5 py-px text-[8px] font-bold leading-none', bgClass)}
                    style={{ color: chipColor }}
                    aria-label={tooltipText}
                    title={tooltipText}
                  >
                    <Flag className="size-3" aria-hidden />
                    {flags.length}
                  </span>
                )
              })()}
              {/* Logic badge — opens Advanced Settings scrolled to the Logic section */}
              <LogicBadge
                hasLogic={logicSummary.hasLogic}
                strategy={logicSummary.strategy}
                contractCount={logicSummary.contractCount}
                gateCount={logicSummary.gateCount}
                executionState={logicExecState.state}
                failedGateName={logicExecState.failedGateName}
                onClick={() => {
                  const displayState =
                    logicExecState.state === 'idle'
                      ? (logicSummary.hasLogic ? 'enabled' : 'none')
                      : logicExecState.state
                  emitBadgeClicked({ userId, nodeId: id, state: displayState })
                  emitTabOpened({ userId, nodeId: id, source: 'badge' })
                  setSettingsInitialSection('logic')
                  setSettingsOpen(true)
                }}
              />
              {/* Content editor button */}
              <button
                className="nodrag p-0.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                onClick={() => setContentEditorOpen(true)}
                title="Content editor"
                type="button"
              >
                <Code className="size-3" />
              </button>
              {/* Advanced settings button */}
              <button
                className="nodrag p-0.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                onClick={() => {
                  setSettingsInitialSection('general')
                  setSettingsOpen(true)
                }}
                title="Advanced settings"
                type="button"
              >
                <Settings className="size-3" />
              </button>
              {/* Phase 32: Pin indicator */}
              {nodeData.pinnedOutput && (
                <span
                  className="flex items-center gap-0.5 rounded-full bg-primary/20 text-primary px-1 py-px text-[8px] font-bold leading-none"
                  title="Output pinned — will skip execution on next run"
                >
                  <Pin className="size-2" />
                </span>
              )}
              {/* Status dot */}
              <div
                /* eslint-disable-next-line security/detect-object-injection -- status is a typed string from server events, not user-controlled */
                className={['size-1.5 rounded-full', STATUS_COLORS[status]].join(' ')}
                /* eslint-disable-next-line security/detect-object-injection -- status is a typed string from server events, not user-controlled */
                title={STATUS_LABELS[status]}
              />
            </div>
          </div>

          {/* Inline Plugin / Skill / Model tabs */}
          {/* CRITICAL: nodrag class prevents React Flow intercepting clicks */}
          {isConnectorNode ? (
            /* Connectors: 3 remapped slots — Name, Action, Auth */
            <div className="nodrag mt-1 space-y-1.5">
              {/* Slot 1: Connector name (static label with icon) */}
              <div className="flex items-center gap-1.5 rounded-md border border-border px-2 h-7">
                <Plug className="size-3 shrink-0" style={{ color: pluginColor }} />
                <span className="text-xs font-medium truncate">
                  {connectorMeta?.label ?? nodeData.pluginName ?? 'Connector'}
                </span>
              </div>

              {/* Slot 2: Action selector (synced with Advanced Settings) */}
              {connectorMeta && connectorMeta.actions.length > 0 ? (
                <Select
                  value={connectorConfig.action || undefined}
                  onValueChange={handleConnectorActionChange}
                >
                  <SelectTrigger
                    size="sm"
                    className="nodrag nowheel w-full text-xs h-7"
                  >
                    <SelectValue placeholder="Select action…" />
                  </SelectTrigger>
                  <SelectContent>
                    {connectorMeta.actions.map((a) => (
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
          ) : (
            /* Specialists: full Plugin / Skill / Model tabs */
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
                  value={nodeData.pluginId ?? undefined}
                  onValueChange={handlePluginChange}
                >
                  <SelectTrigger
                    size="sm"
                    className="nodrag nowheel w-full text-xs h-7"
                  >
                    <SelectValue placeholder="Select plugin…" />
                  </SelectTrigger>
                  <SelectContent className="max-h-72">
                    {plugins.length === 0 && (
                      <SelectItem value="_loading" disabled className="text-xs text-muted-foreground">
                        Loading…
                      </SelectItem>
                    )}
                    {PLUGIN_PACKS.map((pack, packIdx) => {
                      const packPlugins = plugins.filter((p) =>
                        pack.pluginIds.includes(p.id)
                      )
                      if (packPlugins.length === 0) return null
                      return (
                        <SelectGroup key={pack.id}>
                          {packIdx > 0 && <SelectSeparator />}
                          <SelectLabel className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70">
                            {pack.label}
                          </SelectLabel>
                          {packPlugins.map((plugin) => (
                            <SelectItem key={plugin.id} value={plugin.id} className="text-xs">
                              {plugin.name}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      )
                    })}
                  </SelectContent>
                </Select>
              </TabsContent>

              {/* Custom skill tab — shows active skill count + opens settings for full management */}
              <TabsContent value="skill" className="mt-1.5">
                <button
                  type="button"
                  className="nodrag flex items-center gap-1.5 rounded-md border border-border hover:border-muted-foreground/50 px-2 h-7 w-full text-left transition-colors"
                  onClick={() => {
                    setSettingsInitialSection('general')
                    setSettingsOpen(true)
                  }}
                >
                  <Layers className="size-3 text-muted-foreground shrink-0" />
                  {activeSkillCount > 0 ? (
                    <>
                      <span className="text-[10px] text-foreground truncate flex-1">
                        {activeSkillCount} skill{activeSkillCount !== 1 ? 's' : ''} active
                      </span>
                      <span className="rounded-full bg-primary/20 text-primary px-1.5 py-px text-[9px] font-bold shrink-0">
                        {activeSkillCount}
                      </span>
                    </>
                  ) : (
                    <span className="text-[10px] text-muted-foreground truncate">
                      Add custom skills…
                    </span>
                  )}
                </button>
              </TabsContent>

              {/* Model tab (NODE-03) */}
              <TabsContent value="model" className="mt-1.5">
                <Select
                  value={nodeData.selectedModel ?? undefined}
                  onValueChange={handleModelChange}
                >
                  <SelectTrigger
                    size="sm"
                    className="nodrag nowheel w-full text-xs h-7"
                  >
                    <SelectValue placeholder="Select model…" />
                  </SelectTrigger>
                  <SelectContent className="max-h-[min(20rem,60vh)]">
                    <SelectGroup>
                      <SelectItem value="__default__" className="text-xs text-muted-foreground italic">
                        Use default model
                      </SelectItem>
                    </SelectGroup>
                    <SelectSeparator />
                    {SUPPORTED_MODEL_GROUPS.map((group, idx) => (
                      <SelectGroup key={group.group}>
                        {idx > 0 && <SelectSeparator />}
                        <SelectLabel className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70">
                          {group.group}
                        </SelectLabel>
                        {group.models.map((m) => (
                          <SelectItem key={m.value} value={m.value} className="text-xs">
                            {m.label}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    ))}
                  </SelectContent>
                </Select>
              </TabsContent>
            </Tabs>
          )}
        </div>

        {/* IN handle — left edge (NODE-06) */}
        <Handle
          type="target"
          position={Position.Left}
          id="in"
          style={{
            width: 14,
            height: 14,
            background: pluginColor,
            border: '2px solid hsl(var(--background))',
            left: -7,
          }}
        />

        {/* OUT handle — right edge (NODE-06) */}
        <Handle
          type="source"
          position={Position.Right}
          id="out"
          style={{
            width: 14,
            height: 14,
            background: pluginColor,
            border: '2px solid hsl(var(--background))',
            right: -7,
          }}
        />
      </div>

      {/* Dialogs — portaled to document.body, outside React Flow transform */}
      <ContentEditorDialog
        open={contentEditorOpen}
        onOpenChange={setContentEditorOpen}
        nodeId={id}
        initialValue={nodeData.customPayload ?? null}
        pluginName={nodeData.pluginName}
        pluginId={nodeData.pluginId}
      />
      <AdvancedSettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        nodeId={id}
        initialSettings={nodeData.advancedSettings ?? DEFAULT_ADVANCED_SETTINGS}
        pluginName={nodeData.pluginName}
        pluginId={nodeData.pluginId}
        activeCustomSkills={activeCustomSkills}
        jurisdiction={jurisdiction}
        initialConnectorConfig={nodeData.connectorConfig}
        initialKBConfig={nodeData.kbConfig}
        initialLogicConfig={nodeData.logicConfig}
        scrollToSection={settingsInitialSection}
      />
    </>
  )
})

SpecialistNode.displayName = 'SpecialistNode'
