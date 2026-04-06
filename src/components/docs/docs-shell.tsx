"use client"

import { useState, useEffect } from "react"
import { DocsHeader } from "./docs-header"
import { DocsSidebar } from "./docs-sidebar"
import { DocsSearch } from "./docs-search"

interface DocsShellProps {
  children: React.ReactNode
}

export function DocsShell({ children }: DocsShellProps) {
  const [searchOpen, setSearchOpen] = useState(false)

  // Register Cmd+K global shortcut
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault()
        setSearchOpen((prev) => !prev)
      }
    }
    document.addEventListener("keydown", handleKeyDown)
    return () => document.removeEventListener("keydown", handleKeyDown)
  }, [])

  return (
    <>
      <DocsHeader onSearchOpen={() => setSearchOpen(true)} />
      <div className="mx-auto flex max-w-[90rem] gap-0">
        {/* Sidebar — hidden on mobile, shown at lg */}
        <div className="hidden lg:block">
          <DocsSidebar />
        </div>

        {/* Content */}
        <div className="min-w-0 flex-1">{children}</div>
      </div>
      <DocsSearch open={searchOpen} onOpenChange={setSearchOpen} />
    </>
  )
}
