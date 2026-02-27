'use client'

import { useState, useCallback } from 'react'
import { ReactFlow, Background, Controls, BackgroundVariant, useReactFlow } from '@xyflow/react'
import { useShallow } from 'zustand/react/shallow'
import { useCanvasStore } from '@/lib/canvas/store'
import { SpecialistNode } from './nodes/specialist-node'
import { CanvasSidebar } from './canvas-sidebar'
import { CanvasToolbar } from './canvas-toolbar'
import type { SpecialistNodeData } from './nodes/specialist-node'
import type { PluginManifest } from '@/types/plugin'

// CRITICAL: nodeTypes defined at MODULE SCOPE — NOT inside the component.
// Defining inside the component creates a new object reference on every render,
// causing React Flow to re-mount all nodes (see RESEARCH.md Pitfall 2).
const nodeTypes = { specialist: SpecialistNode }

function CanvasFlowArea({ sidebarOpen, onToggleSidebar }: {
  sidebarOpen: boolean
  onToggleSidebar: () => void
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

  const { screenToFlowPosition } = useReactFlow()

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
      <CanvasToolbar onToggleSidebar={onToggleSidebar} />
      <div className="relative flex-1">
        <CanvasSidebar isOpen={sidebarOpen} onClose={onToggleSidebar} />
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          nodeTypes={nodeTypes}
          snapToGrid
          snapGrid={[16, 16]}
          defaultEdgeOptions={{ type: 'smoothstep', animated: false }}
          colorMode="dark"
          fitView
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

  const toggleSidebar = useCallback(() => {
    setSidebarOpen((prev) => !prev)
  }, [])

  return (
    <CanvasFlowArea
      sidebarOpen={sidebarOpen}
      onToggleSidebar={toggleSidebar}
    />
  )
}
