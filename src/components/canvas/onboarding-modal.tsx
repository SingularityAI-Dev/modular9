'use client'

import { useEffect, useCallback } from 'react'
import { Sparkles, LayoutTemplate, PlusCircle } from 'lucide-react'
import { cn } from '@/lib/utils'

const STORAGE_KEY = 'modular9-onboarded'

interface OnboardingModalProps {
  /** Open the Composer AI builder */
  onComposer: () => void
  /** Open the sidebar Templates tab */
  onTemplates: () => void
  /** Close modal, do nothing (blank canvas) */
  onScratch: () => void
}

const OPTIONS = [
  {
    id: 'composer',
    icon: Sparkles,
    title: 'Build with AI',
    subtext: 'Describe your workflow in plain English',
    accent: true,
  },
  {
    id: 'templates',
    icon: LayoutTemplate,
    title: 'Load a template',
    subtext: 'Start from a pre-built workflow',
    accent: false,
  },
  {
    id: 'scratch',
    icon: PlusCircle,
    title: 'Start from scratch',
    subtext: 'Blank canvas, full control',
    accent: false,
  },
] as const

/**
 * Returns true if this is the user's first canvas visit (no localStorage key).
 * Safe for SSR — returns false during server render.
 */
export function shouldShowOnboarding(): boolean {
  if (typeof window === 'undefined') return false
  return !localStorage.getItem(STORAGE_KEY)
}

/** Mark onboarding as complete so the modal never shows again. */
function markOnboarded() {
  try {
    localStorage.setItem(STORAGE_KEY, '1')
  } catch {
    // localStorage unavailable (private browsing, quota) — non-fatal
  }
}

export function OnboardingModal({ onComposer, onTemplates, onScratch }: OnboardingModalProps) {
  const handleSelect = useCallback(
    (id: string) => {
      markOnboarded()
      switch (id) {
        case 'composer':
          onComposer()
          break
        case 'templates':
          onTemplates()
          break
        default:
          onScratch()
      }
    },
    [onComposer, onTemplates, onScratch]
  )

  // ESC = "Start from scratch"
  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        handleSelect('scratch')
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [handleSelect])

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div className="w-full max-w-lg mx-4 rounded-xl border border-border bg-background/95 backdrop-blur-xl shadow-2xl p-6 animate-in fade-in zoom-in-95 duration-200">
        {/* Title */}
        <h2 className="text-lg font-semibold text-foreground text-center mb-1">
          How do you want to start?
        </h2>
        <p className="text-sm text-muted-foreground text-center mb-6">
          Pick one to get going — you can always switch later.
        </p>

        {/* Option cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {OPTIONS.map((opt) => {
            const Icon = opt.icon
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleSelect(opt.id)}
                className={cn(
                  'flex flex-col items-center gap-3 rounded-lg border p-5 transition-all cursor-pointer',
                  'hover:bg-accent/50 hover:scale-[1.02] active:scale-[0.98]',
                  opt.accent
                    ? 'border-primary/40 bg-primary/5'
                    : 'border-border bg-card'
                )}
              >
                <div
                  className={cn(
                    'size-10 rounded-lg flex items-center justify-center',
                    opt.accent ? 'bg-primary/15 text-primary' : 'bg-muted text-muted-foreground'
                  )}
                >
                  <Icon className="size-5" />
                </div>
                <div className="text-center">
                  <p className="text-sm font-semibold text-foreground">{opt.title}</p>
                  <p className="text-xs text-muted-foreground mt-0.5 leading-snug">
                    {opt.subtext}
                  </p>
                </div>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
