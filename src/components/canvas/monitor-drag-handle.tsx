'use client'

// Drag-to-resize handle for the execution monitor panel.

import { useRef, useCallback } from 'react'
import { GripHorizontal } from 'lucide-react'

export function MonitorDragHandle({ onDrag }: { onDrag: (deltaY: number) => void }) {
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
