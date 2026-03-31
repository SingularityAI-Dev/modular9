'use client'

import { usePathname, useRouter } from 'next/navigation'
import { Sparkles } from 'lucide-react'

export function ComposerNavButton() {
  const pathname = usePathname()
  const router = useRouter()

  return (
    <button
      type="button"
      onClick={() => {
        if (pathname === '/canvas') {
          window.dispatchEvent(new CustomEvent('modular9:composer:open'))
        } else {
          router.push('/canvas?view=composer')
        }
      }}
      className="composer-twinkle flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
      title="Open Composer"
    >
      <Sparkles className="h-3.5 w-3.5" />
      <span className="hidden sm:inline">Composer</span>
    </button>
  )
}
