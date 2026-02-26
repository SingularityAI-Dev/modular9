import Link from "next/link"
import { Layers, GitBranch, Settings } from "lucide-react"
import { cn } from "@/lib/utils"

const navItems = [
  {
    label: "Plugin Library",
    href: "/canvas",
    icon: Layers,
    placeholder: true,
  },
  {
    label: "Workflows",
    href: "/canvas",
    icon: GitBranch,
    placeholder: true,
  },
  {
    label: "Settings",
    href: "/settings",
    icon: Settings,
    placeholder: false,
  },
]

export function Sidebar() {
  return (
    <aside className="w-56 shrink-0 flex flex-col border-r border-border bg-sidebar">
      <div className="h-14 flex items-center px-4 border-b border-sidebar-border shrink-0">
        <span className="text-sm font-semibold text-sidebar-foreground tracking-tight">
          Vulpin Modular
        </span>
      </div>
      <nav className="flex-1 px-2 py-3 space-y-0.5">
        {navItems.map((item) => (
          <Link
            key={item.label}
            href={item.href}
            className={cn(
              "flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
              "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
              item.placeholder && "opacity-50 pointer-events-none cursor-default"
            )}
            aria-disabled={item.placeholder}
          >
            <item.icon className="h-4 w-4 shrink-0" />
            <span>{item.label}</span>
            {item.placeholder && (
              <span className="ml-auto text-xs text-muted-foreground">Soon</span>
            )}
          </Link>
        ))}
      </nav>
    </aside>
  )
}
