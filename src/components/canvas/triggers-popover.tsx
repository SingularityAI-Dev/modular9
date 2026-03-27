'use client'

import { useState } from 'react'
import { Clock, Globe, MessageSquare } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { Zap } from 'lucide-react'

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface TriggersPopoverProps {
  /** Callback to add a trigger node to the canvas */
  onAddTrigger: (type: 'cron' | 'webhook' | 'chat') => void
}

// ---------------------------------------------------------------------------
// Trigger options
// ---------------------------------------------------------------------------

const TRIGGER_OPTIONS = [
  {
    type: 'cron' as const,
    label: 'Cron',
    desc: 'Run on a schedule',
    icon: <Clock className="size-4 text-purple-400" />,
  },
  {
    type: 'webhook' as const,
    label: 'Webhook',
    desc: 'Trigger via HTTP',
    icon: <Globe className="size-4 text-blue-400" />,
  },
  {
    type: 'chat' as const,
    label: 'Chat',
    desc: 'Natural language trigger',
    icon: <MessageSquare className="size-4 text-green-400" />,
  },
]

// ---------------------------------------------------------------------------
// Main TriggersPopover component
// ---------------------------------------------------------------------------

/**
 * TriggersPopover
 *
 * Popover attached to the canvas toolbar Triggers button.
 * Clicking a trigger type adds a trigger node to the canvas immediately —
 * no saved workflow required.
 */
export function TriggersPopover({ onAddTrigger }: TriggersPopoverProps) {
  const [open, setOpen] = useState(false)

  function handleSelect(type: 'cron' | 'webhook' | 'chat') {
    onAddTrigger(type)
    setOpen(false)
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="h-7 gap-1.5 text-xs text-muted-foreground"
          title="Add trigger node"
        >
          <Zap className="size-3.5" />
          Triggers
        </Button>
      </PopoverTrigger>

      <PopoverContent className="w-64 p-0" align="end">
        <div className="px-3 py-2 border-b border-border">
          <span className="text-sm font-semibold">Select trigger type</span>
        </div>
        <div className="p-1.5">
          {TRIGGER_OPTIONS.map((opt) => (
            <button
              key={opt.type}
              type="button"
              className="flex w-full items-center gap-3 rounded-md px-2.5 py-2 text-left hover:bg-muted transition-colors"
              onClick={() => handleSelect(opt.type)}
            >
              {opt.icon}
              <div>
                <p className="text-xs font-medium">{opt.label}</p>
                <p className="text-[10px] text-muted-foreground">{opt.desc}</p>
              </div>
            </button>
          ))}
        </div>
        <div className="px-3 py-1.5 border-t border-border flex justify-end">
          <Button
            variant="ghost"
            size="sm"
            className="h-6 text-xs"
            onClick={() => setOpen(false)}
          >
            Cancel
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
