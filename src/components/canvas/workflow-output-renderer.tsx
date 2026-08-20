'use client'

import { useState, useCallback, useMemo } from 'react'
import {
  Play,
  Copy,
  ChevronDown,
  CheckCircle2,
  XCircle,
  Loader2,
  Circle,
  Check,
  Trash2,
  RotateCcw,
  Pin,
  PinOff,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { cn } from '@/lib/utils'
import { useCanvasStore } from '@/lib/canvas/store'
import { executionStateColor } from '@/lib/canvas/execution-flags'
import type { NodeLogWithStreaming } from '@/hooks/use-execution-stream'
import { ShikiCodeBlock } from './shiki-code-block'
import { WorkflowSummaryCard } from './workflow-summary-card'
import { usePlugins } from './nodes/specialist-node'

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
  /** Run-level error message, if the entire run failed */
  runError?: string | null
  /** Workflow-level summary (Phase 31 / WFS-05). Null when not yet generated or generation failed. */
  summary: string | null
  /** ISO-8601 timestamp when summary was generated. Null when summary is null. */
  summaryGeneratedAt: string | null
}

interface WorkflowOutputRendererProps {
  data: WorkflowOutputData | null
  onClear: () => void
  /** Phase 32: Called when the user clicks Retry on a failed node */
  onRetryNode?: (nodeId: string) => void
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const ARTIFACTS_BUILDER_ID = 'artifacts-builder'
const TRIGGER_NODE_TYPE = 'trigger'

function getNodeMeta(nodeId: string): { icon: string; type: string } {
  const node = useCanvasStore.getState().nodes.find((n) => n.id === nodeId)
  if (!node) return { icon: 'bot', type: 'specialist' }
  const data = node.data as { pluginIcon?: string }
  return {
    icon: data.pluginIcon ?? 'bot',
    type: node.type ?? 'specialist',
  }
}

function isArtifactsBuilderNode(nodeId: string): boolean {
  const node = useCanvasStore.getState().nodes.find((n) => n.id === nodeId)
  if (!node) return false
  const data = node.data as { pluginId?: string }
  return data.pluginId === ARTIFACTS_BUILDER_ID
}

function extractHtml(output: string): string | null {
  const fenceMatch = output.match(/```html?\s*\n([\s\S]*?)```/)
  if (fenceMatch) return fenceMatch[1]!
  if (/^\s*(<(!DOCTYPE|html))/i.test(output)) return output
  return null // Not HTML — let MarkdownOutput handle it
}

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`
  return `${(ms / 1000).toFixed(1)}s`
}

function formatTokens(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`
  return `${n}`
}

// ---------------------------------------------------------------------------
// Status indicator
// ---------------------------------------------------------------------------

function StatusIndicator({ status }: { status: string }) {
  switch (status) {
    case 'complete':
      return <CheckCircle2 className="size-3.5 text-green-400" />
    case 'error':
      return <XCircle className="size-3.5 text-red-400" />
    case 'running':
      return <Loader2 className="size-3.5 text-blue-400 animate-spin" />
    default:
      return <Circle className="size-3.5 text-muted-foreground" />
  }
}

// ---------------------------------------------------------------------------
// Sandboxed HTML iframe renderer
// ---------------------------------------------------------------------------

function ArtifactsIframe({ html }: { html: string }) {
  return (
    <iframe
      srcDoc={html}
      sandbox="allow-scripts"
      className="w-full h-full min-h-[400px] rounded-md border border-border bg-background"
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
          // Flatten react-markdown's <pre> wrapper so ShikiCodeBlock controls
          // its own container styling and we don't get nested <pre> elements.
          pre: ({ children }) => <>{children}</>,
          code: ({ className, children, ...props }) => {
            // react-markdown tags fenced code blocks with `language-<lang>` on the
            // inner <code> element. Inline code has no language class.
            const match = /language-(\w+)/.exec(className || '')
            if (match) {
              return (
                <ShikiCodeBlock
                  code={String(children).replace(/\n$/, '')}
                  language={match[1]!}
                />
              )
            }
            return (
              <code
                className="bg-muted px-1 py-0.5 rounded text-[10px]"
                {...props}
              >
                {children}
              </code>
            )
          },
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

// Pin/unpin + copy buttons overlaying the output block.
function PinCopyControls({
  log,
  isTrigger,
  isPinned,
  displayOutput,
  copied,
  onCopy,
}: {
  log: NodeLogWithStreaming
  isTrigger: boolean
  isPinned: boolean
  displayOutput: string
  copied: boolean
  onCopy: () => void
}) {
  function togglePin() {
    const store = useCanvasStore.getState()
    store.updateNodeData(log.nodeId, { pinnedOutput: isPinned ? null : displayOutput })
  }
  return (
    <div className="absolute top-2 right-3 z-10 flex items-center gap-1">
      {/* Phase 32: Pin/Unpin toggle */}
      {log.status === 'complete' && !isTrigger && (
        <button
          type="button"
          onClick={togglePin}
          className={cn(
            'flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] transition-colors',
            isPinned
              ? 'bg-primary/20 text-primary hover:bg-primary/30'
              : 'bg-muted/80 text-muted-foreground hover:text-foreground hover:bg-muted'
          )}
          title={isPinned ? 'Unpin output (will re-execute on next run)' : 'Pin output (skip execution on next run)'}
        >
          {isPinned ? <PinOff className="size-2.5" /> : <Pin className="size-2.5" />}
          {isPinned ? 'Unpin' : 'Pin'}
        </button>
      )}
      <button
        type="button"
        onClick={onCopy}
        className="flex items-center gap-1 rounded bg-muted/80 px-1.5 py-0.5 text-[10px] text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
        title="Copy output"
      >
        {copied ? <Check className="size-2.5" /> : <Copy className="size-2.5" />}
        {copied ? 'Copied' : 'Copy'}
      </button>
    </div>
  )
}

// Duration + token-count badges and the status indicator in the header row.
function HeaderBadges({ durationMs, totalTokens, status }: { durationMs: number; totalTokens: number; status: string }) {
  return (
    <>
      {durationMs > 0 && (
        <span className="shrink-0 rounded bg-muted/60 px-1.5 py-0.5 text-[10px] text-muted-foreground tabular-nums">
          {formatDuration(durationMs)}
        </span>
      )}
      {totalTokens > 0 && (
        <span className="shrink-0 rounded bg-muted/60 px-1.5 py-0.5 text-[10px] text-muted-foreground tabular-nums">
          {formatTokens(totalTokens)} tok
        </span>
      )}
      <StatusIndicator status={status} />
    </>
  )
}

// Expanded accordion body: streaming indicator, output (artifacts iframe /
// streaming pre / markdown), pin + copy controls, error, token footer.
function ExpandedOutputBody({
  log,
  isTrigger,
  isStreaming,
  isArtifacts,
  isPinned,
  displayOutput,
  hasOutput,
  totalTokens,
  copied,
  onCopy,
}: {
  log: NodeLogWithStreaming
  isTrigger: boolean
  isStreaming: boolean
  isArtifacts: boolean
  isPinned: boolean
  displayOutput: string
  hasOutput: boolean
  totalTokens: number
  copied: boolean
  onCopy: () => void
}) {
  return (
        <div className="border-t border-border">
          {/* Streaming indicator */}
          {isStreaming && (
            <div className="flex items-center gap-2 px-3 pt-2">
              <Loader2 className="size-3 text-blue-400 animate-spin" />
              <span className="text-[10px] text-blue-400 font-medium">
                Generating...
              </span>
            </div>
          )}

          {/* Output content with copy button */}
          {(hasOutput || isStreaming) && (
            <div className="relative px-3 py-2">
              {hasOutput && !isStreaming && (
                <PinCopyControls
                  log={log}
                  isTrigger={isTrigger}
                  isPinned={isPinned}
                  displayOutput={displayOutput}
                  copied={copied}
                  onCopy={onCopy}
                />
              )}

              <div className="max-h-[400px] overflow-y-auto pr-14">
                {isArtifacts && extractHtml(displayOutput) ? (
                  <ArtifactsIframe html={extractHtml(displayOutput)!} />
                ) : isStreaming && !log.output ? (
                  <pre className="text-xs font-mono whitespace-pre-wrap break-words text-muted-foreground">
                    {displayOutput}
                    <span className="inline-block w-0.5 h-3 bg-foreground/70 ml-0.5 animate-pulse align-middle" />
                  </pre>
                ) : (
                  <MarkdownOutput content={displayOutput} />
                )}
              </div>
            </div>
          )}

          {/* Error display */}
          {log.status === 'error' && log.error && (
            <div className="mx-3 mb-2 rounded border border-red-800/40 bg-red-950/30 px-3 py-2 text-xs text-red-300">
              <span className="font-semibold">Error: </span>
              {log.error}
            </div>
          )}

          {/* Token breakdown footer */}
          {totalTokens > 0 && (
            <div className="flex items-center gap-3 border-t border-border/50 px-3 py-1.5 text-[10px] text-muted-foreground">
              <span>Prompt: {log.tokens.prompt.toLocaleString()}</span>
              <span>Completion: {log.tokens.completion.toLocaleString()}</span>
              <span className="font-medium text-foreground/70">
                Total: {totalTokens.toLocaleString()}
              </span>
            </div>
          )}
        </div>
  )
}

// ---------------------------------------------------------------------------
// Single accordion item
// ---------------------------------------------------------------------------

// Derived per-item state: token totals, display output, streaming/pin flags,
// resolved color (execution-state override -> brand color -> default), and the
// copy-to-clipboard interaction.
function useAccordionItemState(log: NodeLogWithStreaming, runStatus: string) {
  const [copied, setCopied] = useState(false)

  const totalTokens = log.tokens.prompt + log.tokens.completion
  const displayOutput = log.output ?? log.streamingOutput ?? ''
  const hasOutput = displayOutput.length > 0
  const isStreaming = log.status === 'running' && runStatus === 'running'
  const isArtifacts = isArtifactsBuilderNode(log.nodeId)

  // Phase 32: Pin state — read from canvas store
  const node = useCanvasStore.getState().nodes.find((n) => n.id === log.nodeId)
  const isPinned = !!(node?.data as { pinnedOutput?: string | null } | undefined)?.pinnedOutput

  // Brand color at rest — resolve from the plugin registry by pluginId, mirroring
  // specialist-node.tsx (the Composer no longer emits pluginColor).
  const plugins = usePlugins()
  const nodeData = node?.data as { pluginId?: string; pluginColor?: string } | undefined
  const brandColor =
    plugins.find((p) => p.id === nodeData?.pluginId)?.color || nodeData?.pluginColor || '#6366f1'

  // Execution-state override (worst severity wins) — same SSOT as rings and edges.
  // Narrow subscriptions: referentially stable when this node's entries are unchanged.
  const flags = useCanvasStore((s) => s.nodeFlags.get(log.nodeId))
  const hasLiveGateFailure = useCanvasStore((s) => s.lastGateFailures.has(log.nodeId))
  const color = executionStateColor(log.status, flags, hasLiveGateFailure) ?? brandColor

  const handleCopy = useCallback(async () => {
    if (!displayOutput) return
    try {
      await navigator.clipboard.writeText(displayOutput)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // clipboard API failure — non-fatal
    }
  }, [displayOutput])

  return { totalTokens, displayOutput, hasOutput, isStreaming, isArtifacts, isPinned, color, copied, handleCopy }
}


// ---------------------------------------------------------------------------

function OutputAccordionItem({
  log,
  defaultExpanded,
  isTrigger,
  runStatus,
  onRetryNode,
}: {
  log: NodeLogWithStreaming
  defaultExpanded: boolean
  isTrigger: boolean
  runStatus: string
  onRetryNode?: (nodeId: string) => void
}) {
  const [expanded, setExpanded] = useState(defaultExpanded)
  const item = useAccordionItemState(log, runStatus)
  const { totalTokens, displayOutput, hasOutput, isStreaming, isArtifacts, isPinned, color, copied, handleCopy } = item

  // Trigger nodes have no LLM output — show as non-expandable row
  if (isTrigger) {
    return (
      <div className="rounded-lg border border-border bg-card/50">
        <div className="flex items-center gap-2 px-3 py-2">
          <div
            className="size-2 shrink-0 rounded-full"
            style={{ backgroundColor: color }}
          />
          <span className="flex-1 truncate text-xs font-medium text-muted-foreground">
            {log.nodeName}
          </span>
          <span className="text-[10px] text-muted-foreground/60 italic">trigger</span>
          <StatusIndicator status={log.status} />
        </div>
      </div>
    )
  }

  return (
    <div
      className={cn(
        'rounded-lg border bg-card/50 overflow-hidden transition-colors',
        log.status === 'error' ? 'border-red-800/40' : 'border-border',
        isStreaming && 'border-blue-500/40'
      )}
    >
      {/* Header row — always visible */}
      <div className="flex items-center gap-2 px-3 py-2 hover:bg-muted/30 transition-colors">
        <button
          type="button"
          className="flex flex-1 items-center gap-2 text-left min-w-0"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
        >
          {/* Plugin color dot */}
          <div
            className="size-2 shrink-0 rounded-full"
            style={{ backgroundColor: color }}
          />

          {/* Node name */}
          <span className="flex-1 truncate text-xs font-medium">{log.nodeName}</span>

          <HeaderBadges durationMs={log.durationMs} totalTokens={totalTokens} status={log.status} />

          {/* Chevron */}
          <ChevronDown
            className={cn(
              'size-3.5 shrink-0 text-muted-foreground transition-transform duration-200',
              expanded && 'rotate-180'
          )}
        />
      </button>

        {/* Phase 32: Retry button for failed nodes — sibling to avoid nested buttons */}
        {log.status === 'error' && onRetryNode && (
          <button
            type="button"
            className="shrink-0 flex items-center gap-1 rounded bg-red-500/20 px-1.5 py-0.5 text-[10px] font-medium text-red-300 hover:bg-red-500/30 hover:text-red-200 transition-colors"
            onClick={() => onRetryNode(log.nodeId)}
            title="Retry this node"
          >
            <RotateCcw className="size-2.5" />
            Retry
          </button>
        )}
      </div>

      {expanded && (
        <ExpandedOutputBody
          log={log}
          isTrigger={isTrigger}
          isStreaming={isStreaming}
          isArtifacts={isArtifacts}
          isPinned={isPinned}
          displayOutput={displayOutput}
          hasOutput={hasOutput}
          totalTokens={totalTokens}
          copied={copied}
          onCopy={handleCopy}
        />
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function WorkflowOutputRenderer({
  data,
  onClear,
  onRetryNode,
}: WorkflowOutputRendererProps) {
  // Resolve ordered logs
  const orderedLogs = useMemo(() => {
    if (!data) return []
    return data.nodeIds
      .map((id) => data.nodeLogs.get(id))
      .filter(Boolean) as NodeLogWithStreaming[]
  }, [data])

  // Find the last node ID (for default-expanded)
  const lastNodeId = useMemo(() => {
    for (let i = orderedLogs.length - 1; i >= 0; i--) {
      const meta = getNodeMeta(orderedLogs[i]!.nodeId)
      if (meta.type !== TRIGGER_NODE_TYPE) return orderedLogs[i]!.nodeId
    }
    return null
  }, [orderedLogs])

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
    <div className="flex flex-col h-full gap-2">
      {/* Accordion list */}
      <div className="flex-1 overflow-y-auto min-h-0 space-y-1.5">
        <WorkflowSummaryCard
          summary={data.summary}
          generatedAt={data.summaryGeneratedAt}
        />
        {orderedLogs.map((log) => {
          const meta = getNodeMeta(log.nodeId)
          const isTrigger = meta.type === TRIGGER_NODE_TYPE
          return (
            <OutputAccordionItem
              key={log.nodeId}
              log={log}
              defaultExpanded={log.nodeId === lastNodeId}
              isTrigger={isTrigger}
              runStatus={data.status}
              onRetryNode={onRetryNode}
            />
          )
        })}
      </div>

      {/* Clear button */}
      <div className="flex items-center pt-2 border-t border-border">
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
    </div>
  )
}
