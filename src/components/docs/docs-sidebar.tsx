"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"
import docsMeta from "@/lib/docs-meta.json"

interface NavItem {
  title: string
  slug: string
}

interface NavGroup {
  title: string
  items: NavItem[]
}

const nav: NavGroup[] = docsMeta.nav as NavGroup[]

export function DocsSidebar() {
  const pathname = usePathname()

  function isActive(slug: string): boolean {
    const docPath = `/docs/${slug}`
    return pathname === docPath || pathname === docPath + "/"
  }

  return (
    <nav className="w-64 shrink-0">
      <div className="sticky top-14 h-[calc(100vh-3.5rem)] overflow-y-auto py-8 pr-4">
        {nav.map((group) => (
          <div key={group.title} className="mb-8">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {group.title}
            </p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const active = isActive(item.slug)
                return (
                  <li key={item.slug}>
                    <Link
                      href={`/docs/${item.slug}`}
                      className={cn(
                        "block rounded-md px-3 py-1.5 text-sm transition-colors",
                        active
                          ? "bg-accent text-accent-foreground font-medium"
                          : "text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                      )}
                    >
                      {item.title}
                    </Link>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </div>
    </nav>
  )
}
