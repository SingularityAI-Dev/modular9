"use client"

import { useState, useRef } from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { importWorkflow } from "@/actions/workflows"
import { Loader2, Upload } from "lucide-react"

interface WorkflowImportDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Called with the new workflow ID after a successful import */
  onImported: (workflowId: string) => void
}

/**
 * WorkflowImportDialog — file picker dialog for importing a Vulpin workflow JSON.
 *
 * Reads the selected .json file via FileReader, calls the importWorkflow server
 * action, and notifies the parent via onImported on success. Displays validation
 * errors inline below the file input.
 */
export function WorkflowImportDialog({
  open,
  onOpenChange,
  onImported,
}: WorkflowImportDialogProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [importing, setImporting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    setError(null)
    const file = e.target.files?.[0] ?? null
    setSelectedFile(file)
  }

  async function handleImport() {
    if (!selectedFile) return
    setError(null)
    setImporting(true)

    try {
      const text = await readFileAsText(selectedFile)
      const workflowId = await importWorkflow(text)
      onImported(workflowId)
      onOpenChange(false)
      // Reset state for next open
      setSelectedFile(null)
      if (fileInputRef.current) fileInputRef.current.value = ""
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Failed to import workflow"
      setError(message)
    } finally {
      setImporting(false)
    }
  }

  function handleOpenChange(open: boolean) {
    if (!importing) {
      onOpenChange(open)
      if (!open) {
        setSelectedFile(null)
        setError(null)
        if (fileInputRef.current) fileInputRef.current.value = ""
      }
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Import Workflow</DialogTitle>
          <DialogDescription>
            Upload a workflow JSON file exported from Vulpin Modular.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-2">
          <Input
            ref={fileInputRef}
            type="file"
            accept=".json"
            onChange={handleFileChange}
            disabled={importing}
            className="cursor-pointer"
          />
          {selectedFile && (
            <p className="text-xs text-muted-foreground truncate">
              Selected: {selectedFile.name}
            </p>
          )}
          {error && (
            <p className="text-sm text-red-400">{error}</p>
          )}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => handleOpenChange(false)}
            disabled={importing}
          >
            Cancel
          </Button>
          <Button
            onClick={handleImport}
            disabled={!selectedFile || importing}
          >
            {importing ? (
              <>
                <Loader2 className="mr-2 size-4 animate-spin" />
                Importing…
              </>
            ) : (
              <>
                <Upload className="mr-2 size-4" />
                Import
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ---------------------------------------------------------------------------
// Utility — read File as text string using FileReader
// ---------------------------------------------------------------------------

function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = (e) => {
      const result = e.target?.result
      if (typeof result === "string") {
        resolve(result)
      } else {
        reject(new Error("Failed to read file"))
      }
    }
    reader.onerror = () => reject(new Error("File read error"))
    reader.readAsText(file)
  })
}
