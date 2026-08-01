'use client'

import { useState, useCallback, useEffect, useRef, useMemo } from 'react'
import { UserIdProvider } from '@/lib/canvas/user-id-context'
import { useSearchParams } from 'next/navigation'
import { ReactFlow, Background, Controls, BackgroundVariant, useReactFlow, reconnectEdge } from '@xyflow/react'
import type { Node, Edge, Connection } from '@xyflow/react'
import { useShallow } from 'zustand/react/shallow'
import { GripHorizontal } from 'lucide-react'
import { useCanvasStore, stripRuntimeNodeState } from '@/lib/canvas/store'
import { actionSeverity } from '@/lib/canvas/execution-flags'
import type { NodeFlag } from '@/lib/canvas/execution-flags'
import { useExecutionStream } from '@/hooks/use-execution-stream'
import { SpecialistNode } from './nodes/specialist-node'
import { TriggerNode } from './nodes/trigger-node'
import { KnowledgeBaseNode, type KnowledgeBaseNodeData } from './nodes/knowledge-base-node'
import { LookAheadEdge } from './edges/look-ahead-edge'
import { CanvasSidebar } from './canvas-sidebar'
import { CanvasToolbar } from './canvas-toolbar'
import { ExecutionMonitor } from './execution-monitor'
import { AgentChatInput } from './agent-chat-input'
import { LivePreviewDrawer } from './live-preview-drawer'
import { ComposerView } from './composer-view'
import { OnboardingModal, shouldShowOnboarding } from './onboarding-modal'
import type { SpecialistNodeData } from './nodes/specialist-node'
import type { TriggerNodeData } from './nodes/trigger-node'
import type { PluginManifest } from '@/types/plugin'
import type { AgentResponse } from '@/actions/agent'
import type { WorkflowTemplate } from '@/lib/templates'
import type { WorkflowOutputData } from './workflow-output-renderer'

// CRITICAL: nodeTypes and edgeTypes defined at MODULE SCOPE — NOT inside the component.
// Defining inside the component creates a new object reference on every render,
// causing React Flow to re-mount all nodes/edges (see RESEARCH.md Pitfall 2).
const nodeTypes = {
  specialist: SpecialistNode,
  trigger: TriggerNode,
  knowledgeBase: KnowledgeBaseNode,
}
const edgeTypes = { lookahead: LookAheadEdge }

function CanvasFlowArea({
  sidebarOpen,
  onToggleSidebar,
  onRun,
  isExecuting,
  activeRunId,
  onStop,
  currentNodeId,
  initialSidebarTab,
  pendingPrompt,
  onPendingConsumed,
  onLoadTemplate,
  executionOutput,
  runJustCompleted,
  onRetryNode,
}: {
  sidebarOpen: boolean
  onToggleSidebar: () => void
  onRun: (runId: string) => void
  isExecuting: boolean
  activeRunId: string | null
  onStop: () => void
  /** Currently executing node ID — drives auto-pan */
  currentNodeId: string | null
  /** Initial sidebar tab from URL query param */
  initialSidebarTab?: string | null
  /** Prompt from Composer — auto-submitted by AgentChatInput on mount */
  pendingPrompt?: string | null
  /** Clear the pending prompt in the parent once consumed (prevents re-fire on remount) */
  onPendingConsumed?: () => void
  /** Template load handler — passed through to CanvasSidebar */
  onLoadTemplate?: (template: WorkflowTemplate) => void
  /** Execution output data for the right drawer */
  executionOutput?: WorkflowOutputData | null
  /** Signal that a run just completed */
  runJustCompleted?: boolean
  /** Phase 32: retry callback for failed nodes */
  onRetryNode?: (nodeId: string) => void
}) {
  const [previewOpen, setPreviewOpen] = useState(false)
  const [agentSummary, setAgentSummary] = useState<string | null>(null)

  const { nodes, edges, onNodesChange, onEdgesChange, onConnect, addNode, setEdges } = useCanvasStore(
    useShallow((s) => ({
      nodes: s.nodes,
      edges: s.edges,
      onNodesChange: s.onNodesChange,
      onEdgesChange: s.onEdgesChange,
      onConnect: s.onConnect,
      addNode: s.addNode,
      setEdges: s.setEdges,
    }))
  )

  const { screenToFlowPosition, setCenter, getNode, fitView, deleteElements } = useReactFlow()

  // --- Edge context menu (right-click) ---
  const [contextMenu, setContextMenu] = useState<{
    x: number
    y: number
    edgeId: string
  } | null>(null)

  const onEdgeContextMenu = useCallback(
    (event: React.MouseEvent, edge: Edge) => {
      event.preventDefault()
      setContextMenu({
        x: event.clientX,
        y: event.clientY,
        edgeId: edge.id,
      })
    },
    []
  )

  const closeContextMenu = useCallback(() => {
    setContextMenu(null)
  }, [])

  const deleteEdgeFromMenu = useCallback(() => {
    if (!contextMenu) return
    deleteElements({ edges: [{ id: contextMenu.edgeId }] })
    setContextMenu(null)
  }, [contextMenu, deleteElements])

  // Close context menu on outside click or Escape
  useEffect(() => {
    if (!contextMenu) return
    const handleClick = () => setContextMenu(null)
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setContextMenu(null)
    }
    document.addEventListener('click', handleClick)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('click', handleClick)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [contextMenu])

  // --- Reconnectable edges (drag to disconnect/reconnect) ---
  const onReconnect = useCallback(
    (oldEdge: Edge, newConnection: Connection) => {
      setEdges(reconnectEdge(oldEdge, newConnection, edges))
      // A rewire is a real edit; setEdges alone does not mark dirty.
      useCanvasStore.getState().markDirty()
    },
    [edges, setEdges]
  )

  // Wrap onLoadTemplate to add fitView after nodes are set
  const handleLoadTemplateWithFit = useCallback(
    (template: WorkflowTemplate) => {
      onLoadTemplate?.(template)
      // Re-fit viewport after React Flow processes the new nodes (next tick)
      requestAnimationFrame(() => {
        fitView({ maxZoom: 0.8, padding: 0.3 })
      })
    },
    [onLoadTemplate, fitView]
  )

  // Auto-pan to center the currently executing node
  // User can manually pan to override; auto-follow resumes when the next node starts.
  useEffect(() => {
    if (!currentNodeId) return
    const node = getNode(currentNodeId)
    if (!node) return

    const centerX = node.position.x + (node.measured?.width ?? 256) / 2
    const centerY = node.position.y + (node.measured?.height ?? 120) / 2
    setCenter(centerX, centerY, { zoom: 1, duration: 600 })
  }, [currentNodeId, getNode, setCenter])

  // Auto-open preview drawer when run completes with output
  useEffect(() => {
    if (runJustCompleted && executionOutput && executionOutput.nodeIds.length > 0) {
      setPreviewOpen(true)
    }
  }, [runJustCompleted, executionOutput])

  const handleDragOver = useCallback((event: React.DragEvent<HTMLDivElement>) => {
    // Only accept modular9-plugin drags
    if (event.dataTransfer.types.includes('application/modular9-plugin')) {
      event.preventDefault()
      event.dataTransfer.dropEffect = 'copy'
    }
  }, [])

  const handleDrop = useCallback(
    (event: React.DragEvent<HTMLDivElement>) => {
      event.preventDefault()
      const raw = event.dataTransfer.getData('application/modular9-plugin')
      if (!raw) return

      let plugin: PluginManifest
      try {
        plugin = JSON.parse(raw) as PluginManifest
      } catch {
        console.error('[CanvasShell] Failed to parse dropped plugin data')
        return
      }

      // D-01: KB plugin gets its own node type (not specialist) — isolates UX from specialist-node bloat.
      if (plugin.id === 'knowledge-base') {
        const pos = screenToFlowPosition({ x: event.clientX, y: event.clientY })
        const snapped = { x: Math.round(pos.x / 16) * 16, y: Math.round(pos.y / 16) * 16 }
        const kbData: KnowledgeBaseNodeData = {
          pluginId: 'knowledge-base',
          pluginName: plugin.name,
          pluginColor: plugin.color,
          pluginIcon: plugin.icon,
          status: 'idle',
        }
        addNode({
          id: crypto.randomUUID(),
          type: 'knowledgeBase',
          position: snapped,
          data: kbData as unknown as Record<string, unknown>,
        })
        return
      }

      // Convert screen coords to flow coords and snap to 16px grid
      const pos = screenToFlowPosition({ x: event.clientX, y: event.clientY })
      const snapped = {
        x: Math.round(pos.x / 16) * 16,
        y: Math.round(pos.y / 16) * 16,
      }

      const nodeData: SpecialistNodeData = {
        pluginId: plugin.id,
        pluginName: plugin.name,
        pluginColor: plugin.color,
        pluginIcon: plugin.icon,
        skills: plugin.skills,
        selectedSkill: null,
        selectedModel: null,
        status: 'idle',
        customPayload: null,
        advancedSettings: {
          lookAheadEnabled: false,
          lookAheadInstruction: '',
          temperature: 0.7,
          maxTokens: 4096,
          systemPrompt: '',
        },
      }

      addNode({
        id: crypto.randomUUID(),
        type: 'specialist',
        position: snapped,
        data: nodeData as unknown as Record<string, unknown>,
      })
    },
    [screenToFlowPosition, addNode]
  )

  const handleAddPlugin = useCallback(
    (plugin: PluginManifest) => {
      // D-01: KB plugin gets its own node type (not specialist) — isolates UX from specialist-node bloat.
      if (plugin.id === 'knowledge-base') {
        const pos = screenToFlowPosition({ x: window.innerWidth / 2, y: window.innerHeight / 2 })
        const snapped = { x: Math.round(pos.x / 16) * 16, y: Math.round(pos.y / 16) * 16 }
        const kbData: KnowledgeBaseNodeData = {
          pluginId: 'knowledge-base',
          pluginName: plugin.name,
          pluginColor: plugin.color,
          pluginIcon: plugin.icon,
          status: 'idle',
        }
        addNode({
          id: crypto.randomUUID(),
          type: 'knowledgeBase',
          position: snapped,
          data: kbData as unknown as Record<string, unknown>,
        })
        return
      }

      // Place new node at center of viewport
      const pos = screenToFlowPosition({ x: window.innerWidth / 2, y: window.innerHeight / 2 })
      const snapped = {
        x: Math.round(pos.x / 16) * 16,
        y: Math.round(pos.y / 16) * 16,
      }
      const nodeData: SpecialistNodeData = {
        pluginId: plugin.id,
        pluginName: plugin.name,
        pluginColor: plugin.color,
        pluginIcon: plugin.icon,
        skills: plugin.skills,
        selectedSkill: null,
        selectedModel: null,
        status: 'idle',
        customPayload: null,
        advancedSettings: {
          lookAheadEnabled: false,
          lookAheadInstruction: '',
          temperature: 0.7,
          maxTokens: 4096,
          systemPrompt: '',
        },
      }
      addNode({
        id: crypto.randomUUID(),
        type: 'specialist',
        position: snapped,
        data: nodeData as unknown as Record<string, unknown>,
      })
    },
    [screenToFlowPosition, addNode]
  )

  const handleAddTrigger = useCallback(() => {
    // Only one trigger node per canvas — skip if one already exists
    if (nodes.some((n) => n.type === 'trigger')) return

    // Place trigger node at left-center of viewport with default type 'chat'
    const pos = screenToFlowPosition({ x: window.innerWidth / 3, y: window.innerHeight / 2 })
    const snapped = {
      x: Math.round(pos.x / 16) * 16,
      y: Math.round(pos.y / 16) * 16,
    }
    const nodeData: TriggerNodeData = {
      type: 'chat',
      enabled: true,
    }
    addNode({
      id: crypto.randomUUID(),
      type: 'trigger',
      position: snapped,
      data: nodeData as unknown as Record<string, unknown>,
    })
  }, [nodes, screenToFlowPosition, addNode])

  const handleAgentResponse = useCallback((response: AgentResponse) => {
    setAgentSummary(response.summary)
    setPreviewOpen(true)
  }, [])

  // "New workflow" — deliberate fresh start. reset() clears nodes/edges and the
  // workflow identity (INITIAL_STATE.workflow.id is null), so the next Save creates
  // a new record instead of overwriting. Guards unsaved work, matching handleLoadTemplate.
  const handleNewWorkflow = useCallback(() => {
    const store = useCanvasStore.getState()
    const hasContent = store.nodes.length > 0
    if (hasContent && store.workflow.isDirty) {
      const confirmed = window.confirm(
        'Start a new workflow? Unsaved changes will be lost.\n\nContinue?'
      )
      if (!confirmed) return
    }
    store.reset()
  }, [])

  return (
    <div className="flex h-full w-full flex-col">
      <CanvasToolbar
        onToggleSidebar={onToggleSidebar}
        onRun={onRun}
        onStop={onStop}
        isExecuting={isExecuting}
        activeRunId={activeRunId}
        onAddTrigger={handleAddTrigger}
        onNewWorkflow={handleNewWorkflow}
      />
      <div className="relative flex-1">
        <CanvasSidebar isOpen={sidebarOpen} onClose={onToggleSidebar} initialTab={initialSidebarTab} onLoadTemplate={handleLoadTemplateWithFit} />
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          snapToGrid
          snapGrid={[16, 16]}
          defaultEdgeOptions={{ type: 'lookahead', animated: false }}
          colorMode="dark"
          fitView
          fitViewOptions={{ maxZoom: 0.9, padding: 0.3 }}
          onNodeDragStop={() => useCanvasStore.getState().markDirty()}
          deleteKeyCode={['Backspace', 'Delete']}
          onDragOver={handleDragOver}
          onDrop={handleDrop}
          isValidConnection={(connection) => connection.source !== connection.target}
          onEdgeContextMenu={onEdgeContextMenu}
          onPaneClick={closeContextMenu}
          onNodeDragStart={closeContextMenu}
          reconnectRadius={20}
          onReconnect={onReconnect}
          selectionOnDrag={false}
          selectionKeyCode="Shift"
          multiSelectionKeyCode="Meta"
        >
          <Background
            variant={BackgroundVariant.Dots}
            gap={16}
            size={1}
            color="#334155"
          />
          <Controls />
        </ReactFlow>

        {/* Edge right-click context menu */}
        {contextMenu && (
          <div
            style={{
              position: 'fixed',
              top: contextMenu.y,
              left: contextMenu.x,
              zIndex: 1000,
              background: 'var(--color-background-primary, hsl(var(--background)))',
              border: '0.5px solid var(--color-border-secondary, hsl(var(--border)))',
              borderRadius: '8px',
              padding: '4px',
              boxShadow: 'none',
              minWidth: '160px',
            }}
          >
            <button
              onClick={deleteEdgeFromMenu}
              style={{
                width: '100%',
                padding: '8px 12px',
                textAlign: 'left',
                background: 'transparent',
                border: 'none',
                cursor: 'pointer',
                fontSize: '13px',
                color: 'var(--color-text-danger, hsl(var(--destructive)))',
                borderRadius: '6px',
              }}
              onMouseEnter={(e) =>
                (e.currentTarget.style.background =
                  'var(--color-background-danger, hsl(var(--destructive) / 0.1))')
              }
              onMouseLeave={(e) =>
                (e.currentTarget.style.background = 'transparent')
              }
            >
              Remove connection
            </button>
          </div>
        )}

        {nodes.length === 0 && (
          <div
            className="pointer-events-none absolute inset-y-0 flex items-center justify-center transition-all duration-300 ease-in-out"
            style={{
              left: sidebarOpen ? '272px' : '0',
              right: previewOpen ? '336px' : '0'
            }}
          >
            <p className="text-sm text-muted-foreground select-none">
              Drag a plugin from the library to start
            </p>
          </div>
        )}

        {/* Hide Composer bar when a node settings panel is open to avoid z-index overlap */}
        {!nodes.some((n) => n.selected) && (
          <AgentChatInput
            sidebarOpen={sidebarOpen}
            previewOpen={previewOpen}
            onResponse={handleAgentResponse}
            pendingPrompt={pendingPrompt}
            onPendingConsumed={onPendingConsumed}
          />
        )}
        <LivePreviewDrawer
          isOpen={previewOpen}
          onToggle={() => setPreviewOpen(!previewOpen)}
          agentSummary={agentSummary}
          executionOutput={executionOutput}
          runJustCompleted={runJustCompleted}
          onAddPlugin={handleAddPlugin}
          onRetryNode={onRetryNode}
        />
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Drag-to-resize handle for the execution monitor
// ---------------------------------------------------------------------------

function DragHandle({ onDrag }: { onDrag: (deltaY: number) => void }) {
  const dragging = useRef(false)
  const lastY = useRef(0)

  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    dragging.current = true
    lastY.current = e.clientY
    ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
  }, [])

  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!dragging.current) return
      const delta = lastY.current - e.clientY // negative = drag up = grow monitor
      lastY.current = e.clientY
      onDrag(delta)
    },
    [onDrag]
  )

  const handlePointerUp = useCallback(() => {
    dragging.current = false
  }, [])

  return (
    <div
      className="h-2 shrink-0 flex items-center justify-center cursor-row-resize bg-border/40 hover:bg-primary/30 active:bg-primary/40 transition-colors select-none touch-none"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
    >
      <GripHorizontal className="size-4 text-muted-foreground" />
    </div>
  )
}

// ---------------------------------------------------------------------------
// CanvasShell
// ---------------------------------------------------------------------------

const MIN_MONITOR_HEIGHT = 80
const MAX_MONITOR_RATIO = 0.75
const DEFAULT_MONITOR_HEIGHT = 280

export function CanvasShell({ initialShowComposer = false, userId }: { initialShowComposer?: boolean; userId: string }) {
  const searchParams = useSearchParams()
  const sidebarParam = searchParams.get('sidebar')
  const viewParam = searchParams.get('view')
  const workflowIdParam = searchParams.get('workflowId')

  // Open a workflow addressed by ?workflowId= (import flow navigates here).
  // Runs once per param value; loads the same neutral state as WorkflowList.
  useEffect(() => {
    if (!workflowIdParam) return
    let stale = false
    ;(async () => {
      try {
        const { loadWorkflow } = await import('@/actions/workflows')
        const result = await loadWorkflow(workflowIdParam)
        if (stale) return
        const canvas = result.canvas as { nodes: Node[]; edges: Edge[] } | null
        const store = useCanvasStore.getState()
        store.setNodes(stripRuntimeNodeState(canvas?.nodes ?? []))
        store.setEdges(canvas?.edges ?? [])
        store.clearNodeFlags()
        store.clearLastGateFailures()
        store.setWorkflow({ id: result.id, name: result.name })
        store.markClean()
        setShowComposer(false)
        // Drop the param so refresh/back does not re-trigger the load.
        window.history.replaceState({}, '', '/canvas')
      } catch (err) {
        console.error('[CanvasShell] Failed to open ?workflowId= workflow:', err)
      }
    })()
    return () => {
      stale = true
    }
  }, [workflowIdParam])

  // Composer state — shown for new users (zero workflows) or via nav action
  const [showComposer, setShowComposer] = useState(
    initialShowComposer || viewParam === 'composer'
  )
  const [pendingPrompt, setPendingPrompt] = useState<string | null>(null)

  // Onboarding modal — shown once on first canvas visit (localStorage check)
  const [showOnboarding, setShowOnboarding] = useState(() => shouldShowOnboarding())

  // Open sidebar if query param is present, otherwise default open
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [sidebarTab, setSidebarTab] = useState<string | null>(sidebarParam)
  const [monitorOpen, setMonitorOpen] = useState(false)
  const [monitorHeight, setMonitorHeight] = useState(DEFAULT_MONITOR_HEIGHT)
  const [activeRunId, setActiveRunId] = useState<string | null>(null)
  const [runActive, setRunActive] = useState(false)
  const [currentNodeId, setCurrentNodeId] = useState<string | null>(null)
  const [runJustCompleted, setRunJustCompleted] = useState(false)
  const shellRef = useRef<HTMLDivElement>(null)

  // Shared execution stream — lifted here so both ExecutionMonitor
  // and LivePreviewDrawer (workflow output renderer) share the same data
  const stream = useExecutionStream(activeRunId)

  // --- LogicBadge gate-failure signal ---
  // Reads failures from traceData and writes them into the canvas store so the
  // LogicBadge badge component can subscribe without prop drilling.
  const recordGateFailure = useCanvasStore((s) => s.recordGateFailure)
  const clearGateFailure = useCanvasStore((s) => s.clearGateFailure)
  const clearLastGateFailures = useCanvasStore((s) => s.clearLastGateFailures)
  const setNodeFlags = useCanvasStore((s) => s.setNodeFlags)
  const clearNodeFlags = useCanvasStore((s) => s.clearNodeFlags)

  // New run starting: reset all prior gate failures and node flags.
  // Placed separately from handleRun (which is a callback, not an effect) so
  // the clear fires synchronously when activeRunId changes, before traceData
  // arrives, with no race against the traceData effect below.
  useEffect(() => {
    clearLastGateFailures()
    clearNodeFlags()
  }, [activeRunId, clearLastGateFailures, clearNodeFlags])

  // Scan traceData on every update: find the most-recent failed gate per node.
  // Iterates steps newest-to-oldest and records the first (latest) failure found.
  // If a node has no failing gate, clears its entry so stale badges don't persist.
  // Also derives NodeFlag arrays from all failed gate results across all steps,
  // plus node-level error logs, and writes them into the store for Tasks B/C/D.
  useEffect(() => {
    // Build a working map of flags keyed by nodeId so error-log nodes that have
    // no traceData entry are also covered.
    const flagsMap = new Map<string, NodeFlag[]>()

    for (const [nodeId, td] of stream.traceData) {
      // --- Existing LogicBadge logic (unchanged) ---
      let lastFailedGate: string | null = null
      for (let i = td.steps.length - 1; i >= 0; i--) {
        const step = td.steps[i]!
        const failed = step.gateResults.find((g) => !g.passed)
        if (failed) {
          lastFailedGate = failed.gateName
          break
        }
      }
      if (lastFailedGate) {
        recordGateFailure(nodeId, lastFailedGate)
      } else {
        clearGateFailure(nodeId)
      }

      // --- NodeFlag derivation: collect every failed gate result across all steps ---
      const flags: NodeFlag[] = []
      for (const step of td.steps) {
        for (const gr of step.gateResults) {
          if (!gr.passed) {
            flags.push({
              gateName: gr.gateName,
              failureMessage: gr.failureMessage,
              actionTaken: gr.actionTaken,
              severity: actionSeverity(gr.actionTaken),
            })
          }
        }
      }
      flagsMap.set(nodeId, flags)
    }

    // Execution-error flags are appended after gate failures deliberately:
    // a node can have both gate failures and a terminal execution error.
    for (const log of stream.nodeLogsArray) {
      if (log.status === 'error') {
        const existing = flagsMap.get(log.nodeId) ?? []
        flagsMap.set(log.nodeId, [
          ...existing,
          {
            gateName: 'execution',
            failureMessage: log.error ?? 'Node execution failed',
            actionTaken: null,
            severity: 'critical' as const,
          },
        ])
      }
    }

    // Clear flags for nodes no longer represented in this stream snapshot
    const { nodeFlags } = useCanvasStore.getState()
    for (const nodeId of nodeFlags.keys()) {
      if (!flagsMap.has(nodeId)) {
        flagsMap.set(nodeId, [])
      }
    }

    // Write the complete desired state: one setNodeFlags call per node that
    // appears in traceData or has an error log (including empty arrays so
    // cleared states propagate and stale flags are removed).
    for (const [nodeId, flags] of flagsMap) {
      setNodeFlags(nodeId, flags)
    }
  }, [stream.traceData, stream.nodeLogsArray, recordGateFailure, clearGateFailure, setNodeFlags])

  // Build WorkflowOutputData from the execution stream for the output renderer.
  // Extract ordered node IDs from timeline items of type 'node'.
  const executionOutput = useMemo((): WorkflowOutputData | null => {
    if (stream.status === 'idle' || stream.status === 'connecting') return null
    const nodeIds = stream.timelineOrder
      .filter((item): item is { type: 'node'; nodeId: string } => item.type === 'node')
      .map((item) => item.nodeId)
    // If we have neither nodes NOR a summary, there is nothing to show.
    if (nodeIds.length === 0 && !stream.summary) return null
    return {
      nodeIds,
      nodeLogs: stream.nodeLogs,
      status: stream.status,
      runError: stream.error,
      summary: stream.summary,
      summaryGeneratedAt: stream.summaryGeneratedAt,
    }
    // stream.error is read into runError above, so it must be a dependency:
    // without it a run that fails after the last node log keeps rendering the
    // stale (null) error in the output panel.
  }, [stream.status, stream.timelineOrder, stream.nodeLogs, stream.error, stream.summary, stream.summaryGeneratedAt])

  // Toggle composer-active class on <html> so the nav button twinkle pauses
  useEffect(() => {
    document.documentElement.classList.toggle('composer-active', showComposer)
    return () => document.documentElement.classList.remove('composer-active')
  }, [showComposer])

  // Listen for sidebar navigation events from the platform sidebar
  useEffect(() => {
    function handlePlugins() {
      setSidebarTab('plugins')
      setSidebarOpen(true)
      setShowComposer(false)
    }
    function handleWorkflows() {
      setSidebarTab('workflows')
      setSidebarOpen(true)
      setShowComposer(false)
    }
    function handleTemplates() {
      setSidebarTab('templates')
      setSidebarOpen(true)
      setShowComposer(false)
    }
    function handleComposerOpen() {
      setShowComposer(true)
      setPendingPrompt(null)
    }
    window.addEventListener('modular9:sidebar:plugins', handlePlugins)
    window.addEventListener('modular9:sidebar:workflows', handleWorkflows)
    window.addEventListener('modular9:sidebar:templates', handleTemplates)
    window.addEventListener('modular9:composer:open', handleComposerOpen)
    return () => {
      window.removeEventListener('modular9:sidebar:plugins', handlePlugins)
      window.removeEventListener('modular9:sidebar:workflows', handleWorkflows)
      window.removeEventListener('modular9:sidebar:templates', handleTemplates)
      window.removeEventListener('modular9:composer:open', handleComposerOpen)
    }
  }, [])

  const toggleSidebar = useCallback(() => {
    setSidebarOpen((prev) => !prev)
  }, [])

  const handleRun = useCallback((runId: string) => {
    setActiveRunId(runId)
    setRunActive(true)
    setMonitorOpen(true)
    setRunJustCompleted(false)
  }, [])

  const handleStop = useCallback(() => {
    // Optimistic UI: flip the toolbar back to "Run" immediately on confirm,
    // independent of SSE delivery. The SSE run:cancelled event (from cancel
    // route, or worker as backup) still arrives and triggers handleRunEnd
    // for terminal-state bookkeeping (runJustCompleted etc.).
    setRunActive(false)
    setCurrentNodeId(null)
  }, [])

  // Called by ExecutionMonitor when the run reaches a terminal state.
  // Clears runActive so the toolbar switches from Stop back to Run.
  // activeRunId is kept so the monitor can still display results.
  const handleRunEnd = useCallback(() => {
    setRunActive(false)
    setCurrentNodeId(null)
    setRunJustCompleted(true)
  }, [])

  // Phase 32: Retry a failed node — calls the retry API and starts a new run
  // Use a ref for activeRunId to avoid stale closures in the callback
  const activeRunIdRef = useRef(activeRunId)
  activeRunIdRef.current = activeRunId

  const handleRetryNode = useCallback(async (nodeId: string) => {
    const runId = activeRunIdRef.current
    console.log('[CanvasShell] handleRetryNode called', { nodeId, runId })
    if (!runId) {
      console.error('[CanvasShell] Cannot retry — no activeRunId')
      alert('Cannot retry — no active run. Please run the workflow first.')
      return
    }
    try {
      const url = `/api/executions/${runId}/retry`
      console.log('[CanvasShell] Posting retry to', url)
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nodeId }),
      })
      if (!res.ok) {
        const text = await res.text()
        console.error('[CanvasShell] Retry failed:', res.status, text)
        alert(`Retry failed (${res.status}): ${text}`)
        return
      }
      const data = (await res.json()) as { runId: string }
      console.log('[CanvasShell] Retry started new run:', data.runId)
      // Start the new retry run
      setActiveRunId(data.runId)
      setRunActive(true)
      setMonitorOpen(true)
      setRunJustCompleted(false)
    } catch (err) {
      console.error('[CanvasShell] Retry request failed:', err)
      alert(`Retry request failed: ${err instanceof Error ? err.message : String(err)}`)
    }
  }, []) // No deps — uses ref for activeRunId

  const handleMonitorClose = useCallback(() => {
    setMonitorOpen(false)
    setActiveRunId(null)
    setRunActive(false)
    setCurrentNodeId(null)
  }, [])

  // Called by ExecutionMonitor when the active (currently-executing) node changes.
  // Drives auto-pan in CanvasFlowArea.
  const handleCurrentNodeChange = useCallback((nodeId: string | null) => {
    setCurrentNodeId(nodeId)
  }, [])

  // Called by ExecutionMonitor when a node's status changes via SSE events.
  // Updates the canvas store so specialist-node glow animations update in real-time.
  // Runtime variant: status is not part of the definition, must not mark dirty,
  // and the store no-ops when the status is unchanged (this fires per SSE event).
  const handleNodeStatusChange = useCallback(
    (nodeId: string, status: 'running' | 'complete' | 'error') => {
      useCanvasStore.getState().updateNodeRuntimeData(nodeId, { status })
    },
    []
  )

  // Drag-to-resize handler: deltaY > 0 means drag up = grow monitor
  const handleDrag = useCallback((deltaY: number) => {
    setMonitorHeight((prev) => {
      const shellHeight = shellRef.current?.clientHeight ?? 600
      const maxHeight = shellHeight * MAX_MONITOR_RATIO
      const next = prev + deltaY
      return Math.max(MIN_MONITOR_HEIGHT, Math.min(maxHeight, next))
    })
  }, [])

  // Template load handler — confirms if canvas has unsaved work, then replaces canvas state
  const handleLoadTemplate = useCallback((template: WorkflowTemplate) => {
    const store = useCanvasStore.getState()
    const hasContent = store.nodes.length > 0
    const isDirty = store.workflow.isDirty

    if (hasContent && isDirty) {
      const confirmed = window.confirm(
        `Loading "${template.name}" will replace your current canvas. Unsaved changes will be lost.\n\nContinue?`
      )
      if (!confirmed) return
    }

    // Execution state is runtime-only: templates load neutral
    store.setNodes(stripRuntimeNodeState(template.canvas.nodes))
    store.setEdges(template.canvas.edges)
    store.clearNodeFlags()
    store.clearLastGateFailures()
    store.setWorkflow({ id: null, name: template.name })
    store.markDirty()

    // Close sidebar to show the loaded template on canvas.
    // Do NOT set pendingPrompt here — template loads should not auto-call the agent.
    // Agent summary should only populate after a user-initiated run.
    setSidebarOpen(false)
  }, [])

  // Composer handlers. Returns false when the user declines the replace-canvas
  // confirm so ComposerView can unlock its submitting state.
  const handleComposerSubmit = useCallback((prompt: string): boolean => {
    // Composer cards / view build a NEW workflow. Reset the workflow identity so
    // the next Save CREATES a fresh record instead of overwriting whatever saved
    // workflow was previously open (the in-canvas AI bar handles refinement and
    // intentionally keeps the current id). Mirror handleLoadTemplate's guard +
    // id:null reset.
    const store = useCanvasStore.getState()
    const hasContent = store.nodes.length > 0
    if (hasContent && store.workflow.isDirty) {
      const confirmed = window.confirm(
        'Generating a new workflow will replace your current canvas. Unsaved changes will be lost.\n\nContinue?'
      )
      if (!confirmed) return false
    }
    store.setWorkflow({ id: null, name: 'Untitled Workflow' })

    setShowComposer(false)
    setPendingPrompt(prompt)
    // Clean up URL if it had ?view=composer
    if (viewParam === 'composer') {
      window.history.replaceState({}, '', '/canvas')
    }
    return true
  }, [viewParam])

  // Null out the pending prompt once AgentChatInput consumes it, so a remount
  // (e.g. hydration regeneration) sees null and does not re-fire the agent.
  const handlePendingConsumed = useCallback(() => setPendingPrompt(null), [])

  const handleComposerSkip = useCallback(() => {
    setShowComposer(false)
    if (viewParam === 'composer') {
      window.history.replaceState({}, '', '/canvas')
    }
  }, [viewParam])

  // Onboarding modal handlers
  const handleOnboardingComposer = useCallback(() => {
    setShowOnboarding(false)
    setShowComposer(true)
  }, [])

  const handleOnboardingTemplates = useCallback(() => {
    setShowOnboarding(false)
    setSidebarTab('templates')
    setSidebarOpen(true)
  }, [])

  const handleOnboardingScratch = useCallback(() => {
    setShowOnboarding(false)
  }, [])

  // Derive isExecuting from runActive flag — true while execution is in progress
  // Toolbar uses this for Run/Stop visibility
  const isExecuting = monitorOpen && runActive

  // Composer view — fullscreen entry point for new/empty-state users
  if (showComposer) {
    return (
      <UserIdProvider value={userId}>
        <ComposerView onSubmit={handleComposerSubmit} onSkip={handleComposerSkip} />
      </UserIdProvider>
    )
  }

  return (
    <UserIdProvider value={userId}>
    <div ref={shellRef} className="flex h-full flex-col overflow-hidden">
      {/* Onboarding modal — first-time visitors only */}
      {showOnboarding && (
        <OnboardingModal
          onComposer={handleOnboardingComposer}
          onTemplates={handleOnboardingTemplates}
          onScratch={handleOnboardingScratch}
        />
      )}

      {/* Main canvas area — fills remaining space */}
      <div className="flex-1 min-h-0">
        <CanvasFlowArea
          sidebarOpen={sidebarOpen}
          onToggleSidebar={toggleSidebar}
          onRun={handleRun}
          isExecuting={isExecuting}
          activeRunId={activeRunId}
          onStop={handleStop}
          currentNodeId={currentNodeId}
          initialSidebarTab={sidebarTab}
          pendingPrompt={pendingPrompt}
          onPendingConsumed={handlePendingConsumed}
          onLoadTemplate={handleLoadTemplate}
          executionOutput={executionOutput}
          runJustCompleted={runJustCompleted}
          onRetryNode={handleRetryNode}
        />
      </div>

      {/* Execution monitor panel — drag handle + fixed-height panel */}
      {monitorOpen && (
        <>
          <DragHandle onDrag={handleDrag} />
          <div className="shrink-0 overflow-hidden" style={{ height: monitorHeight }}>
            <ExecutionMonitor
              stream={stream}
              onClose={handleMonitorClose}
              onCurrentNodeChange={handleCurrentNodeChange}
              onNodeStatusChange={handleNodeStatusChange}
              onRunEnd={handleRunEnd}
              onRetryNode={handleRetryNode}
            />
          </div>
        </>
      )}
    </div>
    </UserIdProvider>
  )
}
