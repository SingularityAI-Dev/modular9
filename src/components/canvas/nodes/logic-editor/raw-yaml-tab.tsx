'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { stringify, parse as yamlParse } from 'yaml'
import type { LogicSpec, ValidationError } from '@logic-md/core'
import { Textarea } from '@/components/ui/textarea'
import { AlertCircle, CheckCircle2 } from 'lucide-react'

const VALID_STRATEGIES = ['cot', 'react', 'tot', 'got', 'plan-execute', 'custom'] as const

function validateClientSide(obj: unknown): ValidationError[] {
  const errors: ValidationError[] = []

  if (typeof obj !== 'object' || obj === null) {
    return [{ message: 'Config must be an object', path: '' }]
  }

  const spec = obj as Record<string, unknown>

  // Check spec_version
  if (spec.spec_version !== '1.0') {
    errors.push({ message: 'spec_version must be "1.0"', path: '/spec_version' })
  }

  // Check name
  if (typeof spec.name !== 'string' || spec.name.trim() === '') {
    errors.push({ message: 'name must be a non-empty string', path: '/name' })
  }

  // Check reasoning.strategy if present
  if (spec.reasoning !== undefined) {
    if (typeof spec.reasoning !== 'object' || spec.reasoning === null) {
      errors.push({ message: 'reasoning must be an object', path: '/reasoning' })
    } else {
      const reasoning = spec.reasoning as Record<string, unknown>
      if (
        reasoning.strategy !== undefined &&
        !VALID_STRATEGIES.includes(reasoning.strategy as (typeof VALID_STRATEGIES)[number])
      ) {
        errors.push({
          message: `reasoning.strategy must be one of: ${VALID_STRATEGIES.join(', ')}`,
          path: '/reasoning/strategy',
        })
      }
    }
  }

  // Check contracts.inputs and contracts.outputs if present
  if (spec.contracts !== undefined) {
    if (typeof spec.contracts !== 'object' || spec.contracts === null) {
      errors.push({ message: 'contracts must be an object', path: '/contracts' })
    } else {
      const contracts = spec.contracts as Record<string, unknown>
      if (contracts.inputs !== undefined && !Array.isArray(contracts.inputs)) {
        errors.push({ message: 'contracts.inputs must be an array', path: '/contracts/inputs' })
      }
      if (contracts.outputs !== undefined && !Array.isArray(contracts.outputs)) {
        errors.push({ message: 'contracts.outputs must be an array', path: '/contracts/outputs' })
      }
    }
  }

  // Check quality_gates.pre_output entries if present
  if (spec.quality_gates !== undefined) {
    if (typeof spec.quality_gates !== 'object' || spec.quality_gates === null) {
      errors.push({ message: 'quality_gates must be an object', path: '/quality_gates' })
    } else {
      const qg = spec.quality_gates as Record<string, unknown>
      if (qg.pre_output !== undefined) {
        if (!Array.isArray(qg.pre_output)) {
          errors.push({
            message: 'quality_gates.pre_output must be an array',
            path: '/quality_gates/pre_output',
          })
        } else {
          qg.pre_output.forEach((entry: unknown, i: number) => {
            if (typeof entry !== 'object' || entry === null) {
              errors.push({
                message: `quality_gates.pre_output[${i}] must be an object`,
                path: `/quality_gates/pre_output/${i}`,
              })
              return
            }
            const gate = entry as Record<string, unknown>
            if (typeof gate.name !== 'string' || gate.name.trim() === '') {
              errors.push({
                message: `quality_gates.pre_output[${i}].name must be a non-empty string`,
                path: `/quality_gates/pre_output/${i}/name`,
              })
            }
            if (typeof gate.check !== 'string' || gate.check.trim() === '') {
              errors.push({
                message: `quality_gates.pre_output[${i}].check must be a non-empty string`,
                path: `/quality_gates/pre_output/${i}/check`,
              })
            }
          })
        }
      }
    }
  }

  return errors
}

export function RawYamlTab({
  config,
  onChange,
}: {
  config: LogicSpec
  onChange: (config: LogicSpec) => void
}) {
  const [yamlText, setYamlText] = useState(() => stringify(config, { lineWidth: 120 }))
  const [errors, setErrors] = useState<ValidationError[]>([])
  const [isValid, setIsValid] = useState(true)

  // Ref to track if the update came from outside (external config change)
  const externalUpdateRef = useRef(false)

  // Sync when config changes externally
  useEffect(() => {
    externalUpdateRef.current = true
    setYamlText(stringify(config, { lineWidth: 120 }))
  }, [config])

  const handleChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
    externalUpdateRef.current = false
    setYamlText(e.target.value)
  }, [])

  const handleBlur = useCallback(() => {
    if (externalUpdateRef.current) return

    let parsed: unknown
    try {
      parsed = yamlParse(yamlText)
    } catch (err) {
      const parseError = err as Error
      setErrors([{ message: parseError.message, path: '' }])
      setIsValid(false)
      return
    }

    const validationErrors = validateClientSide(parsed)
    if (validationErrors.length > 0) {
      setErrors(validationErrors)
      setIsValid(false)
      return
    }

    setErrors([])
    setIsValid(true)
    onChange(parsed as LogicSpec)
  }, [yamlText, onChange])

  return (
    <div className="flex flex-col gap-2">
      <Textarea
        className="font-mono text-xs bg-muted/50 resize-none"
        rows={20}
        spellCheck={false}
        value={yamlText}
        onChange={handleChange}
        onBlur={handleBlur}
        aria-label="Raw YAML configuration"
      />

      {/* Validation status bar */}
      <div className="flex flex-col gap-1">
        {isValid && errors.length === 0 ? (
          <div className="flex items-center gap-1.5 text-xs text-green-400">
            <CheckCircle2 className="size-3.5 shrink-0" />
            <span>Valid LOGIC.md configuration</span>
          </div>
        ) : (
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-1.5 text-xs text-destructive">
              <AlertCircle className="size-3.5 shrink-0" />
              <span>
                {errors.length} validation {errors.length === 1 ? 'error' : 'errors'}
              </span>
            </div>
            <div className="max-h-24 overflow-y-auto flex flex-col gap-0.5 pl-5">
              {errors.map((err, i) => (
                <div key={i} className="text-xs text-destructive">
                  {err.path ? (
                    <span className="font-mono opacity-70">{err.path}: </span>
                  ) : null}
                  {err.message}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
