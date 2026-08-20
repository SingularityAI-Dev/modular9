'use client'

// Canvas route orchestrator. CanvasShell wires the composer/onboarding views,
// the run lifecycle (use-canvas-run-orchestration), the SSE stream and its
// store bridge (use-execution-flag-sync), deep links and nav events; the
// CanvasFlowArea below it owns the React Flow surface and its interactions.

import { useState, useCallback, useEffect, useRef, useMemo, memo } from 'react'
import { UserIdProvider } from '@/lib/canvas/user-id-context'
import { useSearchParams } from 'next/navigation'
import { ReactFlow, Background, Controls, BackgroundVariant, useReactFlow, reconnectEdge } from '@xyflow/react'
import type { Edge, Connection } from '@xyflow/react'
import { useShallow } from 'zustand/react/shallow'
import { useCanvasStore, stripRuntimeNodeState } from '@/lib/canvas/store'
import { useExecutionStream } from '@/hooks/use-execution-stream'
import { useExecutionFlagSync } from '@/hooks/canvas/use-execution-flag-sync'
import { useCanvasRunOrchestration } from '@/hooks/canvas/use-canvas-run-orchestration'
import { useCanvasNavEvents } from '@/hooks/canvas/use-canvas-nav-events'
import { useWorkflowDeepLink } from '@/hooks/canvas/use-workflow-deep-link'
import { createNodeFromPlugin } from '@/lib/canvas/create-node-from-plugin'
import { SpecialistNode } from './nodes/specialist-node'
import { TriggerNode } from './nodes/trigger-node'
import { KnowledgeBaseNode } from './nodes/knowledge-base-node'
import { LookAheadEdge } from './edges/look-ahead-edge'
import dynamic from 'next/dynamic'
import { CanvasSidebar } from './canvas-sidebar'
import { CanvasToolbar } from './canvas-toolbar'
import { AgentChatInput } from './agent-chat-input'
import { LivePreviewDrawer } from './live-preview-drawer'
import { shouldShowOnboarding } from './onboarding-modal'
// Conditionally-rendered surfaces load on first use, not in the eager bundle:
// the monitor only exists during a run, the composer is an alternate
// fullscreen view, onboarding renders once per browser.
const ExecutionMonitor = dynamic(() => import('./execution-monitor').then((m) => m.ExecutionMonitor), { ssr: false })
const ComposerView = dynamic(() => import('./composer-view').then((m) => m.ComposerView), { ssr: false })
const OnboardingModal = dynamic(() => import('./onboarding-modal').then((m) => m.OnboardingModal), { ssr: false })
import { EdgeContextMenu, useEdgeContextMenu } from './edge-context-menu'
import { MonitorDragHandle } from './monitor-drag-handle'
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

// The same rule covers every non-primitive <ReactFlow> prop: a fresh identity
// per render churns React Flow's internals per render — and CanvasShell
// re-renders per SSE commit during a run.
const SNAP_GRID: [number, number] = [16, 16]
const DEFAULT_EDGE_OPTIONS = { type: 'lookahead', animated: false }
const FIT_VIEW_OPTIONS = { maxZoom: 0.9, padding: 0.3 }
const DELETE_KEY_CODES = ['Backspace', 'Delete']
const isValidConnection = (connection: Connection | Edge) => connection.source !== connection.target
const markDirtyOnDragStop = () => useCanvasStore.getState().markDirty()

// memo: CanvasShell re-renders on every coalesced SSE commit; the flow area's
// props are stable between commits, so the entire <ReactFlow> tree (the
// dominant render cost) skips those re-renders.
const CanvasFlowArea = memo(function CanvasFlowArea({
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

  const { nodes, edges, onNodesChange, onEdgesChange, onConnect, addNode } = useCanvasStore(
    useShallow((s) => ({
      nodes: s.nodes,
      edges: s.edges,
      onNodesChange: s.onNodesChange,
      onEdgesChange: s.onEdgesChange,
      onConnect: s.onConnect,
      addNode: s.addNode,
    }))
  )

  const { screenToFlowPosition, setCenter, getNode, fitView, deleteElements } = useReactFlow()

  const { contextMenu, onEdgeContextMenu, closeContextMenu } = useEdgeContextMenu()

  const deleteEdgeFromMenu = useCallback(() => {
    if (!contextMenu) return
    deleteElements({ edges: [{ id: contextMenu.edgeId }] })
    closeContextMenu()
  }, [contextMenu, deleteElements, closeContextMenu])

  // --- Reconnectable edges (drag to disconnect/reconnect) ---
  // Reads edges via getState() so the callback identity survives edge
  // mutations (an [edges] dep re-created it on every connect/delete).
  const onReconnect = useCallback(
    (oldEdge: Edge, newConnection: Connection) => {
      const store = useCanvasStore.getState()
      store.setEdges(reconnectEdge(oldEdge, newConnection, store.edges))
      // A rewire is a real edit; setEdges alone does not mark dirty.
      store.markDirty()
    },
    []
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

      const pos = screenToFlowPosition({ x: event.clientX, y: event.clientY })
      addNode(createNodeFromPlugin(plugin, pos))
    },
    [screenToFlowPosition, addNode]
  )

  const handleAddPlugin = useCallback(
    (plugin: PluginManifest) => {
      // Place new node at center of viewport
      const pos = screenToFlowPosition({ x: window.innerWidth / 2, y: window.innerHeight / 2 })
      addNode(createNodeFromPlugin(plugin, pos))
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
          snapGrid={SNAP_GRID}
          defaultEdgeOptions={DEFAULT_EDGE_OPTIONS}
          colorMode="dark"
          fitView
          fitViewOptions={FIT_VIEW_OPTIONS}
          onNodeDragStop={markDirtyOnDragStop}
          deleteKeyCode={DELETE_KEY_CODES}
          onDragOver={handleDragOver}
          onDrop={handleDrop}
          isValidConnection={isValidConnection}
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

        {contextMenu && <EdgeContextMenu menu={contextMenu} onDelete={deleteEdgeFromMenu} />}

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
})

// ---------------------------------------------------------------------------
// CanvasShell
// ---------------------------------------------------------------------------

export function CanvasShell({ initialShowComposer = false, userId }: { initialShowComposer?: boolean; userId: string }) {
  const searchParams = useSearchParams()
  const sidebarParam = searchParams.get('sidebar')
  const viewParam = searchParams.get('view')
  const workflowIdParam = searchParams.get('workflowId')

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
  const shellRef = useRef<HTMLDivElement>(null)

  const closeComposerAfterDeepLink = useCallback(() => setShowComposer(false), [])
  useWorkflowDeepLink(workflowIdParam, closeComposerAfterDeepLink)

  const run = useCanvasRunOrchestration(shellRef)

  // Shared execution stream — lifted here so both ExecutionMonitor
  // and LivePreviewDrawer (workflow output renderer) share the same data
  const stream = useExecutionStream(run.activeRunId)

  // LogicBadge gate-failure + node-flag bridge (stream -> canvas store)
  useExecutionFlagSync(stream, run.activeRunId)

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
  const openSidebarTab = useCallback((tab: 'plugins' | 'workflows' | 'templates') => {
    setSidebarTab(tab)
    setSidebarOpen(true)
    setShowComposer(false)
  }, [])
  const openComposer = useCallback(() => {
    setShowComposer(true)
    setPendingPrompt(null)
  }, [])
  useCanvasNavEvents({ openSidebarTab, openComposer })

  const toggleSidebar = useCallback(() => {
    setSidebarOpen((prev) => !prev)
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
  const isExecuting = run.monitorOpen && run.runActive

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
          onRun={run.handleRun}
          isExecuting={isExecuting}
          activeRunId={run.activeRunId}
          onStop={run.handleStop}
          currentNodeId={run.currentNodeId}
          initialSidebarTab={sidebarTab}
          pendingPrompt={pendingPrompt}
          onPendingConsumed={handlePendingConsumed}
          onLoadTemplate={handleLoadTemplate}
          executionOutput={executionOutput}
          runJustCompleted={run.runJustCompleted}
          onRetryNode={run.handleRetryNode}
        />
      </div>

      {/* Execution monitor panel — drag handle + fixed-height panel */}
      {run.monitorOpen && (
        <>
          <MonitorDragHandle onDrag={run.handleMonitorDrag} />
          <div className="shrink-0 overflow-hidden" style={{ height: run.monitorHeight }}>
            <ExecutionMonitor
              stream={stream}
              onClose={run.handleMonitorClose}
              onCurrentNodeChange={run.handleCurrentNodeChange}
              onNodeStatusChange={run.handleNodeStatusChange}
              onRunEnd={run.handleRunEnd}
              onRetryNode={run.handleRetryNode}
            />
          </div>
        </>
      )}
    </div>
    </UserIdProvider>
  )
}
