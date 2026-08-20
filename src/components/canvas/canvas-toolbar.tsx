'use client'

import { useState, useRef, useEffect } from 'react'
import { PanelLeft, Save, Play, Square, Download, Upload, Zap, FilePlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { useCanvasStore, stripRuntimeNodeState } from '@/lib/canvas/store'
import { useShallow } from 'zustand/react/shallow'
import { saveWorkflow, exportWorkflow } from '@/actions/workflows'
import { WorkflowImportDialog } from './workflow-import-dialog'
import { cn } from '@/lib/utils'
import type { Node } from '@xyflow/react'
import type { TriggerConfig } from './nodes/trigger-settings-dialog'

interface CanvasToolbarProps {
  onToggleSidebar: () => void
  /** Called with the new runId when execution starts */
  onRun?: (runId: string) => void
  /** Called when user confirms stop */
  onStop?: () => void
  /** Whether an execution is currently active */
  isExecuting?: boolean
  /** The active run ID (used for cancel API call) */
  activeRunId?: string | null
  /** Callback to add a trigger node to the canvas */
  onAddTrigger?: () => void
  /** Callback to start a new, empty workflow (clears canvas + workflow identity) */
  onNewWorkflow?: () => void
}

// Run/Stop toggle pair: Stop shows only during execution, Run otherwise.
function RunStopButtons({
  isExecuting,
  stopping,
  running,
  canRun,
  hasNodes,
  onRun,
  onStopClick,
}: {
  isExecuting: boolean
  stopping: boolean
  running: boolean
  canRun: boolean
  hasNodes: boolean
  onRun: () => void
  onStopClick: () => void
}) {
  if (isExecuting) {
    return (
      <Button
        variant="destructive"
        size="sm"
        className="h-7 gap-1.5 text-xs"
        onClick={onStopClick}
        disabled={stopping}
        title="Stop execution"
      >
        <Square className="size-3.5" />
        {stopping ? 'Stopping…' : 'Stop'}
      </Button>
    )
  }
  return (
    <Button
      variant="default"
      size="sm"
      className={cn('h-7 gap-1.5 text-xs bg-green-600 hover:bg-green-700 text-white')}
      onClick={onRun}
      disabled={!canRun}
      title={hasNodes ? 'Run workflow' : 'Add nodes to the canvas before running'}
    >
      <Play className="size-3.5" />
      {running ? 'Starting…' : 'Run'}
    </Button>
  )
}

// Inline-editable workflow name with the unsaved-changes dot.
function WorkflowNameEditor({
  isEditing,
  name,
  nameValue,
  isDirty,
  inputRef,
  onChange,
  onCommit,
  onCancel,
  onStartEditing,
}: {
  isEditing: boolean
  name: string
  nameValue: string
  isDirty: boolean
  inputRef: React.RefObject<HTMLInputElement | null>
  onChange: (v: string) => void
  onCommit: () => void
  onCancel: () => void
  onStartEditing: () => void
}) {
  return (
    <div className="flex-1 flex items-center min-w-0">
      {isEditing ? (
        <Input
          ref={inputRef}
          autoFocus
          className="h-6 text-sm font-medium px-1 py-0 max-w-[240px]"
          value={nameValue}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onCommit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.currentTarget.blur()
            }
            if (e.key === 'Escape') {
              onCancel()
            }
          }}
        />
      ) : (
        <button
          className="text-sm font-medium text-foreground hover:text-primary truncate max-w-[240px] cursor-pointer"
          onClick={onStartEditing}
          title="Click to rename workflow"
          type="button"
        >
          {name}
        </button>
      )}

      {/* Unsaved dot indicator */}
      {isDirty && !isEditing && (
        <div
          className="ml-1.5 size-1.5 rounded-full bg-orange-400 shrink-0"
          title="Unsaved changes"
        />
      )}
    </div>
  )
}

export function CanvasToolbar({
  onToggleSidebar,
  onRun,
  onStop,
  isExecuting = false,
  activeRunId = null,
  onAddTrigger,
  onNewWorkflow,
}: CanvasToolbarProps) {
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
  const [running, setRunning] = useState(false)
  const [stopping, setStopping] = useState(false)
  const [stopDialogOpen, setStopDialogOpen] = useState(false)
  const [errorFlash, setErrorFlash] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)
  const [importDialogOpen, setImportDialogOpen] = useState(false)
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
  }

  function commitName() {
    const trimmed = nameValue.trim() || 'Untitled Workflow'
    setWorkflowName(trimmed)
    setIsEditingName(false)
  }

  async function handleSave(): Promise<string | null> {
    if (saving) return workflow.id
    setSaving(true)
    try {
      // Runtime execution state never persists into the workflow definition
      const id = await saveWorkflow(workflow.id, workflow.name, { nodes: stripRuntimeNodeState(nodes), edges })
      if (!workflow.id) {
        setWorkflow({ id, name: workflow.name })
      }
      markClean()
      setSavedFlash(true)
      setTimeout(() => setSavedFlash(false), 2000)

      // Auto-sync cron/webhook triggers to DB after save
      syncTriggersAfterSave(id, nodes).catch((err) =>
        console.error('[CanvasToolbar] Trigger sync failed:', err)
      )

      return id
    } catch (err) {
      console.error('[CanvasToolbar] Failed to save workflow:', err)
      setErrorFlash('Failed to save')
      setTimeout(() => setErrorFlash(null), 4000)
      return null
    } finally {
      setSaving(false)
    }
  }

  async function handleRun() {
    if (running || isExecuting || nodes.length === 0) return

    // Ensure workflow has a saved ID before executing
    let savedId = workflow.id
    if (!savedId || workflow.isDirty) {
      savedId = await handleSave()
    }
    if (!savedId) {
      setErrorFlash('Cannot run — save failed')
      setTimeout(() => setErrorFlash(null), 4000)
      return
    }

    // Extract chat prompt from trigger node (if any) to use as execution payload
    const triggerNode = nodes.find((n) => n.type === 'trigger')
    const chatPrompt = (triggerNode?.data as { triggerConfig?: { chatPrompt?: string } })?.triggerConfig?.chatPrompt

    setRunning(true)
    try {
      const res = await fetch('/api/executions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workflowId: savedId,
          ...(chatPrompt ? { payload: chatPrompt } : {}),
        }),
      })

      if (!res.ok) {
        const text = await res.text()
        console.error('[CanvasToolbar] Failed to start execution:', res.status, text)
        setErrorFlash('Failed to start execution')
        setTimeout(() => setErrorFlash(null), 4000)
        return
      }

      const data = (await res.json()) as { runId: string }
      onRun?.(data.runId)
    } catch (err) {
      console.error('[CanvasToolbar] Run request failed:', err)
      setErrorFlash('Run request failed')
      setTimeout(() => setErrorFlash(null), 4000)
    } finally {
      setRunning(false)
    }
  }

  async function handleStopConfirm() {
    if (!activeRunId) return
    setStopping(true)
    try {
      await fetch(`/api/executions/${activeRunId}/cancel`, { method: 'POST' })
      onStop?.()
    } catch (err) {
      console.error('[CanvasToolbar] Cancel request failed:', err)
    } finally {
      setStopping(false)
      setStopDialogOpen(false)
    }
  }

  async function handleExport() {
    if (!workflow.id || exporting) return
    setExporting(true)
    try {
      const data = await exportWorkflow(workflow.id)
      const json = JSON.stringify(data, null, 2)
      const blob = new Blob([json], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      // Slugify workflow name for the filename
      const slug = workflow.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
      a.href = url
      a.download = `${slug || 'workflow'}.modular9.json`
      a.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      console.error('[CanvasToolbar] Export failed:', err)
      setErrorFlash('Export failed')
      setTimeout(() => setErrorFlash(null), 4000)
    } finally {
      setExporting(false)
    }
  }

  function handleImported(newWorkflowId: string) {
    // Navigate to the imported workflow
    window.location.href = `/canvas?workflowId=${newWorkflowId}`
  }

  const canRun = nodes.length > 0 && !running && !isExecuting

  return (
    <>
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

        {/* New workflow — clears canvas + workflow identity for a deliberate fresh start */}
        <Button
          variant="ghost"
          size="sm"
          className="h-7 gap-1.5 text-xs text-muted-foreground"
          onClick={() => onNewWorkflow?.()}
          title="Start a new, empty workflow"
        >
          <FilePlus className="size-3.5" />
          New
        </Button>

        <WorkflowNameEditor
          isEditing={isEditingName}
          name={workflow.name}
          nameValue={nameValue}
          isDirty={workflow.isDirty}
          inputRef={inputRef}
          onChange={setNameValue}
          onCommit={commitName}
          onCancel={() => setIsEditingName(false)}
          onStartEditing={startEditing}
        />

        {/* Right section: Trigger | Run/Stop | Save */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Add trigger node */}
          <Button
            variant="ghost"
            size="sm"
            className="h-7 gap-1.5 text-xs text-muted-foreground"
            onClick={() => onAddTrigger?.()}
            title="Add a trigger node to the canvas"
          >
            <Zap className="size-3.5" />
            Trigger
          </Button>

          <RunStopButtons
            isExecuting={isExecuting}
            stopping={stopping}
            running={running}
            canRun={canRun}
            hasNodes={nodes.length > 0}
            onRun={handleRun}
            onStopClick={() => setStopDialogOpen(true)}
          />

          {/* Status flash */}
          {savedFlash && (
            <span className="text-xs text-green-400 transition-opacity">Saved</span>
          )}
          {errorFlash && (
            <span className="text-xs text-red-400 transition-opacity">{errorFlash}</span>
          )}

          {/* Export/Import separator */}
          <div className="h-5 w-px bg-border shrink-0" />

          {/* Export button — disabled if workflow not yet saved */}
          <Button
            variant="ghost"
            size="sm"
            className="h-7 gap-1.5 text-xs"
            onClick={handleExport}
            disabled={!workflow.id || exporting}
            title={workflow.id ? 'Export workflow as JSON' : 'Save workflow first to export'}
          >
            <Download className="size-3.5" />
            {exporting ? 'Exporting…' : 'Export'}
          </Button>

          {/* Import button */}
          <Button
            variant="ghost"
            size="sm"
            className="h-7 gap-1.5 text-xs"
            onClick={() => setImportDialogOpen(true)}
            title="Import workflow from JSON"
          >
            <Upload className="size-3.5" />
            Import
          </Button>

          {/* Export/Import separator */}
          <div className="h-5 w-px bg-border shrink-0" />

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

      {/* Workflow import dialog */}
      <WorkflowImportDialog
        open={importDialogOpen}
        onOpenChange={setImportDialogOpen}
        onImported={handleImported}
      />

      {/* Stop confirmation dialog */}
      <AlertDialog open={stopDialogOpen} onOpenChange={setStopDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Stop this execution?</AlertDialogTitle>
            <AlertDialogDescription>
              Partial results will be preserved. The workflow execution will be cancelled.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault()
                handleStopConfirm()
              }}
              disabled={stopping}
            >
              {stopping ? 'Stopping…' : 'Stop Execution'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

// ---------------------------------------------------------------------------
// Trigger DB sync — auto-creates/updates cron and webhook triggers on save
// ---------------------------------------------------------------------------

interface TriggerNodeData {
  type: 'cron' | 'webhook' | 'chat'
  triggerConfig?: TriggerConfig
}

async function syncTriggersAfterSave(
  workflowId: string,
  nodes: Node[]
): Promise<void> {
  const triggerNode = nodes.find((n) => n.type === 'trigger')
  if (!triggerNode) return

  const td = triggerNode.data as unknown as TriggerNodeData
  if (!td.type || td.type === 'chat') return // chat triggers don't need DB records

  const config = td.triggerConfig
  if (!config) return

  // Cron needs a pattern, webhook just needs to exist
  if (td.type === 'cron' && !config.cronPattern) return

  try {
    if (config.triggerId) {
      // Update existing trigger
      await fetch('/api/triggers', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          triggerId: config.triggerId,
          config: td.type === 'cron' ? { pattern: config.cronPattern } : {},
        }),
      })
    } else {
      // Create new trigger
      await fetch('/api/triggers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workflowId,
          type: td.type,
          config: td.type === 'cron' ? { pattern: config.cronPattern } : {},
        }),
      })
    }
  } catch {
    // Non-fatal — trigger sync is best-effort during save
  }
}
