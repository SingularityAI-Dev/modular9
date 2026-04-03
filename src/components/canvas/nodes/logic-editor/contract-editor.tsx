'use client'

import type { ContractField, Contracts } from '@logic-md/core'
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
import { Switch } from '@/components/ui/switch'
import { Plus, Trash2 } from 'lucide-react'

const CONTRACT_TYPES = ['string', 'number', 'boolean', 'object', 'array'] as const

type ContractDirection = 'inputs' | 'outputs'

interface ContractEditorProps {
  contracts?: Contracts
  onChange: (contracts: Contracts) => void
}

export function ContractEditor({ contracts, onChange }: ContractEditorProps) {
  const inputs: ContractField[] = contracts?.inputs ?? []
  const outputs: ContractField[] = contracts?.outputs ?? []

  function updateField(
    direction: ContractDirection,
    index: number,
    partial: Partial<ContractField>
  ) {
    const current = direction === 'inputs' ? inputs : outputs
    const updated = current.map((f, i) => (i === index ? { ...f, ...partial } : f))
    onChange({
      ...contracts,
      [direction]: updated,
    })
  }

  function addField(direction: ContractDirection) {
    const current = direction === 'inputs' ? inputs : outputs
    const newField: ContractField = {
      name: '',
      type: 'string',
      required: false,
      description: '',
    }
    onChange({
      ...contracts,
      [direction]: [...current, newField],
    })
  }

  function removeField(direction: ContractDirection, index: number) {
    const current = direction === 'inputs' ? inputs : outputs
    const updated = current.filter((_, i) => i !== index)
    onChange({
      ...contracts,
      [direction]: updated,
    })
  }

  function renderFieldList(direction: ContractDirection, fields: ContractField[]) {
    return (
      <div className="space-y-2">
        {fields.map((field, i) => (
          <div
            key={i}
            className="grid grid-cols-[1fr_auto_auto_1fr_auto] gap-2 items-center"
          >
            <Input
              value={field.name}
              onChange={(e) => updateField(direction, i, { name: e.target.value })}
              placeholder="field_name"
              className="h-7 text-xs"
            />
            <Select
              value={field.type}
              onValueChange={(value) => updateField(direction, i, { type: value })}
            >
              <SelectTrigger className="h-7 text-xs w-24">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CONTRACT_TYPES.map((t) => (
                  <SelectItem key={t} value={t} className="text-xs">
                    {t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="flex items-center gap-1">
              <Switch
                id={`required-${direction}-${i}`}
                checked={field.required === true}
                onCheckedChange={(checked) =>
                  updateField(direction, i, { required: checked })
                }
                className="scale-75"
              />
              <Label
                htmlFor={`required-${direction}-${i}`}
                className="text-xs text-muted-foreground whitespace-nowrap"
              >
                Req
              </Label>
            </div>
            <Input
              value={field.description ?? ''}
              onChange={(e) => updateField(direction, i, { description: e.target.value })}
              placeholder="Field description"
              className="h-7 text-xs"
            />
            <Button
              variant="ghost"
              size="icon"
              onClick={() => removeField(direction, i)}
              className="h-7 w-7 shrink-0 text-muted-foreground hover:text-destructive"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Inputs section */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
            Input Fields
          </p>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => addField('inputs')}
            className="h-6 text-xs gap-1 px-2"
          >
            <Plus className="h-3 w-3" />
            Add Input
          </Button>
        </div>
        {inputs.length === 0 ? (
          <p className="text-xs text-muted-foreground/60 py-1">
            No input fields defined
          </p>
        ) : (
          renderFieldList('inputs', inputs)
        )}
      </div>

      {/* Outputs section */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
            Output Fields
          </p>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => addField('outputs')}
            className="h-6 text-xs gap-1 px-2"
          >
            <Plus className="h-3 w-3" />
            Add Output
          </Button>
        </div>
        {outputs.length === 0 ? (
          <p className="text-xs text-muted-foreground/60 py-1">
            No output fields defined
          </p>
        ) : (
          renderFieldList('outputs', outputs)
        )}
      </div>
    </div>
  )
}
