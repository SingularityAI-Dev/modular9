import Link from "next/link"
import { Settings } from "lucide-react"
import { UserMenu } from "./user-menu"
import { ComposerNavButton } from "./composer-nav-button"
import type { Session } from "next-auth"

interface TopBarProps {
  user: Session["user"]
}

export function TopBar({ user }: TopBarProps) {
  return (
    <header className="h-14 flex items-center justify-between px-4 border-b border-border bg-background shrink-0">
      <div className="text-sm font-semibold tracking-tight text-foreground">
        Vulpin Modular
      </div>
      <div className="flex items-center gap-2">
        <ComposerNavButton />
        <Link
          href="/settings"
          aria-label="Settings"
          className="rounded-md p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
        >
          <Settings className="h-4 w-4" />
        </Link>
        <UserMenu user={user} />
      </div>
    </header>
  )
}
