'use client'

import { memo, useState, useEffect, useMemo, useRef } from 'react'
import { Handle, Position, type NodeProps } from '@xyflow/react'
import { Code, Settings, Pin } from 'lucide-react'
import { useCanvasStore } from '@/lib/canvas/store'
import { useShallow } from 'zustand/react/shallow'
import type { PluginManifest } from '@/types/plugin'
import { CONNECTOR_IDS } from '@/lib/plugins/packs'
import dynamic from 'next/dynamic'
// Both dialogs render behind boolean open state and carry heavy payloads
// (plugin example data, settings sections). next/dynamic keeps them out of
// the canvas route's eager bundle; they load on first open. No loading
// fallback: a dialog appearing one tick after click needs no spinner.
const ContentEditorDialog = dynamic(
  () => import('./content-editor-dialog').then((m) => m.ContentEditorDialog),
  { ssr: false },
)
const AdvancedSettingsDialog = dynamic(
  () => import('./advanced-settings-dialog').then((m) => m.AdvancedSettingsDialog),
  { ssr: false },
)
import { DEFAULT_ADVANCED_SETTINGS } from '@/lib/canvas/advanced-settings-defaults'
import { CONNECTOR_META } from '@/lib/canvas/connector-meta'
import type { LookAheadEdgeData } from '@/lib/execution/look-ahead-filter'
import type { ConnectorConfig } from '@/lib/execution/connector-executor'
import { LogicBadge } from '@/components/logic/logic-badge'
import { ExecutionFlagChip } from './execution-flag-chip'
import { ConnectorNodeBody } from './connector-node-body'
import { SpecialistNodeTabs } from './specialist-node-tabs'
import { useModelCatalog } from '@/lib/models/use-model-catalog'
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

const STATUS_COLORS: Record<SpecialistNodeData['status'], string> = {
  idle: 'bg-muted-foreground/40',
  pending: 'bg-yellow-400',
  running: 'bg-blue-400 animate-pulse',
  complete: 'bg-green-400',
  error: 'bg-red-400',
}

function getStatusClasses(): string {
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
// In-flight guard: N nodes mount together on canvas load; without it each
// fires its own /api/plugins fetch before the first one populates the cache.
let pluginFetch: Promise<PluginManifest[]> | null = null

// Exported so workflow-output-renderer shares the same module-level cache —
// registry colors are authoritative now that the Composer no longer emits pluginColor.
export function usePlugins() {
  const [plugins, setPlugins] = useState<PluginManifest[]>(pluginCache || [])

  useEffect(() => {
    if (pluginCache) return
    if (!pluginFetch) {
      pluginFetch = fetch('/api/plugins')
        .then((r) => r.json())
        .then((data: PluginManifest[]) => {
          pluginCache = data
          return data
        })
        .finally(() => {
          pluginFetch = null
        })
    }
    let stale = false
    pluginFetch
      .then((data) => {
        if (!stale) setPlugins(data)
      })
      .catch((err) => {
        console.error('[SpecialistNode] Failed to load plugins:', err)
      })
    return () => {
      stale = true
    }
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

// Dialog mounting with a first-open latch: each dynamic dialog mounts on its
// first open and stays mounted after (preserves the Radix close animation +
// instant re-open), so the dialog chunk only downloads when a user opens one.
function NodeDialogs({
  nodeId,
  nodeData,
  jurisdiction,
  activeCustomSkills,
  contentEditorOpen,
  setContentEditorOpen,
  settingsOpen,
  setSettingsOpen,
  settingsInitialSection,
}: {
  nodeId: string
  nodeData: SpecialistNodeData
  jurisdiction: string | null
  activeCustomSkills: string[]
  contentEditorOpen: boolean
  setContentEditorOpen: (open: boolean) => void
  settingsOpen: boolean
  setSettingsOpen: (open: boolean) => void
  settingsInitialSection: 'general' | 'logic'
}) {
  const touched = useRef({ editor: false, settings: false })
  if (contentEditorOpen) touched.current.editor = true
  if (settingsOpen) touched.current.settings = true
  return (
    <>
      {touched.current.editor && (
        <ContentEditorDialog
          open={contentEditorOpen}
          onOpenChange={setContentEditorOpen}
          nodeId={nodeId}
          initialValue={nodeData.customPayload ?? null}
          pluginName={nodeData.pluginName}
          pluginId={nodeData.pluginId}
        />
      )}
      {touched.current.settings && (
        <AdvancedSettingsDialog
          open={settingsOpen}
          onOpenChange={setSettingsOpen}
          nodeId={nodeId}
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
      )}
    </>
  )
}

// Pin indicator (output pinned = skipped on next run) + execution status dot.
function PinAndStatus({ pinned, status }: { pinned: boolean; status: SpecialistNodeData['status'] }) {
  return (
    <>
      {pinned && (
        <span
          className="flex items-center gap-0.5 rounded-full bg-primary/20 text-primary px-1 py-px text-[8px] font-bold leading-none"
          title="Output pinned — will skip execution on next run"
        >
          <Pin className="size-2" />
        </span>
      )}
      <div
        className={['size-1.5 rounded-full', STATUS_COLORS[status]].join(' ')}
        title={STATUS_LABELS[status]}
      />
    </>
  )
}

// Resolve color from the plugin registry by pluginId — the Composer no longer
// emits pluginColor (slimmed to save output tokens), and registry colors are
// authoritative anyway. Fall back to any stored value, then the default.
function resolvePluginColor(plugins: PluginManifest[], nodeData: SpecialistNodeData): string {
  return plugins.find((p) => p.id === nodeData.pluginId)?.color || nodeData.pluginColor || '#6366f1'
}

// Auto-clear orphaned selectedModel: if the persisted value is not in the
// tenant's live catalog, reset to null (use default) so the canvas JSON stays
// in sync with what the UI can actually offer. updateNodeData sets isDirty.
//
// Gated on a SUCCESSFUL, NON-EMPTY catalog. The allowlist used to be a static
// constant that was always present; it is now a network fetch, and treating a
// failed or still-loading fetch as "not in the list" would silently wipe every
// node's model on a transient /api/models error.
function useOrphanedModelReset(id: string, selectedModel: string | null) {
  const catalog = useModelCatalog()

  useEffect(() => {
    if (!selectedModel) return
    if (catalog.status !== 'ready') return
    const values = new Set(catalog.groups.flatMap((g) => g.models.map((m) => m.value)))
    if (values.size === 0) return
    if (values.has(selectedModel)) return

    if (process.env.NODE_ENV === 'development') {
      console.warn(`[SpecialistNode] Orphaned model on node ${id}: "${selectedModel}". Cleared to null.`)
    }
    useCanvasStore.getState().updateNodeData(id, { selectedModel: null })
  }, [catalog, id, selectedModel])
}

// Active custom skills count badge (hidden at zero).
function ActiveSkillsBadge({ count }: { count: number }) {
  if (count === 0) return null
  return (
    <span
      className="rounded-full bg-primary/20 text-primary px-1.5 py-px text-[8px] font-bold leading-none"
      title={`${count} custom skill${count !== 1 ? 's' : ''} active`}
    >
      {count}S
    </span>
  )
}

// Per-node look-ahead presence/activity derived from the edge list.
function useLookAheadIndicators(id: string) {
  const edges = useCanvasStore(useShallow((s) => s.edges))
  return useMemo(() => {
    let hasOutgoing = false
    let hasIncoming = false
    let outgoingFilterActive = false
    let incomingFilterActive = false
    for (const edge of edges) {
      const d = edge.data as LookAheadEdgeData | undefined
      if (edge.source === id) {
        hasOutgoing = true
        if (d?.filterEnabled) outgoingFilterActive = true
      }
      if (edge.target === id) {
        hasIncoming = true
        if (d?.filterEnabled) incomingFilterActive = true
      }
    }
    return { hasOutgoing, hasIncoming, outgoingFilterActive, incomingFilterActive }
  }, [edges, id])
}

// Thin red bars on the card outline marking look-ahead presence (dim) or an
// active filter (flashing).
function LookAheadIndicatorBars({
  hasOutgoing,
  hasIncoming,
  outgoingFilterActive,
  incomingFilterActive,
}: ReturnType<typeof useLookAheadIndicators>) {
  return (
    <>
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
    </>
  )
}

export const SpecialistNode = memo(({ id, data, selected }: NodeProps) => {
  const nodeData = data as unknown as SpecialistNodeData
  const plugins = usePlugins()
  const jurisdiction = useJurisdiction()
  const updateNodeData = useCanvasStore.getState().updateNodeData

  const pluginColor = resolvePluginColor(plugins, nodeData)
  const status = nodeData.status || 'idle'
  const isConnectorNode = !!nodeData.pluginId && CONNECTOR_IDS.includes(nodeData.pluginId)

  useOrphanedModelReset(id, nodeData.selectedModel ?? null)

  // Narrow flag subscription — referentially stable when the flags array is unchanged
  const flags = useCanvasStore((s) => s.nodeFlags.get(id))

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

  const lookAhead = useLookAheadIndicators(id)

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

  function handleConnectorActionChange(action: string) {
    updateNodeData(id, {
      connectorConfig: { ...connectorConfig, action, params: {} },
    })
  }

  function handleLogicBadgeClick() {
    const displayState =
      logicExecState.state === 'idle'
        ? (logicSummary.hasLogic ? 'enabled' : 'none')
        : logicExecState.state
    emitBadgeClicked({ userId, nodeId: id, state: displayState })
    emitTabOpened({ userId, nodeId: id, source: 'badge' })
    setSettingsInitialSection('logic')
    setSettingsOpen(true)
  }

  return (
    <>
      <div
        className={getStatusClasses()}
        style={selected ? {
          boxShadow: `0 0 0 1.5px ${pluginColor}44, 0 0 8px 0 ${pluginColor}22`,
        } : undefined}
      >
        <LookAheadIndicatorBars {...lookAhead} />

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
              <ActiveSkillsBadge count={activeSkillCount} />
              {/* Execution flag chip — shows count + worst severity when flags are present */}
              {flags && <ExecutionFlagChip flags={flags} />}
              {/* Logic badge — opens Advanced Settings scrolled to the Logic section */}
              <LogicBadge
                hasLogic={logicSummary.hasLogic}
                strategy={logicSummary.strategy}
                contractCount={logicSummary.contractCount}
                gateCount={logicSummary.gateCount}
                executionState={logicExecState.state}
                failedGateName={logicExecState.failedGateName}
                onClick={handleLogicBadgeClick}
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
              <PinAndStatus pinned={!!nodeData.pinnedOutput} status={status} />
            </div>
          </div>

          {/* Inline Plugin / Skill / Model tabs */}
          {/* CRITICAL: nodrag class prevents React Flow intercepting clicks */}
          {isConnectorNode ? (
            /* Connectors: 3 remapped slots — Name, Action, Auth */
            <ConnectorNodeBody
              pluginColor={pluginColor}
              pluginName={nodeData.pluginName}
              meta={connectorMeta}
              config={connectorConfig}
              onActionChange={handleConnectorActionChange}
            />
          ) : (
            /* Specialists: full Plugin / Skill / Model tabs */
            <SpecialistNodeTabs
              plugins={plugins}
              pluginId={nodeData.pluginId}
              selectedModel={nodeData.selectedModel ?? null}
              activeSkillCount={activeSkillCount}
              onPluginChange={handlePluginChange}
              onModelChange={handleModelChange}
              onOpenSkills={() => {
                setSettingsInitialSection('general')
                setSettingsOpen(true)
              }}
            />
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

      <NodeDialogs
        nodeId={id}
        nodeData={nodeData}
        jurisdiction={jurisdiction}
        activeCustomSkills={activeCustomSkills}
        contentEditorOpen={contentEditorOpen}
        setContentEditorOpen={setContentEditorOpen}
        settingsOpen={settingsOpen}
        setSettingsOpen={setSettingsOpen}
        settingsInitialSection={settingsInitialSection}
      />
    </>
  )
})

SpecialistNode.displayName = 'SpecialistNode'
