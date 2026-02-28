'use client'

import { useState } from 'react'
import { MessageSquare, Send } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface ChatMatchResult {
  matched: boolean
  workflowName?: string
  runId?: string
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
 * On no match: shows "No matching workflow found".
 *
 * Placed in the canvas toolbar area as a secondary trigger option.
 */
export function ChatTriggerInput({ onMatch, className }: ChatTriggerInputProps) {
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState<ChatMatchResult | null>(null)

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
            result.matched ? 'text-green-400' : 'text-muted-foreground'
          )}
        >
          {result.matched
            ? `Matched: ${result.workflowName ?? 'workflow'}`
            : 'No matching workflow found'}
        </p>
      )}
    </div>
  )
}
