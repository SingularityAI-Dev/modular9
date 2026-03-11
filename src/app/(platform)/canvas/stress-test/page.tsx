'use client'

/**
 * Developer-only stress test page for React DevTools Profiler analysis.
 * NOT linked from the sidebar — access directly at /canvas/stress-test.
 *
 * Purpose: Render 30 specialist nodes and 50 edges in a self-contained ReactFlow
 * canvas to verify 60fps rendering and absence of React re-render cascades.
 *
 * Usage:
 *   1. Navigate to /canvas/stress-test
 *   2. Open React DevTools → Profiler tab
 *   3. Click "Record" in Profiler
 *   4. Click "Start Interaction Test" to trigger programmatic panning
 *   5. Stop recording — check flamegraph for re-render cascades
 *   6. Also check browser Performance tab → Frame rate chart for 60fps
 */

import { useEffect, useRef, useCallback, useState, useMemo } from 'react'
import {
  ReactFlow,
  Background,
  Controls,
  BackgroundVariant,
  ReactFlowProvider,
  useReactFlow,
  type Node,
  type Edge,
} from '@xyflow/react'
import { SpecialistNode } from '@/components/canvas/nodes/specialist-node'

// CRITICAL: nodeTypes defined at MODULE SCOPE — not inside the component.
// Defining inside the component causes React Flow to re-mount all nodes on every render.
const nodeTypes = { specialist: SpecialistNode }

// Layout constants matching the seed script
const COLS = 6
const ROW_HEIGHT = 200
const COL_WIDTH = 300

/** Generate 30 specialist nodes in a 6-column x 5-row grid */
function generateStressNodes(): Node[] {
  const nodes: Node[] = []

  for (let i = 0; i < 30; i++) {
    const col = i % COLS
    const row = Math.floor(i / COLS)

    nodes.push({
      id: `stress-node-${i}`,
      type: 'specialist',
      position: {
        x: col * COL_WIDTH,
        y: row * ROW_HEIGHT,
      },
      data: {
        pluginId: 'marketing',
        pluginName: 'Marketing',
        pluginColor: '#6366f1',
        pluginIcon: 'megaphone',
        skills: ['content-drafting', 'campaign-planning', 'brand-review', 'seo-audit'],
        selectedSkill: null,
        selectedModel: 'gpt-4o-mini',
        status: 'idle',
        label: `Node ${i}`,
        skillId: 'content-drafting',
        modelId: 'gpt-4o-mini',
      },
    })
  }

  return nodes
}

/** Generate 50 edges: 29 chain edges + 21 cross-connections */
function generateStressEdges(): Edge[] {
  const edges: Edge[] = []
  const edgeSet = new Set<string>()

  // Chain edges: 0->1, 1->2, ..., 28->29
  for (let i = 0; i < 29; i++) {
    edges.push({
      id: `e${i}-${i + 1}`,
      source: `stress-node-${i}`,
      target: `stress-node-${i + 1}`,
      type: 'default',
      sourceHandle: 'out',
      targetHandle: 'in',
    })
    edgeSet.add(`${i}-${i + 1}`)
  }

  // Deterministic cross-connections (same as seed script)
  const crossPairs: [number, number][] = [
    [0, 5], [1, 8], [2, 10], [3, 12], [4, 15],
    [5, 18], [6, 20], [7, 22], [8, 25], [9, 27],
    [10, 28], [11, 29], [0, 15], [2, 20], [4, 25],
    [6, 28], [3, 18], [7, 24], [1, 22], [13, 29],
    [16, 29],
  ]

  for (const [from, to] of crossPairs) {
    const key = `${from}-${to}`
    if (edgeSet.has(key)) continue
    edgeSet.add(key)
    edges.push({
      id: `e${from}-${to}`,
      source: `stress-node-${from}`,
      target: `stress-node-${to}`,
      type: 'default',
      sourceHandle: 'out',
      targetHandle: 'in',
    })
  }

  return edges
}

/** FPS counter using requestAnimationFrame */
function useFpsCounter() {
  const [fps, setFps] = useState(0)
  const frameCountRef = useRef(0)
  const lastTimeRef = useRef(performance.now())
  const rafRef = useRef<number>(0)

  useEffect(() => {
    function tick() {
      frameCountRef.current++
      const now = performance.now()
      const elapsed = now - lastTimeRef.current

      if (elapsed >= 1000) {
        setFps(Math.round((frameCountRef.current * 1000) / elapsed))
        frameCountRef.current = 0
        lastTimeRef.current = now
      }

      rafRef.current = requestAnimationFrame(tick)
    }

    rafRef.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafRef.current)
  }, [])

  return fps
}

/** Inner canvas component that uses useReactFlow (requires ReactFlowProvider above) */
function StressTestCanvas() {
  const fps = useFpsCounter()
  const { setCenter } = useReactFlow()
  const [isRunning, setIsRunning] = useState(false)
  const interactionRafRef = useRef<number>(0)
  const iterationRef = useRef(0)

  // Generate nodes and edges once (stable reference — no deps)
  const initialNodes = useMemo(() => generateStressNodes(), [])
  const initialEdges = useMemo(() => generateStressEdges(), [])

  // Programmatic pan simulation: cycles through all nodes' center positions
  const startInteractionTest = useCallback(() => {
    if (isRunning) return
    setIsRunning(true)
    iterationRef.current = 0

    const nodeCount = 30
    const totalIterations = nodeCount * 3 // 3 passes through all nodes

    function step() {
      const nodeIndex = iterationRef.current % nodeCount
      const col = nodeIndex % COLS
      const row = Math.floor(nodeIndex / COLS)

      // Center on each node's approximate position
      const centerX = col * COL_WIDTH + COL_WIDTH / 2
      const centerY = row * ROW_HEIGHT + ROW_HEIGHT / 2

      setCenter(centerX, centerY, { duration: 200, zoom: 0.8 })

      iterationRef.current++

      if (iterationRef.current < totalIterations) {
        interactionRafRef.current = window.setTimeout(step, 300)
      } else {
        setIsRunning(false)
        // Return to overview
        setCenter((COLS * COL_WIDTH) / 2, (5 * ROW_HEIGHT) / 2, { duration: 400, zoom: 0.5 })
      }
    }

    step()
  }, [isRunning, setCenter])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (interactionRafRef.current) {
        clearTimeout(interactionRafRef.current)
      }
    }
  }, [])

  return (
    <div className="relative h-screen w-full bg-background">
      {/* FPS counter overlay */}
      <div className="fixed top-4 right-4 z-50 flex flex-col gap-2 items-end pointer-events-none">
        <div
          className="rounded-md px-3 py-1.5 text-sm font-mono font-semibold tabular-nums shadow-lg"
          style={{
            backgroundColor: fps >= 55 ? '#16a34a' : fps >= 30 ? '#ca8a04' : '#dc2626',
            color: '#fff',
          }}
        >
          {fps} FPS
        </div>
        <div className="rounded-md bg-black/70 text-white px-3 py-1.5 text-xs font-mono">
          30 nodes / 50 edges
        </div>
      </div>

      {/* Interaction test controls */}
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3">
        <button
          onClick={startInteractionTest}
          disabled={isRunning}
          className="rounded-md px-4 py-2 text-sm font-medium text-white shadow-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          style={{ backgroundColor: isRunning ? '#6366f1' : '#4f46e5' }}
          type="button"
        >
          {isRunning ? 'Running Interaction Test...' : 'Start Interaction Test'}
        </button>
        <span className="text-xs text-muted-foreground bg-background/80 rounded px-2 py-1">
          Open React DevTools Profiler before clicking
        </span>
      </div>

      {/* ReactFlow canvas */}
      <ReactFlow
        defaultNodes={initialNodes}
        defaultEdges={initialEdges}
        nodeTypes={nodeTypes}
        defaultViewport={{ x: 0, y: 0, zoom: 0.5 }}
        minZoom={0.1}
        maxZoom={2}
        fitView
        fitViewOptions={{ padding: 0.1 }}
      >
        <Background variant={BackgroundVariant.Dots} gap={20} size={1} />
        <Controls />
      </ReactFlow>
    </div>
  )
}

/** Stress test page — wraps canvas with its own ReactFlowProvider (standalone, no shared store) */
export default function StressTestPage() {
  return (
    <ReactFlowProvider>
      <StressTestCanvas />
    </ReactFlowProvider>
  )
}
