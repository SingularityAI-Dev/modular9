'use client'

import { useState, useCallback, useEffect } from 'react'
import { ReactFlow, Background, Controls, BackgroundVariant, useReactFlow } from '@xyflow/react'
import { useShallow } from 'zustand/react/shallow'
import { useCanvasStore } from '@/lib/canvas/store'
import { SpecialistNode } from './nodes/specialist-node'
import { LookAheadEdge } from './edges/look-ahead-edge'
import { CanvasSidebar } from './canvas-sidebar'
import { CanvasToolbar } from './canvas-toolbar'
import { ExecutionMonitor } from './execution-monitor'
import { ResizablePanelGroup, ResizablePanel, ResizableHandle } from '@/components/ui/resizable'
import type { SpecialistNodeData } from './nodes/specialist-node'
import type { PluginManifest } from '@/types/plugin'

// CRITICAL: nodeTypes and edgeTypes defined at MODULE SCOPE — NOT inside the component.
// Defining inside the component creates a new object reference on every render,
// causing React Flow to re-mount all nodes/edges (see RESEARCH.md Pitfall 2).
const nodeTypes = { specialist: SpecialistNode }
const edgeTypes = { lookahead: LookAheadEdge }

function CanvasFlowArea({
  sidebarOpen,
  onToggleSidebar,
  onRun,
  isExecuting,
  activeRunId,
  onStop,
  currentNodeId,
  workflowId,
}: {
  sidebarOpen: boolean
  onToggleSidebar: () => void
  onRun: (runId: string) => void
  isExecuting: boolean
  activeRunId: string | null
  onStop: () => void
  /** Currently executing node ID — drives auto-pan */
  currentNodeId: string | null
  /** Workflow ID for triggers popover */
  workflowId: string | null
}) {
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

  const { screenToFlowPosition, setCenter, getNode } = useReactFlow()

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

  const handleDragOver = useCallback((event: React.DragEvent<HTMLDivElement>) => {
    // Only accept vulpin-plugin drags
    if (event.dataTransfer.types.includes('application/vulpin-plugin')) {
      event.preventDefault()
      event.dataTransfer.dropEffect = 'copy'
    }
  }, [])

  const handleDrop = useCallback(
    (event: React.DragEvent<HTMLDivElement>) => {
      event.preventDefault()
      const raw = event.dataTransfer.getData('application/vulpin-plugin')
      if (!raw) return

      let plugin: PluginManifest
      try {
        plugin = JSON.parse(raw) as PluginManifest
      } catch {
        console.error('[CanvasShell] Failed to parse dropped plugin data')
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

  return (
    <div className="flex h-full w-full flex-col">
      <CanvasToolbar
        onToggleSidebar={onToggleSidebar}
        onRun={onRun}
        onStop={onStop}
        isExecuting={isExecuting}
        activeRunId={activeRunId}
        workflowId={workflowId}
      />
      <div className="relative flex-1">
        <CanvasSidebar isOpen={sidebarOpen} onClose={onToggleSidebar} />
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
          fitViewOptions={{ maxZoom: 0.8, padding: 0.3 }}
          onNodeDragStop={() => useCanvasStore.getState().markDirty()}
          deleteKeyCode={['Backspace', 'Delete']}
          onDragOver={handleDragOver}
          onDrop={handleDrop}
        >
          <Background
            variant={BackgroundVariant.Dots}
            gap={16}
            size={1}
            color="#334155"
          />
          <Controls />
        </ReactFlow>

        {nodes.length === 0 && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <p className="text-sm text-muted-foreground select-none">
              Drag a plugin from the library to start
            </p>
          </div>
        )}
      </div>
    </div>
  )
}

export function CanvasShell() {
  // Sidebar open by default (per locked decision: opens on empty canvas)
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [monitorOpen, setMonitorOpen] = useState(false)
  const [activeRunId, setActiveRunId] = useState<string | null>(null)
  const [runActive, setRunActive] = useState(false)
  const [currentNodeId, setCurrentNodeId] = useState<string | null>(null)

  // Reactively subscribe to workflowId for triggers popover
  const workflowId = useCanvasStore(useShallow((s) => s.workflow.id))

  const toggleSidebar = useCallback(() => {
    setSidebarOpen((prev) => !prev)
  }, [])

  const handleRun = useCallback((runId: string) => {
    setActiveRunId(runId)
    setRunActive(true)
    setMonitorOpen(true)
  }, [])

  const handleStop = useCallback(() => {
    // Cancel API is called by toolbar. SSE stream will deliver run:cancelled,
    // which triggers onRunEnd below to clear the executing state.
  }, [])

  // Called by ExecutionMonitor when the run reaches a terminal state.
  // Clears runActive so the toolbar switches from Stop back to Run.
  // activeRunId is kept so the monitor can still display results.
  const handleRunEnd = useCallback(() => {
    setRunActive(false)
    setCurrentNodeId(null)
  }, [])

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
  const handleNodeStatusChange = useCallback(
    (nodeId: string, status: 'running' | 'complete' | 'error') => {
      useCanvasStore.getState().updateNodeData(nodeId, { status })
    },
    []
  )

  // Derive isExecuting from runActive flag — true while execution is in progress
  // Toolbar uses this for Run/Stop visibility
  const isExecuting = monitorOpen && runActive

  return (
    <ResizablePanelGroup orientation="vertical" className="h-full">
      {/* Main canvas panel */}
      <ResizablePanel defaultSize={70} minSize={30}>
        <CanvasFlowArea
          sidebarOpen={sidebarOpen}
          onToggleSidebar={toggleSidebar}
          onRun={handleRun}
          isExecuting={isExecuting}
          activeRunId={activeRunId}
          onStop={handleStop}
          currentNodeId={currentNodeId}
          workflowId={workflowId}
        />
      </ResizablePanel>

      {/* Execution monitor panel — conditionally rendered */}
      {monitorOpen && (
        <>
          <ResizableHandle withHandle />
          <ResizablePanel defaultSize={30} minSize={10} maxSize={60} collapsible>
            <ExecutionMonitor
              runId={activeRunId}
              onClose={handleMonitorClose}
              onCurrentNodeChange={handleCurrentNodeChange}
              onNodeStatusChange={handleNodeStatusChange}
              onRunEnd={handleRunEnd}
            />
          </ResizablePanel>
        </>
      )}
    </ResizablePanelGroup>
  )
}
