import Link from "next/link"
import { ChevronLeft, ChevronRight } from "lucide-react"

interface NavLink {
  title: string
  slug: string
}

interface DocsFooterNavProps {
  prev?: NavLink
  next?: NavLink
}

export function DocsFooterNav({ prev, next }: DocsFooterNavProps) {
  if (!prev && !next) return null

  return (
    <nav
      className="mt-16 grid grid-cols-2 gap-4 border-t border-border pt-8"
      aria-label="Page navigation"
    >
      <div>
        {prev && (
          <Link
            href={`/docs/${prev.slug}`}
            className="group flex flex-col gap-1 rounded-lg border border-border p-4 transition-colors hover:bg-muted/50"
          >
            <span className="flex items-center gap-1 text-xs text-muted-foreground">
              <ChevronLeft className="h-3.5 w-3.5" />
              Previous
            </span>
            <span className="text-sm font-medium text-foreground transition-colors group-hover:text-primary">
              {prev.title}
            </span>
          </Link>
        )}
      </div>
      <div className="flex justify-end">
        {next && (
          <Link
            href={`/docs/${next.slug}`}
            className="group flex flex-col gap-1 rounded-lg border border-border p-4 text-right transition-colors hover:bg-muted/50"
          >
            <span className="flex items-center justify-end gap-1 text-xs text-muted-foreground">
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </span>
            <span className="text-sm font-medium text-foreground transition-colors group-hover:text-primary">
              {next.title}
            </span>
          </Link>
        )}
      </div>
    </nav>
  )
}
