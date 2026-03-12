'use client'

import { useState } from 'react'
import { MessageSquare, Send } from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useCanvasStore } from '@/lib/canvas/store'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface ChatMatchResult {
  matched: boolean
  workflowName?: string
  runId?: string
  /** Backend may return a message with additional context */
  message?: string
}

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface ChatTriggerInputProps {
  /** Called when a workflow is matched and started, providing the runId */
  onMatch?: (runId: string) => void
  className?: string
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

/**
 * ChatTriggerInput
 *
 * A minimal chat input that sends natural language messages to /api/chat.
 * The backend uses Fuse.js fuzzy matching to find the best-matching workflow
 * and triggers an execution if found.
 *
 * On success: shows "Matched: {workflowName}" and calls onMatch(runId).
 * On no match: shows contextual guidance — if a workflow is loaded on canvas
 * but not yet saved, prompts the user to save first.
 *
 * Placed in the canvas toolbar area as a secondary trigger option.
 */
export function ChatTriggerInput({ onMatch, className }: ChatTriggerInputProps) {
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState<ChatMatchResult | null>(null)

  // Read canvas state to detect unsaved workflows
  const { hasNodes, workflowId } = useCanvasStore(
    useShallow((s) => ({
      hasNodes: s.nodes.length > 0,
      workflowId: s.workflow.id,
    }))
  )

  async function handleSend() {
    const trimmed = message.trim()
    if (!trimmed || sending) return

    setSending(true)
    setResult(null)

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: trimmed }),
      })

      if (!res.ok) {
        console.error('[ChatTriggerInput] Chat API error:', res.status)
        setResult({ matched: false })
        return
      }

      const data = (await res.json()) as {
        matched: boolean
        workflowName?: string
        runId?: string
        message?: string
      }

      setResult(data)

      if (data.matched && data.runId) {
        onMatch?.(data.runId)
      }

      setMessage('')
    } catch (err) {
      console.error('[ChatTriggerInput] Request failed:', err)
      setResult({ matched: false })
    } finally {
      setSending(false)
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      void handleSend()
    }
  }

  /**
   * Determines the no-match feedback message based on canvas state.
   * If a workflow is loaded on canvas but not saved to DB, guide the user
   * to save first so the chat matcher can find it.
   */
  function getNoMatchMessage(): string {
    if (hasNodes && !workflowId) {
      return 'Save this workflow first to use chat trigger'
    }
    return 'No matching workflow found'
  }

  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <div className="flex items-center gap-1">
        <div className="relative flex-1">
          <MessageSquare className="absolute left-2 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
          <Input
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Send a message to trigger a workflow…"
            className="h-7 pl-7 text-xs"
            disabled={sending}
          />
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="size-7 shrink-0"
          onClick={handleSend}
          disabled={!message.trim() || sending}
          title="Send message"
        >
          <Send className="size-3.5" />
        </Button>
      </div>

      {/* Result feedback */}
      {result !== null && (
        <p
          className={cn(
            'text-[10px] leading-none',
            result.matched ? 'text-green-400' : 'text-amber-400/80'
          )}
        >
          {result.matched
            ? `Matched: ${result.workflowName ?? 'workflow'}`
            : getNoMatchMessage()}
        </p>
      )}
    </div>
  )
}
