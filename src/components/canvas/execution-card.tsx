'use client'

import { useState, useEffect } from 'react'
import { ChevronDown, RotateCcw } from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { cn } from '@/lib/utils'
import type { NodeLogWithStreaming, TraceData } from '@/hooks/use-execution-stream'
import { TraceInspector } from './trace-inspector'
import { ShikiCodeBlock } from './shiki-code-block'

// ---------------------------------------------------------------------------
// Status indicator helpers
// ---------------------------------------------------------------------------

const STATUS_DOT: Record<string, string> = {
  pending: 'bg-yellow-400',
  running: 'bg-blue-400 animate-pulse',
  complete: 'bg-green-400',
  error: 'bg-red-400',
  skipped: 'bg-muted-foreground/40',
}

function statusDotClass(status: string): string {
  // eslint-disable-next-line security/detect-object-injection -- status is a typed string key from server events, not user-controlled object property
  return STATUS_DOT[status] ?? 'bg-muted-foreground/40'
}

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`
  return `${(ms / 1000).toFixed(1)}s`
}

function formatTokens(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k tokens`
  return `${n} tokens`
}

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface ExecutionCardProps {
  nodeLog: NodeLogWithStreaming
  isActive: boolean
  defaultExpanded?: boolean
  /** Reasoning trace data for this node (Phase 11) */
  trace?: TraceData
  /** Phase 32: Retry callback for failed nodes */
  onRetry?: (nodeId: string) => void
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

/**
 * ExecutionCard
 *
 * Expandable card for a single node's execution result.
 * Shows compact summary row by default; expands to reveal
 * input, streaming/final output, tokens, and errors.
 */
export function ExecutionCard({ nodeLog, isActive, defaultExpanded = false, trace, onRetry }: ExecutionCardProps) {
  const [expanded, setExpanded] = useState(defaultExpanded || isActive)
  const [showRaw, setShowRaw] = useState(false)
  const [inputCollapsed, setInputCollapsed] = useState(false)
  const [outputCollapsed, setOutputCollapsed] = useState(false)

  // Auto-expand when this node becomes active, collapse when another node takes over
  useEffect(() => {
    if (isActive) {
      setExpanded(true)
    }
  }, [isActive])

  const { nodeId, nodeName, status, input, output, tokens, durationMs, error, streamingOutput } =
    nodeLog

  // Content displayed in the output section
  const displayOutput =
    status === 'running' && streamingOutput
      ? streamingOutput
      : (output ?? streamingOutput ?? '')

  const hasOutput = displayOutput.length > 0
  const isStreaming = isActive && status === 'running'

  return (
    <div
      className={cn(
        'rounded border border-border bg-card text-sm overflow-hidden',
        isActive && 'border-blue-500/50'
      )}
    >
      {/* Collapsed header row — always visible */}
      <div className="flex items-center gap-2 px-3 py-1.5 hover:bg-muted/30 transition-colors">
        <button
          type="button"
          className="flex flex-1 items-center gap-2 text-left min-w-0"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          aria-controls={`exec-card-body-${nodeId}`}
        >
          {/* Status dot */}
          <div
            className={cn('size-2 shrink-0 rounded-full', statusDotClass(status))}
            title={status}
          />

          {/* Node name */}
          <span className="flex-1 truncate text-sm font-medium">{nodeName}</span>

          {/* Duration */}
          {durationMs > 0 && (
            <span className="shrink-0 text-xs text-muted-foreground">
              {formatDuration(durationMs)}
            </span>
          )}

          {/* Token count */}
          {(tokens.prompt + tokens.completion) > 0 && (
            <span className="shrink-0 text-xs text-muted-foreground">
              {formatTokens(tokens.prompt + tokens.completion)}
            </span>
          )}

          {/* Chevron */}
          <ChevronDown
            className={cn(
              'size-3.5 shrink-0 text-muted-foreground transition-transform',
              expanded && 'rotate-180'
            )}
          />
        </button>

        {/* Phase 32: Retry button for failed nodes — sibling to avoid nested buttons */}
        {status === 'error' && onRetry && (
          <button
            type="button"
            className="shrink-0 flex items-center gap-1 rounded bg-red-500/20 px-1.5 py-0.5 text-[10px] font-medium text-red-300 hover:bg-red-500/30 hover:text-red-200 transition-colors"
            onClick={() => onRetry(nodeId)}
            title="Retry this node"
          >
            <RotateCcw className="size-2.5" />
            Retry
          </button>
        )}
      </div>

      {/* Expanded body */}
      {expanded && (
        <div
          id={`exec-card-body-${nodeId}`}
          className="border-t border-border px-3 py-2 space-y-2"
        >
          {/* Input section */}
          <div>
            <button
              type="button"
              className="flex w-full items-center justify-between mb-1 text-left"
              onClick={() => setInputCollapsed((v) => !v)}
            >
              <p className="text-xs font-semibold text-muted-foreground">Input</p>
              <ChevronDown
                className={cn(
                  'size-3 text-muted-foreground transition-transform',
                  inputCollapsed && '-rotate-90'
                )}
              />
            </button>
            {!inputCollapsed && (
              input ? (
                <pre className="text-xs font-mono bg-muted/50 p-2 rounded max-h-40 overflow-y-auto whitespace-pre-wrap break-words">
                  {input}
                </pre>
              ) : (
                <p className="text-xs text-muted-foreground italic">First node — no input</p>
              )
            )}
          </div>

          {/* Output section */}
          {(hasOutput || isStreaming) && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <p className="text-xs font-semibold text-muted-foreground">Output</p>
                <div className="flex items-center gap-2">
                  {hasOutput && !isStreaming && (
                    <button
                      type="button"
                      className="text-xs text-muted-foreground hover:text-foreground transition-colors"
                      onClick={() => setShowRaw((v) => !v)}
                    >
                      {showRaw ? 'Rendered' : 'Raw'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setOutputCollapsed((v) => !v)}
                  >
                    <ChevronDown
                      className={cn(
                        'size-3 text-muted-foreground transition-transform',
                        outputCollapsed && '-rotate-90'
                      )}
                    />
                  </button>
                </div>
              </div>

              {!outputCollapsed && (showRaw || isStreaming ? (
                <pre className="text-xs font-mono bg-muted/50 p-2 rounded max-h-60 overflow-y-auto whitespace-pre-wrap break-words">
                  {displayOutput}
                  {isStreaming && (
                    <span className="inline-block w-0.5 h-3 bg-foreground/70 ml-0.5 animate-pulse align-middle" />
                  )}
                </pre>
              ) : (
                <div className="text-xs bg-muted/50 p-2 rounded max-h-60 overflow-y-auto prose prose-sm prose-invert max-w-none [&_code]:bg-muted [&_code]:px-1 [&_code]:rounded [&_h1]:text-sm [&_h2]:text-sm [&_h3]:text-xs">
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm]}
                    components={{
                      // Flatten <pre> wrapper so ShikiCodeBlock owns its container.
                      pre: ({ children }) => <>{children}</>,
                      code: ({ className, children, ...props }) => {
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
                          <code className={className} {...props}>
                            {children}
                          </code>
                        )
                      },
                    }}
                  >
                    {displayOutput}
                  </ReactMarkdown>
                </div>
              ))}
            </div>
          )}

          {/* Reasoning trace (Phase 11) */}
          {trace && trace.steps.length > 0 && (
            <TraceInspector trace={trace} />
          )}

          {/* Error section */}
          {status === 'error' && (
            <div>
              <p className="text-xs font-semibold text-red-400 mb-1">Error</p>
              <p className="text-xs text-red-300 bg-red-950/30 border border-red-800/40 p-2 rounded">
                {error || 'Execution failed — check connector configuration.'}
              </p>
            </div>
          )}

          {/* Token breakdown */}
          {(tokens.prompt + tokens.completion) > 0 && (
            <p className="text-xs text-muted-foreground">
              Prompt: {tokens.prompt.toLocaleString()} | Completion:{' '}
              {tokens.completion.toLocaleString()} | Total:{' '}
              {(tokens.prompt + tokens.completion).toLocaleString()}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
