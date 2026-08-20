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
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useCanvasStore } from '@/lib/canvas/store'
import { PLUGIN_EXAMPLES, type ExampleEntry } from '@/lib/canvas/plugin-examples'

// ---- Component ----

interface ContentEditorDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  nodeId: string
  initialValue: string | null
  pluginName: string | null
  pluginId: string | null
}

export function ContentEditorDialog({
  open,
  onOpenChange,
  nodeId,
  initialValue,
  pluginName,
  pluginId,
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

   
  const examples: ExampleEntry[] = (pluginId ? PLUGIN_EXAMPLES[pluginId] : undefined) ?? []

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

        {examples.length > 0 && (
          <Select
            onValueChange={(value) => setContent(value)}
          >
            <SelectTrigger className="w-full text-xs h-8">
              <SelectValue placeholder="Load an example payload…" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectLabel className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70">
                  {pluginName} examples
                </SelectLabel>
                {examples.map((ex) => (
                  <SelectItem key={ex.label} value={ex.value} className="text-xs">
                    {ex.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        )}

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
