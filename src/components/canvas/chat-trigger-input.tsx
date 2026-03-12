'use client'

import { useState, useRef } from 'react'
import { MessageSquare, Send, Paperclip, ChevronDown, ChevronUp, X, FileText, Loader2 } from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useCanvasStore } from '@/lib/canvas/store'
import { extractFileText } from '@/lib/extract-file-text'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface ChatMatchResult {
  matched: boolean
  workflowName?: string
  runId?: string
  message?: string
}

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface ChatTriggerInputProps {
  /** Called when a workflow is matched and started, providing the runId */
  onMatch?: (runId: string) => void
  /** Lifted state: current trigger payload (document text + message) */
  triggerPayload?: string | null
  /** Called when trigger payload changes (file attach, paste, or clear) */
  onTriggerPayloadChange?: (payload: string | null) => void
  className?: string
}

const ACCEPTED_TYPES = '.pdf,.txt,.md,.docx'
const MAX_SIZE_LABEL = '5 MB'

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

/**
 * ChatTriggerInput
 *
 * A chat input that sends messages to /api/chat for fuzzy workflow matching.
 * Now supports file attachment (PDF, TXT, MD, DOCX) and a collapsible
 * paste-document textarea. Document text is prepended to the message using
 * a delimited format so the workflow receives the full content as payload.
 */
export function ChatTriggerInput({
  onMatch,
  triggerPayload,
  onTriggerPayloadChange,
  className,
}: ChatTriggerInputProps) {
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState<ChatMatchResult | null>(null)
  const [attachedFile, setAttachedFile] = useState<{ name: string; text: string } | null>(null)
  const [extracting, setExtracting] = useState(false)
  const [extractError, setExtractError] = useState<string | null>(null)
  const [pasteOpen, setPasteOpen] = useState(false)
  const [pastedText, setPastedText] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)

  const { hasNodes, workflowId } = useCanvasStore(
    useShallow((s) => ({
      hasNodes: s.nodes.length > 0,
      workflowId: s.workflow.id,
    }))
  )

  /** Build the combined payload: document(s) + message */
  function buildPayload(msg: string): string {
    const parts: string[] = []

    if (attachedFile) {
      parts.push(`---DOCUMENT: ${attachedFile.name}---`)
      parts.push(attachedFile.text)
      parts.push('---END DOCUMENT---')
    }

    if (pastedText.trim()) {
      parts.push('---PASTED CONTENT---')
      parts.push(pastedText.trim())
      parts.push('---END PASTED CONTENT---')
    }

    if (msg.trim()) {
      parts.push(msg.trim())
    }

    return parts.join('\n\n')
  }

  /** Notify parent of payload changes */
  function updateParentPayload(file: typeof attachedFile, paste: string) {
    if (!onTriggerPayloadChange) return
    const hasContent = file || paste.trim()
    if (hasContent) {
      const parts: string[] = []
      if (file) {
        parts.push(`---DOCUMENT: ${file.name}---`)
        parts.push(file.text)
        parts.push('---END DOCUMENT---')
      }
      if (paste.trim()) {
        parts.push('---PASTED CONTENT---')
        parts.push(paste.trim())
        parts.push('---END PASTED CONTENT---')
      }
      onTriggerPayloadChange(parts.join('\n\n'))
    } else {
      onTriggerPayloadChange(null)
    }
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    // Reset input so same file can be re-selected
    e.target.value = ''

    setExtractError(null)
    setExtracting(true)

    try {
      const text = await extractFileText(file)
      if (!text.trim()) {
        setExtractError('No readable text found in file')
        setExtracting(false)
        return
      }
      const newFile = { name: file.name, text }
      setAttachedFile(newFile)
      updateParentPayload(newFile, pastedText)
    } catch (err: any) {
      setExtractError(err?.message ?? 'Failed to extract text')
    } finally {
      setExtracting(false)
    }
  }

  function clearFile() {
    setAttachedFile(null)
    setExtractError(null)
    updateParentPayload(null, pastedText)
  }

  function handlePasteChange(text: string) {
    setPastedText(text)
    updateParentPayload(attachedFile, text)
  }

  async function handleSend() {
    const trimmed = message.trim()
    const hasDocument = attachedFile || pastedText.trim()
    if ((!trimmed && !hasDocument) || sending) return

    const combinedPayload = buildPayload(trimmed)

    setSending(true)
    setResult(null)

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: combinedPayload }),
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

  function getNoMatchMessage(): string {
    if (hasNodes && !workflowId) {
      return 'Save this workflow first to use chat trigger'
    }
    return 'No matching workflow found'
  }

  const hasContent = attachedFile || pastedText.trim()

  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <div className="flex items-center gap-1">
        {/* Hidden file input */}
        <input
          ref={fileInputRef}
          type="file"
          accept={ACCEPTED_TYPES}
          onChange={handleFileSelect}
          className="hidden"
        />

        {/* Paperclip button */}
        <Button
          variant="ghost"
          size="icon"
          className="size-7 shrink-0"
          onClick={() => fileInputRef.current?.click()}
          disabled={extracting || sending}
          title={`Attach file (${MAX_SIZE_LABEL} max: PDF, TXT, MD, DOCX)`}
        >
          {extracting ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <Paperclip className="size-3.5" />
          )}
        </Button>

        {/* Message input */}
        <div className="relative flex-1">
          <MessageSquare className="absolute left-2 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
          <Input
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={hasContent ? 'Add instructions (optional)…' : 'Send a message to trigger a workflow…'}
            className="h-7 pl-7 text-xs"
            disabled={sending}
          />
        </div>

        {/* Paste toggle */}
        <Button
          variant="ghost"
          size="icon"
          className={cn('size-7 shrink-0', pasteOpen && 'text-primary')}
          onClick={() => setPasteOpen(!pasteOpen)}
          title="Paste document text"
        >
          {pasteOpen ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
        </Button>

        {/* Send button */}
        <Button
          variant="ghost"
          size="icon"
          className="size-7 shrink-0"
          onClick={handleSend}
          disabled={(!message.trim() && !hasContent) || sending}
          title="Send message"
        >
          <Send className="size-3.5" />
        </Button>
      </div>

      {/* Attached file badge */}
      {attachedFile && (
        <div className="flex items-center gap-1.5 px-1">
          <FileText className="size-3 text-primary shrink-0" />
          <span className="text-[10px] text-primary truncate max-w-[200px]">
            {attachedFile.name}
          </span>
          <span className="text-[10px] text-muted-foreground">
            ({(attachedFile.text.length / 1024).toFixed(1)} KB)
          </span>
          <button
            onClick={clearFile}
            className="p-0.5 hover:bg-muted rounded transition-colors"
            title="Remove file"
          >
            <X className="size-2.5 text-muted-foreground" />
          </button>
        </div>
      )}

      {/* Extraction error */}
      {extractError && (
        <p className="text-[10px] text-red-400 px-1">{extractError}</p>
      )}

      {/* Collapsible paste area */}
      {pasteOpen && (
        <div className="px-1">
          <textarea
            value={pastedText}
            onChange={(e) => handlePasteChange(e.target.value)}
            placeholder="Paste a contract, brief, ticket, or any text…"
            className="w-full h-20 text-xs bg-muted/50 border border-border rounded-md p-2 resize-y placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-primary/30"
          />
        </div>
      )}

      {/* Result feedback */}
      {result !== null && (
        <p
          className={cn(
            'text-[10px] leading-none px-1',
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
