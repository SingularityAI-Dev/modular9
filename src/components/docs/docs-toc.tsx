"use client"

import { useEffect, useRef, useState } from "react"
import { cn } from "@/lib/utils"

interface TocHeading {
  id: string
  title: string
  level: number
}

interface DocsTocProps {
  headings: TocHeading[]
}

export function DocsToc({ headings }: DocsTocProps) {
  const [activeId, setActiveId] = useState<string>("")
  const observerRef = useRef<IntersectionObserver | null>(null)

  useEffect(() => {
    if (headings.length === 0) return

    const handleIntersect = (entries: IntersectionObserverEntry[]) => {
      const visible = entries.filter((e) => e.isIntersecting)
      if (visible.length > 0) {
        // Pick the topmost visible heading
        const topmost = visible.reduce((prev, curr) =>
          prev.boundingClientRect.top < curr.boundingClientRect.top
            ? prev
            : curr
        )
        setActiveId(topmost.target.id)
      }
    }

    observerRef.current = new IntersectionObserver(handleIntersect, {
      rootMargin: "-80px 0px -70% 0px",
      threshold: 0,
    })

    const elements = headings
      .map((h) => document.getElementById(h.id))
      .filter(Boolean) as HTMLElement[]

    elements.forEach((el) => observerRef.current?.observe(el))

    return () => {
      observerRef.current?.disconnect()
    }
  }, [headings])

  if (headings.length === 0) return null

  return (
    <aside className="w-56 shrink-0">
      <div className="sticky top-14 py-8">
        <p className="mb-4 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          On this page
        </p>
        <ul className="space-y-1">
          {headings.map((heading) => (
            <li
              key={heading.id}
              className={cn(heading.level === 3 && "pl-4")}
            >
              <a
                href={`#${heading.id}`}
                className={cn(
                  "block text-sm transition-colors",
                  activeId === heading.id
                    ? "font-medium text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                )}
                onClick={() => setActiveId(heading.id)}
              >
                {heading.title}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </aside>
  )
}
