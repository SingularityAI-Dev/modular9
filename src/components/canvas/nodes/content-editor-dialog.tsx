'use client'

import { useState, useEffect } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useCanvasStore } from '@/lib/canvas/store'

interface ContentEditorDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  nodeId: string
  initialValue: string | null
  pluginName: string | null
}

export function ContentEditorDialog({
  open,
  onOpenChange,
  nodeId,
  initialValue,
  pluginName,
}: ContentEditorDialogProps) {
  const [content, setContent] = useState(initialValue ?? '')

  // Sync local state when dialog opens with fresh value
  useEffect(() => {
    if (open) {
      setContent(initialValue ?? '')
    }
  }, [open, initialValue])

  function handleSave() {
    useCanvasStore.getState().updateNodeData(nodeId, {
      customPayload: content.trim() || null,
    })
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Content Editor</DialogTitle>
          <DialogDescription>
            Add JSON payload or descriptive context for{' '}
            <span className="font-medium text-foreground">
              {pluginName || 'this node'}
            </span>
            . This content will be included as additional input when the node executes.
          </DialogDescription>
        </DialogHeader>

        <Textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder={`{\n  "key": "value"\n}`}
          className="min-h-[200px] font-mono text-xs resize-y"
          rows={10}
        />

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleSave}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
