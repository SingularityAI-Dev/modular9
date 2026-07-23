'use client'

import { useState, useRef, useEffect } from 'react'
import { Sparkles, Send, ArrowRight, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  COMPOSER_HEADLINE,
  COMPOSER_SUBTEXT,
  COMPOSER_EXAMPLES,
} from '@/lib/composer/constants'

interface ComposerViewProps {
  /** Returns false when the submit was declined (e.g. replace-canvas confirm). */
  onSubmit: (prompt: string) => boolean
  onSkip: () => void
}

export function ComposerView({ onSubmit, onSkip }: ComposerViewProps) {
  const [prompt, setPrompt] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    textareaRef.current?.focus()
  }, [])

  // Auto-resize textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 200)}px`
    }
  }, [prompt])

  function handleSubmit() {
    if (!prompt.trim() || submitting) return
    setSubmitting(true)
    // Declined confirm keeps this view mounted; unlock it instead of spinning forever.
    if (onSubmit(prompt.trim()) === false) setSubmitting(false)
  }

  function handleExample(example: string) {
    if (submitting) return
    setSubmitting(true)
    if (onSubmit(example) === false) setSubmitting(false)
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSubmit()
    }
  }

  return (
    <div className="flex h-full flex-col items-center justify-center px-4">
      <div className="w-full max-w-2xl flex flex-col items-center">
        {/* Icon */}
        <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10">
          <Sparkles className="h-7 w-7 text-primary" />
        </div>

        {/* Headline */}
        <h1 className="text-center text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          {COMPOSER_HEADLINE}
        </h1>

        {/* Subtext */}
        <p className="mt-3 text-center text-base text-muted-foreground max-w-md">
          {COMPOSER_SUBTEXT}
        </p>

        {/* Input */}
        <div className="mt-8 w-full">
          <div className="relative flex items-end gap-2 rounded-2xl border border-border bg-card p-2 shadow-lg ring-1 ring-black/5 transition-all focus-within:ring-primary/20 focus-within:border-primary/50">
            <div className="flex-1 py-2 pl-3">
              <textarea
                ref={textareaRef}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Describe what your workflow should do..."
                disabled={submitting}
                className="w-full resize-none bg-transparent border-0 focus:outline-none focus:ring-0 text-sm sm:text-base placeholder:text-muted-foreground m-0 p-0 block max-h-[200px]"
                rows={2}
                style={{ minHeight: '48px' }}
              />
            </div>
            <div className="flex items-center pb-1 pr-1 shrink-0">
              <Button
                size="icon"
                className="rounded-xl h-9 w-9 transition-all hover:scale-105 active:scale-95"
                disabled={!prompt.trim() || submitting}
                onClick={handleSubmit}
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
              </Button>
            </div>
          </div>
        </div>

        {/* Example prompts */}
        <div className="mt-6 grid w-full grid-cols-1 gap-2 sm:grid-cols-2">
          {COMPOSER_EXAMPLES.map((example) => (
            <button
              key={example}
              type="button"
              onClick={() => handleExample(example)}
              disabled={submitting}
              className="rounded-lg border border-border bg-card/50 px-3 py-2.5 text-left text-xs text-muted-foreground transition-colors hover:bg-accent/50 hover:text-foreground disabled:opacity-50"
            >
              {example}
            </button>
          ))}
        </div>

        {/* Blank canvas link */}
        <button
          type="button"
          onClick={onSkip}
          disabled={submitting}
          className="mt-8 flex items-center gap-1 text-sm text-muted-foreground/70 transition-colors hover:text-foreground disabled:opacity-50"
        >
          Start with blank canvas
          <ArrowRight className="h-3 w-3" />
        </button>
      </div>
    </div>
  )
}
