'use client'

import { useState } from 'react'
import { ChevronDown, Filter } from 'lucide-react'
import { cn } from '@/lib/utils'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Approximate cost in USD for look-ahead filter calls.
 * Uses OpenAI gpt-4o-mini pricing: input $0.15/1M, output $0.60/1M.
 * Returns "$0.00" for cache hits (fromCache === true).
 */
function estimateFilterCost(prompt: number, completion: number, fromCache: boolean): string {
  if (fromCache) return '$0.00'
  const inputCost = (prompt / 1_000_000) * 0.15
  const outputCost = (completion / 1_000_000) * 0.60
  const total = inputCost + outputCost
  if (total === 0) return '$0.00'
  return `~$${total.toFixed(4)}`
}

function truncate(text: string, maxLen = 500): string {
  if (text.length <= maxLen) return text
  return text.slice(0, maxLen) + '…'
}

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface EdgeFilterCardProps {
  edgeId: string
  sourceNodeId: string
  targetNodeId: string
  rawInput: string
  filteredOutput: string
  tokens: { prompt: number; completion: number }
  fromCache: boolean
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

/**
 * EdgeFilterCard
 *
 * Expandable card for a single edge's look-ahead filter result.
 * Displays side-by-side diff of raw upstream input vs. filtered output,
 * cache hit badge, token count, and estimated cost.
 *
 * Uses indigo/purple accent to visually distinguish from node cards.
 */
export function EdgeFilterCard({
  edgeId,
  sourceNodeId,
  targetNodeId,
  rawInput,
  filteredOutput,
  tokens,
  fromCache,
}: EdgeFilterCardProps) {
  const [expanded, setExpanded] = useState(false)

  const totalTokens = tokens.prompt + tokens.completion
  const costEstimate = estimateFilterCost(tokens.prompt, tokens.completion, fromCache)

  // Truncate node IDs for display (last 6 chars of UUID or full short ID)
  const shortSource = sourceNodeId.length > 8 ? sourceNodeId.slice(-6) : sourceNodeId
  const shortTarget = targetNodeId.length > 8 ? targetNodeId.slice(-6) : targetNodeId

  return (
    <div
      className={cn(
        'rounded border border-indigo-500/30 bg-indigo-500/5 text-sm overflow-hidden',
        'border-l-2 border-l-indigo-500'
      )}
    >
      {/* Collapsed header row — always visible */}
      <button
        type="button"
        className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-indigo-500/10 transition-colors"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        aria-controls={`edge-filter-body-${edgeId}`}
      >
        {/* Filter funnel icon */}
        <Filter className="size-3 shrink-0 text-indigo-400" />

        {/* Edge label */}
        <span className="flex-1 truncate text-xs font-medium text-indigo-200">
          Filter: {shortSource} &rarr; {shortTarget}
        </span>

        {/* Cached badge */}
        {fromCache && (
          <span className="shrink-0 rounded-full bg-indigo-500/30 px-1.5 py-0.5 text-[9px] font-semibold text-indigo-300">
            Cached
          </span>
        )}

        {/* Token count */}
        {totalTokens > 0 && (
          <span className="shrink-0 text-xs text-muted-foreground">
            {totalTokens.toLocaleString()} tokens
          </span>
        )}

        {/* Cost estimate */}
        <span className="shrink-0 text-xs text-muted-foreground">
          {costEstimate}
        </span>

        {/* Chevron */}
        <ChevronDown
          className={cn(
            'size-3.5 shrink-0 text-indigo-400/70 transition-transform',
            expanded && 'rotate-180'
          )}
        />
      </button>

      {/* Expanded body — side-by-side diff view */}
      {expanded && (
        <div
          id={`edge-filter-body-${edgeId}`}
          className="border-t border-indigo-500/20 px-3 py-2 space-y-2"
        >
          {/* Side-by-side diff panels */}
          <div className="grid grid-cols-2 gap-2">
            {/* Left: Raw input */}
            <div>
              <p className="text-[10px] font-semibold text-red-400/80 mb-1 uppercase tracking-wide">
                Raw Input
              </p>
              <pre
                className={cn(
                  'text-xs font-mono p-2 rounded max-h-40 overflow-y-auto whitespace-pre-wrap break-words',
                  'bg-red-500/5 border border-red-500/10'
                )}
              >
                {truncate(rawInput)}
              </pre>
            </div>

            {/* Right: Filtered output */}
            <div>
              <p className="text-[10px] font-semibold text-green-400/80 mb-1 uppercase tracking-wide">
                Filtered Output
              </p>
              <pre
                className={cn(
                  'text-xs font-mono p-2 rounded max-h-40 overflow-y-auto whitespace-pre-wrap break-words',
                  'bg-green-500/5 border border-green-500/10'
                )}
              >
                {truncate(filteredOutput)}
              </pre>
            </div>
          </div>

          {/* Token breakdown */}
          {totalTokens > 0 && (
            <p className="text-xs text-muted-foreground">
              Prompt: {tokens.prompt.toLocaleString()} | Completion:{' '}
              {tokens.completion.toLocaleString()} | Total: {totalTokens.toLocaleString()}
              {fromCache && (
                <span className="ml-2 text-indigo-400">(served from cache — no LLM call)</span>
              )}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
