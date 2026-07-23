'use client'

import { useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { MoreHorizontal, Pencil, Copy, Trash2, Upload } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { loadWorkflow, duplicateWorkflow, deleteWorkflow, renameWorkflow } from '@/actions/workflows'
import { useCanvasStore, stripRuntimeNodeState } from '@/lib/canvas/store'
import type { Node, Edge } from '@xyflow/react'
import { cn } from '@/lib/utils'

interface WorkflowItem {
  id: string
  name: string
  updatedAt: Date
}

interface WorkflowListProps {
  workflows: WorkflowItem[]
  onRefresh: () => void
}

function formatRelativeTime(date: Date): string {
  const now = new Date()
  const diff = now.getTime() - new Date(date).getTime()
  const minutes = Math.floor(diff / 60_000)
  const hours = Math.floor(diff / 3_600_000)
  const days = Math.floor(diff / 86_400_000)

  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes}m ago`
  if (hours < 24) return `${hours}h ago`
  return `${days}d ago`
}

export function WorkflowList({ workflows, onRefresh }: WorkflowListProps) {
  // Selector + useShallow: a bare useCanvasStore() subscribes to the whole
  // store and re-renders this list on every drag tick and streaming write.
  const {
    workflow: currentWorkflow,
    setNodes,
    setEdges,
    setWorkflow,
    markClean,
    reset,
    clearNodeFlags,
    clearLastGateFailures,
  } = useCanvasStore(
    useShallow((s) => ({
      workflow: s.workflow,
      setNodes: s.setNodes,
      setEdges: s.setEdges,
      setWorkflow: s.setWorkflow,
      markClean: s.markClean,
      reset: s.reset,
      clearNodeFlags: s.clearNodeFlags,
      clearLastGateFailures: s.clearLastGateFailures,
    }))
  )
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')

  async function handleLoad(id: string) {
    // Whole row is clickable; a misclick must not silently destroy unsaved work.
    // Mirrors the template/Composer replace-canvas guard.
    if (currentWorkflow.isDirty && currentWorkflow.id !== id) {
      const confirmed = window.confirm(
        'Opening this workflow will replace your current canvas. Unsaved changes will be lost.\n\nContinue?'
      )
      if (!confirmed) return
    }
    try {
      const result = await loadWorkflow(id)
      const canvas = result.canvas as { nodes: Node[]; edges: Edge[] } | null
      // Execution state is runtime-only: open saved workflows neutral
      setNodes(stripRuntimeNodeState(canvas?.nodes ?? []))
      setEdges(canvas?.edges ?? [])
      clearNodeFlags()
      clearLastGateFailures()
      setWorkflow({ id: result.id, name: result.name })
      markClean()
    } catch (err) {
      console.error('[WorkflowList] Failed to load workflow:', err)
    }
  }

  async function handleDuplicate(id: string) {
    try {
      await duplicateWorkflow(id)
      onRefresh()
    } catch (err) {
      console.error('[WorkflowList] Failed to duplicate workflow:', err)
    }
  }

  async function handleDelete(id: string, name: string) {
    const confirmed = window.confirm(`Delete "${name}"? This cannot be undone.`)
    if (!confirmed) return
    try {
      await deleteWorkflow(id)
      // If the deleted workflow is the active one, reset to empty state
      if (currentWorkflow.id === id) {
        reset()
      }
      onRefresh()
    } catch (err) {
      console.error('[WorkflowList] Failed to delete workflow:', err)
    }
  }

  function startRename(id: string, currentName: string) {
    setRenamingId(id)
    setRenameValue(currentName)
  }

  async function commitRename(id: string) {
    if (!renameValue.trim()) {
      setRenamingId(null)
      return
    }
    try {
      await renameWorkflow(id, renameValue.trim())
      onRefresh()
    } catch (err) {
      console.error('[WorkflowList] Failed to rename workflow:', err)
    } finally {
      setRenamingId(null)
    }
  }

  if (workflows.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 p-6 text-center">
        <p className="text-sm text-muted-foreground">No saved workflows yet.</p>
        <p className="text-xs text-muted-foreground">
          Build something and click Save to get started.
        </p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-1 p-3">
      {workflows.map((wf) => {
        const isActive = currentWorkflow.id === wf.id
        const isRenaming = renamingId === wf.id

        return (
          <div
            key={wf.id}
            className={cn(
              'group flex items-center gap-2 rounded-md px-2 py-1.5 cursor-pointer hover:bg-accent/50 transition-colors',
              isActive && 'bg-accent'
            )}
            onClick={() => !isRenaming && handleLoad(wf.id)}
          >
            {/* Active indicator */}
            <div className={cn('size-1.5 rounded-full shrink-0', isActive ? 'bg-primary' : 'bg-transparent')} />

            {/* Name — inline rename mode or static */}
            {isRenaming ? (
              <Input
                className="h-6 text-xs py-0 px-1 flex-1"
                value={renameValue}
                autoFocus
                onChange={(e) => setRenameValue(e.target.value)}
                onBlur={() => commitRename(wf.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitRename(wf.id)
                  if (e.key === 'Escape') setRenamingId(null)
                }}
                onClick={(e) => e.stopPropagation()}
              />
            ) : (
              <div className="min-w-0 flex-1">
                <p className="text-sm text-foreground truncate leading-tight">{wf.name}</p>
                <p className="text-xs text-muted-foreground">{formatRelativeTime(wf.updatedAt)}</p>
              </div>
            )}

            {/* 3-dot actions menu */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 shrink-0 opacity-0 group-hover:opacity-100 focus:opacity-100 data-[state=open]:opacity-100"
                  onClick={(e) => e.stopPropagation()}
                >
                  <MoreHorizontal className="size-3.5" />
                  <span className="sr-only">Workflow actions</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="right" align="start">
                <DropdownMenuItem
                  onClick={(e) => {
                    e.stopPropagation()
                    handleLoad(wf.id)
                  }}
                >
                  <Upload className="size-3.5 mr-2" />
                  Load
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={(e) => {
                    e.stopPropagation()
                    startRename(wf.id, wf.name)
                  }}
                >
                  <Pencil className="size-3.5 mr-2" />
                  Rename
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={(e) => {
                    e.stopPropagation()
                    handleDuplicate(wf.id)
                  }}
                >
                  <Copy className="size-3.5 mr-2" />
                  Duplicate
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="destructive"
                  onClick={(e) => {
                    e.stopPropagation()
                    handleDelete(wf.id, wf.name)
                  }}
                >
                  <Trash2 className="size-3.5 mr-2" />
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )
      })}
    </div>
  )
}
