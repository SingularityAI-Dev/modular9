'use client'

import { useState } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import Image from "next/image"
import Link from "next/link"
import { Layers, GitBranch, Settings, ChevronsLeft, ChevronsRight, Sparkles, LayoutTemplate, BookOpen } from "lucide-react"
import { cn } from "@/lib/utils"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"

interface NavItem {
  label: string
  href: string
  icon: typeof Layers
  /** If set, clicking this while on /canvas dispatches this custom event */
  canvasEvent?: string
  /** Override href when navigating (not on /canvas). Defaults to href. */
  navigationHref?: string
}

const navItems: NavItem[] = [
  {
    label: "Composer",
    href: "/canvas",
    icon: Sparkles,
    canvasEvent: "modular9:composer:open",
    navigationHref: "/canvas?view=composer",
  },
  {
    label: "Plugin Library",
    href: "/canvas",
    icon: Layers,
    canvasEvent: "modular9:sidebar:plugins",
  },
  {
    label: "Workflows",
    href: "/canvas",
    icon: GitBranch,
    canvasEvent: "modular9:sidebar:workflows",
  },
  {
    label: "Templates",
    href: "/canvas",
    icon: LayoutTemplate,
    canvasEvent: "modular9:sidebar:templates",
  },
  {
    label: "Documentation",
    href: "/docs",
    icon: BookOpen,
  },
  {
    label: "Settings",
    href: "/settings",
    icon: Settings,
  },
]

export function Sidebar() {
  const [collapsed, setCollapsed] = useState(true)
  const pathname = usePathname()
  const router = useRouter()

  function handleNavClick(item: NavItem, e: React.MouseEvent) {
    // If we're already on /canvas and this item has a canvas event, dispatch it
    if (pathname === '/canvas' && item.canvasEvent) {
      e.preventDefault()
      window.dispatchEvent(new CustomEvent(item.canvasEvent))
    }
    // Otherwise, the Link navigates normally with query param
  }

  return (
    <TooltipProvider delayDuration={0}>
      <aside
        className={cn(
          "shrink-0 flex flex-col border-r border-border bg-sidebar transition-[width] duration-200 ease-in-out",
          collapsed ? "w-12" : "w-48"
        )}
      >
        {/* Logo / brand area */}
        <div className={cn(
          "h-14 flex items-center border-b border-sidebar-border shrink-0",
          collapsed ? "justify-center px-0" : "px-4 gap-2"
        )}>
          <Image
            src="/m9-logo.png"
            alt="Modular9"
            width={24}
            height={24}
            className="shrink-0 rounded-sm"
            priority
          />
          {!collapsed && (
            <span className="text-sm font-semibold text-sidebar-foreground tracking-tight truncate">
              Modular9
            </span>
          )}
        </div>

        {/* Nav items */}
        <nav className={cn("flex-1 py-3 space-y-0.5", collapsed ? "px-1" : "px-2")}>
          {navItems.map((item) => {
            const linkContent = (
              <Link
                key={item.label}
                href={item.navigationHref ?? (item.canvasEvent ? `/canvas?sidebar=${item.canvasEvent.split(':').pop()}` : item.href)}
                onClick={(e) => handleNavClick(item, e)}
                className={cn(
                  "flex items-center rounded-md transition-colors",
                  "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                  collapsed ? "justify-center px-0 py-2" : "gap-3 px-3 py-2 text-sm"
                )}
              >
                <item.icon className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </Link>
            )

            if (collapsed) {
              return (
                <Tooltip key={item.label}>
                  <TooltipTrigger asChild>
                    {linkContent}
                  </TooltipTrigger>
                  <TooltipContent side="right" sideOffset={8}>
                    {item.label}
                  </TooltipContent>
                </Tooltip>
              )
            }

            return <div key={item.label}>{linkContent}</div>
          })}
        </nav>

        {/* Collapse/expand toggle at bottom */}
        <div className={cn(
          "border-t border-sidebar-border py-2",
          collapsed ? "px-1" : "px-2"
        )}>
          <button
            type="button"
            onClick={() => setCollapsed(!collapsed)}
            className={cn(
              "flex items-center rounded-md w-full transition-colors",
              "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
              collapsed ? "justify-center px-0 py-2" : "gap-3 px-3 py-2 text-sm"
            )}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? (
              <ChevronsRight className="h-4 w-4 shrink-0" />
            ) : (
              <>
                <ChevronsLeft className="h-4 w-4 shrink-0" />
                <span>Collapse</span>
              </>
            )}
          </button>
        </div>
      </aside>
    </TooltipProvider>
  )
}
