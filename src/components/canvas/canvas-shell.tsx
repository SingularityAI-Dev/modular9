'use client'

import { ReactFlow, Background, Controls, BackgroundVariant } from '@xyflow/react'
import { useShallow } from 'zustand/react/shallow'
import { useCanvasStore } from '@/lib/canvas/store'
import { SpecialistNode } from './nodes/specialist-node'

// CRITICAL: nodeTypes defined at MODULE SCOPE — NOT inside the component.
// Defining inside the component creates a new object reference on every render,
// causing React Flow to re-mount all nodes (see RESEARCH.md Pitfall 2).
const nodeTypes = { specialist: SpecialistNode }

export function CanvasShell() {
  const { nodes, edges, onNodesChange, onEdgesChange, onConnect } = useCanvasStore(
    useShallow((s) => ({
      nodes: s.nodes,
      edges: s.edges,
      onNodesChange: s.onNodesChange,
      onEdgesChange: s.onEdgesChange,
      onConnect: s.onConnect,
    }))
  )

  return (
    <div className="relative h-full w-full">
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
  )
}
