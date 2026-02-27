'use client'

import { useState, useRef, useEffect } from 'react'
import { PanelLeft, Save } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useCanvasStore } from '@/lib/canvas/store'
import { useShallow } from 'zustand/react/shallow'
import { saveWorkflow } from '@/actions/workflows'
import { cn } from '@/lib/utils'

interface CanvasToolbarProps {
  onToggleSidebar: () => void
}

export function CanvasToolbar({ onToggleSidebar }: CanvasToolbarProps) {
  const { nodes, edges, workflow, setWorkflow, setWorkflowName, markClean } = useCanvasStore(
    useShallow((s) => ({
      nodes: s.nodes,
      edges: s.edges,
      workflow: s.workflow,
      setWorkflow: s.setWorkflow,
      setWorkflowName: s.setWorkflowName,
      markClean: s.markClean,
    }))
  )

  const [isEditingName, setIsEditingName] = useState(false)
  const [nameValue, setNameValue] = useState(workflow.name)
  const [saving, setSaving] = useState(false)
  const [savedFlash, setSavedFlash] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  // Sync local name value when workflow changes externally (e.g. load from sidebar)
  useEffect(() => {
    if (!isEditingName) {
      setNameValue(workflow.name)
    }
  }, [workflow.name, isEditingName])

  function startEditing() {
    setNameValue(workflow.name)
    setIsEditingName(true)
    // Focus happens via autoFocus on the input
  }

  function commitName() {
    const trimmed = nameValue.trim() || 'Untitled Workflow'
    setWorkflowName(trimmed)
    setIsEditingName(false)
  }

  async function handleSave() {
    if (saving) return
    setSaving(true)
    try {
      const id = await saveWorkflow(workflow.id, workflow.name, { nodes, edges })
      if (!workflow.id) {
        setWorkflow({ id, name: workflow.name })
      }
      markClean()
      // Brief "Saved" flash
      setSavedFlash(true)
      setTimeout(() => setSavedFlash(false), 2000)
    } catch (err) {
      console.error('[CanvasToolbar] Failed to save workflow:', err)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex h-10 shrink-0 items-center gap-2 border-b border-border bg-background px-3">
      {/* Sidebar toggle */}
      <Button
        variant="ghost"
        size="icon"
        className="h-7 w-7"
        onClick={onToggleSidebar}
        title="Toggle sidebar"
      >
        <PanelLeft className="size-4" />
        <span className="sr-only">Toggle sidebar</span>
      </Button>

      {/* Workflow name — inline editable */}
      <div className="flex-1 flex items-center min-w-0">
        {isEditingName ? (
          <Input
            ref={inputRef}
            autoFocus
            className="h-6 text-sm font-medium px-1 py-0 max-w-[240px]"
            value={nameValue}
            onChange={(e) => setNameValue(e.target.value)}
            onBlur={commitName}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.currentTarget.blur()
              }
              if (e.key === 'Escape') {
                setIsEditingName(false)
              }
            }}
          />
        ) : (
          <button
            className="text-sm font-medium text-foreground hover:text-primary truncate max-w-[240px] cursor-pointer"
            onClick={startEditing}
            title="Click to rename workflow"
            type="button"
          >
            {workflow.name}
          </button>
        )}

        {/* Unsaved dot indicator */}
        {workflow.isDirty && !isEditingName && (
          <div
            className="ml-1.5 size-1.5 rounded-full bg-orange-400 shrink-0"
            title="Unsaved changes"
          />
        )}
      </div>

      {/* Save status + button */}
      <div className="flex items-center gap-2 shrink-0">
        {savedFlash && (
          <span className="text-xs text-green-400 transition-opacity">Saved</span>
        )}

        <Button
          variant="outline"
          size="sm"
          className={cn(
            'h-7 gap-1.5 text-xs',
            !workflow.isDirty && !saving && 'opacity-60'
          )}
          disabled={!workflow.isDirty || saving}
          onClick={handleSave}
        >
          <Save className="size-3.5" />
          {saving ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </div>
  )
}
