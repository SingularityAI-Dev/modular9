"use client"

import Link from "next/link"
import { Search } from "lucide-react"

interface DocsHeaderProps {
  onSearchOpen: () => void
}

export function DocsHeader({ onSearchOpen }: DocsHeaderProps) {
  return (
    <header className="sticky top-0 z-50 h-14 border-b border-border bg-background/80 backdrop-blur-sm">
      <div className="mx-auto flex h-full max-w-[90rem] items-center justify-between px-4 sm:px-6">
        {/* Left: Logo + Docs breadcrumb */}
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="text-sm font-semibold text-foreground transition-colors hover:text-primary"
          >
            Modular9
          </Link>
          <span className="text-muted-foreground/40">/</span>
          <span className="text-sm text-muted-foreground">Docs</span>
        </div>

        {/* Right: Search trigger */}
        <button
          onClick={onSearchOpen}
          className="flex items-center gap-2 rounded-lg border border-border bg-muted/30 px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground"
        >
          <Search className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Search docs...</span>
          <kbd className="ml-1 hidden rounded bg-muted px-1.5 py-0.5 font-mono text-xs leading-4 text-muted-foreground sm:inline-block">
            ⌘K
          </kbd>
        </button>
      </div>
    </header>
  )
}
