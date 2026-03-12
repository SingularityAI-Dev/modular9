'use client'

import { useState, useCallback, useMemo, useRef } from 'react'
import {
  Play,
  Copy,
  FileDown,
  Trash2,
  CheckCircle2,
  XCircle,
  Loader2,
  Circle,
  Check,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { useCanvasStore } from '@/lib/canvas/store'
import type { NodeLogWithStreaming } from '@/hooks/use-execution-stream'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface WorkflowOutputData {
  /** Ordered node IDs from execution timeline */
  nodeIds: string[]
  /** Node logs map from useExecutionStream */
  nodeLogs: Map<string, NodeLogWithStreaming>
  /** Run status */
  status: 'idle' | 'connecting' | 'running' | 'complete' | 'error' | 'cancelled'
}

interface WorkflowOutputRendererProps {
  data: WorkflowOutputData | null
  onClear: () => void
}

// ---------------------------------------------------------------------------
// Artifacts Builder plugin ID
// ---------------------------------------------------------------------------

const ARTIFACTS_BUILDER_ID = 'artifacts-builder'

// ---------------------------------------------------------------------------
// Status icon for node chips
// ---------------------------------------------------------------------------

function NodeStatusIcon({ status }: { status: string }) {
  switch (status) {
    case 'complete':
      return <CheckCircle2 className="size-3 text-green-400" />
    case 'error':
      return <XCircle className="size-3 text-red-400" />
    case 'running':
      return <Loader2 className="size-3 text-blue-400 animate-spin" />
    default:
      return <Circle className="size-3 text-muted-foreground" />
  }
}

// ---------------------------------------------------------------------------
// Detect if a node is Artifacts Builder by looking up canvas store
// ---------------------------------------------------------------------------

function isArtifactsBuilderNode(nodeId: string): boolean {
  const node = useCanvasStore.getState().nodes.find((n) => n.id === nodeId)
  if (!node) return false
  const data = node.data as { pluginId?: string }
  return data.pluginId === ARTIFACTS_BUILDER_ID
}

// ---------------------------------------------------------------------------
// Extract HTML content from artifacts-builder output
// ---------------------------------------------------------------------------

function extractHtml(output: string): string {
  // Look for HTML in code fences first
  const fenceMatch = output.match(/```html?\s*\n([\s\S]*?)```/)
  if (fenceMatch) return fenceMatch[1]!
  // If output starts with <!DOCTYPE or <html, use it directly
  if (/^\s*(<(!DOCTYPE|html))/i.test(output)) return output
  return output
}

// ---------------------------------------------------------------------------
// Sandboxed HTML iframe renderer
// ---------------------------------------------------------------------------

function ArtifactsIframe({ html }: { html: string }) {
  return (
    <iframe
      srcDoc={html}
      sandbox="allow-scripts"
      className="w-full h-full min-h-[400px] rounded-md border border-border bg-white"
      title="Artifacts Builder output"
    />
  )
}

// ---------------------------------------------------------------------------
// Markdown renderer with consistent styling
// ---------------------------------------------------------------------------

function MarkdownOutput({ content }: { content: string }) {
  return (
    <div className="prose prose-invert prose-sm max-w-none">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ node, ...props }) => (
            <h1 className="text-lg font-bold mt-4 mb-2" {...props} />
          ),
          h2: ({ node, ...props }) => (
            <h2 className="text-base font-bold mt-4 mb-2" {...props} />
          ),
          h3: ({ node, ...props }) => (
            <h3 className="text-sm font-bold mt-3 mb-1" {...props} />
          ),
          p: ({ node, ...props }) => (
            <p
              className="text-xs leading-relaxed mb-3 text-muted-foreground"
              {...props}
            />
          ),
          ul: ({ node, ...props }) => (
            <ul className="list-disc list-inside mb-3 text-xs" {...props} />
          ),
          ol: ({ node, ...props }) => (
            <ol className="list-decimal list-inside mb-3 text-xs" {...props} />
          ),
          li: ({ node, ...props }) => (
            <li className="mb-1 text-muted-foreground" {...props} />
          ),
          code: ({ node, ...props }) => (
            <code
              className="bg-muted px-1 py-0.5 rounded text-[10px]"
              {...props}
            />
          ),
          pre: ({ node, ...props }) => (
            <pre
              className="bg-muted/50 rounded-md p-3 overflow-x-auto text-[11px] mb-3"
              {...props}
            />
          ),
          table: ({ node, ...props }) => (
            <table
              className="w-full text-xs border-collapse mb-3"
              {...props}
            />
          ),
          th: ({ node, ...props }) => (
            <th
              className="border border-border px-2 py-1 text-left font-semibold bg-muted/50"
              {...props}
            />
          ),
          td: ({ node, ...props }) => (
            <td className="border border-border px-2 py-1" {...props} />
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function WorkflowOutputRenderer({
  data,
  onClear,
}: WorkflowOutputRendererProps) {
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const outputRef = useRef<HTMLDivElement>(null)

  // Resolve which node logs to display
  const orderedLogs = useMemo(() => {
    if (!data) return []
    return data.nodeIds
      .map((id) => data.nodeLogs.get(id))
      .filter(Boolean) as NodeLogWithStreaming[]
  }, [data])

  // The final node in execution order (last completed node)
  const finalLog = useMemo(() => {
    for (let i = orderedLogs.length - 1; i >= 0; i--) {
      if (orderedLogs[i]!.status === 'complete') return orderedLogs[i]!
    }
    return orderedLogs[orderedLogs.length - 1] ?? null
  }, [orderedLogs])

  // Currently displayed log — selected node or final node
  const activeLog = useMemo(() => {
    if (selectedNodeId) {
      return data?.nodeLogs.get(selectedNodeId) ?? finalLog
    }
    return finalLog
  }, [selectedNodeId, data, finalLog])

  // Get the display output (completed output or streaming)
  const displayOutput = activeLog?.output ?? activeLog?.streamingOutput ?? null

  // Detect if active node is artifacts builder
  const isArtifacts = activeLog
    ? isArtifactsBuilderNode(activeLog.nodeId)
    : false

  // Copy handler
  const handleCopy = useCallback(async () => {
    if (!displayOutput) return
    try {
      await navigator.clipboard.writeText(displayOutput)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Fallback for clipboard API failure
    }
  }, [displayOutput])

  // Export PDF — scoped print
  const handleExportPdf = useCallback(() => {
    if (!outputRef.current) return
    const printWindow = window.open('', '_blank')
    if (!printWindow) return
    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Workflow Output</title>
          <style>
            body { font-family: system-ui, sans-serif; padding: 2rem; color: #1a1a1a; max-width: 800px; margin: 0 auto; }
            h1 { font-size: 1.5rem; } h2 { font-size: 1.25rem; } h3 { font-size: 1rem; }
            p { font-size: 0.875rem; line-height: 1.6; }
            code { background: #f0f0f0; padding: 2px 4px; border-radius: 3px; font-size: 0.8rem; }
            pre { background: #f5f5f5; padding: 1rem; border-radius: 6px; overflow-x: auto; }
            table { border-collapse: collapse; width: 100%; }
            th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
            th { background: #f5f5f5; }
          </style>
        </head>
        <body>${outputRef.current.innerHTML}</body>
      </html>
    `)
    printWindow.document.close()
    printWindow.print()
  }, [])

  // ---- Empty state ----
  if (!data || orderedLogs.length === 0) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center text-muted-foreground pt-20">
        <Play className="w-8 h-8 opacity-20 mb-2" />
        <p className="text-sm">Run a workflow to see results here</p>
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full">
      {/* ---- Node output timeline chips ---- */}
      <div className="flex items-center gap-1.5 flex-wrap pb-3 border-b border-border mb-3 hidden sm:flex">
        {orderedLogs.map((log) => {
          const isActive =
            selectedNodeId === log.nodeId ||
            (!selectedNodeId && log === finalLog)
          return (
            <button
              key={log.nodeId}
              type="button"
              onClick={() =>
                setSelectedNodeId(
                  selectedNodeId === log.nodeId ? null : log.nodeId
                )
              }
              className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium transition-colors ${
                isActive
                  ? 'bg-primary/20 text-primary border border-primary/40'
                  : 'bg-muted text-muted-foreground hover:text-foreground hover:bg-muted/80 border border-transparent'
              }`}
            >
              <NodeStatusIcon status={log.status} />
              <span className="truncate max-w-[80px]">{log.nodeName}</span>
            </button>
          )
        })}
      </div>

      {/* ---- Output content ---- */}
      <div ref={outputRef} className="flex-1 overflow-y-auto min-h-0">
        {activeLog && data.status === 'running' && activeLog.status === 'running' && (
          <div className="flex items-center gap-2 mb-3">
            <Loader2 className="size-3 text-blue-400 animate-spin" />
            <span className="text-[10px] text-blue-400 font-medium">
              Generating output...
            </span>
          </div>
        )}

        {displayOutput ? (
          isArtifacts ? (
            <ArtifactsIframe html={extractHtml(displayOutput)} />
          ) : (
            <MarkdownOutput content={displayOutput} />
          )
        ) : activeLog?.status === 'error' ? (
          <div className="rounded border border-red-800/40 bg-red-950/30 px-3 py-2 text-xs text-red-300">
            <span className="font-semibold">Node failed: </span>
            {activeLog.error ?? 'Unknown error'}
          </div>
        ) : (
          <div className="flex items-center justify-center h-32 text-muted-foreground">
            <p className="text-xs">Waiting for output...</p>
          </div>
        )}
      </div>

      {/* ---- Action buttons ---- */}
      {displayOutput && (
        <div className="flex items-center gap-2 pt-3 border-t border-border mt-3">
          <Button
            variant="outline"
            size="sm"
            className="h-7 text-xs gap-1.5"
            onClick={handleCopy}
          >
            {copied ? (
              <Check className="size-3" />
            ) : (
              <Copy className="size-3" />
            )}
            {copied ? 'Copied' : 'Copy'}
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-7 text-xs gap-1.5"
            onClick={handleExportPdf}
          >
            <FileDown className="size-3" />
            Export PDF
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-7 text-xs gap-1.5"
            onClick={onClear}
          >
            <Trash2 className="size-3" />
            Clear
          </Button>
        </div>
      )}
    </div>
  )
}
