'use client'

// Edge right-click context menu: position state + the fixed-position menu.
// useEdgeContextMenu owns the open/close lifecycle (outside click, Escape);
// the shell wires onEdgeContextMenu/onPaneClick into <ReactFlow>.

import { useState, useEffect, useCallback } from 'react'
import type { Edge } from '@xyflow/react'

export interface EdgeContextMenuState {
  x: number
  y: number
  edgeId: string
}

export function useEdgeContextMenu() {
  const [contextMenu, setContextMenu] = useState<EdgeContextMenuState | null>(null)

  const onEdgeContextMenu = useCallback((event: React.MouseEvent, edge: Edge) => {
    event.preventDefault()
    setContextMenu({ x: event.clientX, y: event.clientY, edgeId: edge.id })
  }, [])

  const closeContextMenu = useCallback(() => {
    setContextMenu(null)
  }, [])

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

  return { contextMenu, onEdgeContextMenu, closeContextMenu }
}

interface EdgeContextMenuProps {
  menu: EdgeContextMenuState
  onDelete: () => void
}

export function EdgeContextMenu({ menu, onDelete }: EdgeContextMenuProps) {
  return (
    <div
      style={{
        position: 'fixed',
        top: menu.y,
        left: menu.x,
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
        onClick={onDelete}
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
        onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
      >
        Remove connection
      </button>
    </div>
  )
}
