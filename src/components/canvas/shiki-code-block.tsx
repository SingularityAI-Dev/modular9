'use client'

/**
 * Client-side syntax-highlighted code block.
 *
 * Wraps shiki (v4, already a dep used by docs) to render fenced code blocks
 * inside workflow output cards with VS Code Dark+ theming. Shiki loads its
 * WASM grammar on first use, so this component renders an unhighlighted
 * placeholder on first paint and swaps in the highlighted HTML once ready.
 *
 * Used by both workflow-output-renderer (Output drawer tab) and
 * execution-card (Execution Monitor timeline) via react-markdown's
 * `code` component override.
 */

import { useEffect, useState } from 'react'
import { codeToHtml } from 'shiki'

interface ShikiCodeBlockProps {
  code: string
  language: string
}

export function ShikiCodeBlock({ code, language }: ShikiCodeBlockProps) {
  const [html, setHtml] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    const run = async () => {
      try {
        const result = await codeToHtml(code, {
          lang: language || 'text',
          theme: 'dark-plus',
        })
        if (!cancelled) setHtml(result)
      } catch {
        // Unknown language — fall back to plaintext rendering
        try {
          const result = await codeToHtml(code, {
            lang: 'text',
            theme: 'dark-plus',
          })
          if (!cancelled) setHtml(result)
        } catch {
          if (!cancelled) setHtml(null)
        }
      }
    }
    void run()
    return () => {
      cancelled = true
    }
  }, [code, language])

  // Unhighlighted fallback while shiki is loading (or if both highlight
  // attempts fail). Matches the Dark+ background so the swap is seamless.
  if (html === null) {
    return (
      <pre className="my-3 rounded-md bg-[#1e1e1e] p-3 overflow-x-auto text-[11px] font-mono text-[#d4d4d4] border border-border">
        {code}
      </pre>
    )
  }

  return (
    <div
      className="my-3 rounded-md overflow-hidden border border-border bg-[#1e1e1e] text-[11px] [&>pre]:!p-3 [&>pre]:overflow-x-auto [&>pre]:!bg-transparent [&>pre]:!m-0 [&_code]:!bg-transparent [&_code]:!p-0"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  )
}
