'use client'

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { STRATEGIES } from './types'
import type { Reasoning } from '@logic-md/core'

interface StrategySelectorProps {
  reasoning?: Reasoning
  onChange: (reasoning: Reasoning) => void
}

export function StrategySelector({ reasoning, onChange }: StrategySelectorProps) {
  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <Label className="text-sm font-medium">Reasoning Strategy</Label>
        <TooltipProvider>
          <Select
            value={reasoning?.strategy ?? ''}
            onValueChange={(value) =>
              onChange({ ...reasoning, strategy: value as Reasoning['strategy'] })
            }
          >
            <SelectTrigger className="h-8 text-xs">
              <SelectValue placeholder="Select a strategy..." />
            </SelectTrigger>
            <SelectContent>
              {STRATEGIES.map((s) => (
                <Tooltip key={s.value}>
                  <TooltipTrigger asChild>
                    <SelectItem value={s.value} className="text-xs">
                      {s.label}
                    </SelectItem>
                  </TooltipTrigger>
                  <TooltipContent side="right" className="max-w-[220px] text-xs">
                    {s.description}
                  </TooltipContent>
                </Tooltip>
              ))}
            </SelectContent>
          </Select>
        </TooltipProvider>
      </div>

      {reasoning?.strategy && (
        <div className="space-y-3 pl-1 border-l border-border">
          {/* Max Iterations */}
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Max Iterations</Label>
            <Input
              type="number"
              min={1}
              max={20}
              value={reasoning.max_iterations ?? 5}
              onChange={(e) =>
                onChange({
                  ...reasoning,
                  max_iterations: Math.min(20, Math.max(1, parseInt(e.target.value) || 5)),
                })
              }
              className="h-8 text-xs w-24"
            />
          </div>

          {/* Temperature */}
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Temperature</Label>
            <Input
              type="number"
              min={0}
              max={2}
              step={0.1}
              value={reasoning.temperature ?? ''}
              onChange={(e) => {
                const val = parseFloat(e.target.value)
                onChange({
                  ...reasoning,
                  temperature: isNaN(val) ? undefined : Math.min(2, Math.max(0, val)),
                })
              }}
              placeholder="0.0 – 2.0"
              className="h-8 text-xs w-24"
            />
          </div>
        </div>
      )}
    </div>
  )
}
