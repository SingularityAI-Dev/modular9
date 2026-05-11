'use client'
import { SearchX } from 'lucide-react'

/**
 * D-11 fourth empty state: shown when a KB node runs and the retriever
 * returns zero chunks. Surfaced by the canvas output renderer / live-preview
 * drawer when retrieval yields nothing.
 */
export function KbNoResultsEmptyState() {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center">
      <SearchX className="h-8 w-8 text-muted-foreground mb-3" />
      <h3 className="text-sm font-medium text-foreground">No matching content</h3>
      <p className="text-xs text-muted-foreground mt-1 max-w-sm">
        Try a different query or lower the similarity threshold.
      </p>
    </div>
  )
}
