'use client'

import { useState, useRef, useCallback } from 'react'
import type { Gate, QualityGates, Severity, OnFailAction } from '@logic-md/core'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Plus, Trash2, AlertCircle } from 'lucide-react'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'

const AUTOCOMPLETE_VARIABLES = [
  { token: 'output.', description: 'LLM output fields' },
  { token: 'input.', description: 'Node input fields' },
  { token: 'confidence', description: 'Model confidence score (0-1)' },
  { token: 'output.length', description: 'Output text length' },
  { token: 'output.word_count', description: 'Output word count' },
  { token: 'attempt_number', description: 'Current retry attempt' },
]

const SEVERITY_OPTIONS: Severity[] = ['error', 'warning', 'info']
const ON_FAIL_OPTIONS: OnFailAction[] = ['retry', 'escalate', 'skip', 'abort', 'revise']

const SEVERITY_VARIANT: Record<Severity, 'destructive' | 'default' | 'secondary'> = {
  error: 'destructive',
  warning: 'default',
  info: 'secondary',
}

interface QualityGateBuilderProps {
  qualityGates?: QualityGates
  onChange: (gates: QualityGates) => void
}

function validateExpression(check: string): string | null {
  const trimmed = check.trim()
  if (!trimmed) return null
  // Expression must use {{ }} delimiters with non-empty content
  const match = trimmed.match(/\{\{(.+?)\}\}/)
  if (!match) {
    return 'Expression must use {{ expression }} format'
  }
  return null
}

export function QualityGateBuilder({ qualityGates, onChange }: QualityGateBuilderProps) {
  const gates: Gate[] = qualityGates?.pre_output ?? []
  const [errors, setErrors] = useState<Record<number, string | null>>({})
  const [openPopover, setOpenPopover] = useState<number | null>(null)
  const [suggestions, setSuggestions] = useState<typeof AUTOCOMPLETE_VARIABLES>([])
  const inputRefs = useRef<Record<number, HTMLInputElement | null>>({})

  function updateGate(index: number, partial: Partial<Gate>) {
    const updated = gates.map((g, i) => (i === index ? { ...g, ...partial } : g))
    onChange({
      ...qualityGates,
      pre_output: updated,
    })
  }

  function addGate() {
    const newGate: Gate = {
      name: '',
      check: '',
      severity: 'error',
      on_fail: 'retry',
    }
    onChange({
      ...qualityGates,
      pre_output: [...gates, newGate],
    })
  }

  function removeGate(index: number) {
    const updated = gates.filter((_, i) => i !== index)
    setErrors((prev) => {
      const next: Record<number, string | null> = {}
      Object.keys(prev).forEach((k) => {
        const n = parseInt(k)
        if (n < index) next[n] = prev[n]
        else if (n > index) next[n - 1] = prev[n]
      })
      return next
    })
    onChange({
      ...qualityGates,
      pre_output: updated,
    })
  }

  const handleExpressionKeyUp = useCallback(
    (index: number, value: string) => {
      // Find last word-like token to match against autocomplete
      const lastToken = value.split(/\s|[><=!&|]+/).pop() ?? ''
      if (!lastToken) {
        setSuggestions([])
        setOpenPopover(null)
        return
      }
      const matched = AUTOCOMPLETE_VARIABLES.filter((v) =>
        v.token.startsWith(lastToken) && lastToken !== v.token
      )
      if (matched.length > 0) {
        setSuggestions(matched)
        setOpenPopover(index)
      } else {
        setSuggestions([])
        setOpenPopover(null)
      }
    },
    []
  )

  function insertSuggestion(index: number, gate: Gate, token: string) {
    const input = inputRefs.current[index]
    if (!input) return
    const cursorPos = input.selectionStart ?? gate.check.length
    const value = gate.check
    // Find the start of the last partial token before cursor
    const beforeCursor = value.slice(0, cursorPos)
    const lastTokenStart = Math.max(
      beforeCursor.lastIndexOf(' ') + 1,
      beforeCursor.lastIndexOf('>') + 1,
      beforeCursor.lastIndexOf('<') + 1,
      beforeCursor.lastIndexOf('=') + 1,
      beforeCursor.lastIndexOf('!') + 1,
      beforeCursor.lastIndexOf('&') + 1,
      beforeCursor.lastIndexOf('|') + 1,
      beforeCursor.lastIndexOf('{') + 1,
      0
    )
    const newCheck = value.slice(0, lastTokenStart) + token + value.slice(cursorPos)
    updateGate(index, { check: newCheck })
    setOpenPopover(null)
    setSuggestions([])
  }

  function handleExpressionBlur(index: number, check: string) {
    const error = validateExpression(check)
    setErrors((prev) => ({ ...prev, [index]: error }))
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
          Quality Gates
        </p>
        <Button
          variant="ghost"
          size="sm"
          onClick={addGate}
          className="h-6 text-xs gap-1 px-2"
        >
          <Plus className="h-3 w-3" />
          Add Gate
        </Button>
      </div>

      {gates.length === 0 ? (
        <p className="text-xs text-muted-foreground/60 py-1">No quality gates defined</p>
      ) : (
        <div className="space-y-3">
          {gates.map((gate, i) => (
            <div key={i} className="space-y-1.5 rounded-md border border-border/50 p-2">
              {/* Row 1: Name + Severity + OnFail + Delete */}
              <div className="grid grid-cols-[1fr_auto_auto_auto] gap-2 items-center">
                <Input
                  value={gate.name}
                  onChange={(e) => updateGate(i, { name: e.target.value })}
                  placeholder="gate_name"
                  className="h-7 text-xs"
                />
                <Select
                  value={gate.severity ?? 'error'}
                  onValueChange={(v) => updateGate(i, { severity: v as Severity })}
                >
                  <SelectTrigger className="h-7 text-xs w-24">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SEVERITY_OPTIONS.map((s) => (
                      <SelectItem key={s} value={s} className="text-xs">
                        <Badge variant={SEVERITY_VARIANT[s]} className="text-xs px-1 py-0">
                          {s}
                        </Badge>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select
                  value={gate.on_fail ?? 'retry'}
                  onValueChange={(v) => updateGate(i, { on_fail: v as OnFailAction })}
                >
                  <SelectTrigger className="h-7 text-xs w-24">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ON_FAIL_OPTIONS.map((opt) => (
                      <SelectItem key={opt} value={opt} className="text-xs">
                        {opt}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => removeGate(i)}
                  className="h-7 w-7 shrink-0 text-muted-foreground hover:text-destructive"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>

              {/* Row 2: Expression input with autocomplete popover */}
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">Expression</Label>
                <Popover
                  open={openPopover === i && suggestions.length > 0}
                  onOpenChange={(open) => {
                    if (!open) setOpenPopover(null)
                  }}
                >
                  <PopoverTrigger asChild>
                    <Input
                      ref={(el) => { inputRefs.current[i] = el }}
                      value={gate.check}
                      onChange={(e) => updateGate(i, { check: e.target.value })}
                      onKeyUp={(e) =>
                        handleExpressionKeyUp(i, (e.target as HTMLInputElement).value)
                      }
                      onBlur={(e) => handleExpressionBlur(i, e.target.value)}
                      placeholder="{{ output.field > 0 }}"
                      className={`h-7 text-xs font-mono ${
                        errors[i]
                          ? 'ring-2 ring-red-500 border-red-500 focus-visible:ring-red-500'
                          : ''
                      }`}
                    />
                  </PopoverTrigger>
                  <PopoverContent
                    className="w-64 p-1"
                    align="start"
                    onOpenAutoFocus={(e) => e.preventDefault()}
                  >
                    <div className="space-y-0.5">
                      {suggestions.map((s) => (
                        <button
                          key={s.token}
                          className="w-full flex items-start gap-2 px-2 py-1 rounded text-xs hover:bg-muted text-left"
                          onMouseDown={(e) => {
                            e.preventDefault()
                            insertSuggestion(i, gate, s.token)
                          }}
                        >
                          <span className="font-mono text-foreground shrink-0">
                            {s.token}
                          </span>
                          <span className="text-muted-foreground">{s.description}</span>
                        </button>
                      ))}
                    </div>
                  </PopoverContent>
                </Popover>
                {errors[i] && (
                  <div className="flex items-center gap-1 text-xs text-red-500">
                    <AlertCircle className="h-3 w-3 shrink-0" />
                    <span>{errors[i]}</span>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
