'use client'

import { useState, useEffect } from 'react'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { StrategySelector } from './strategy-selector'
import type { LogicEditorProps } from './types'
import type { LogicSpec } from '@logic-md/core'

export function LogicTab({ nodeId, logicConfig, onConfigChange }: LogicEditorProps) {
  const defaultConfig: LogicSpec = {
    spec_version: '1.0',
    name: logicConfig?.name || `node-${nodeId}-logic`,
  }

  const [config, setConfig] = useState<LogicSpec>(logicConfig ?? defaultConfig)

  // Sync when external logicConfig changes (e.g. dialog re-open)
  useEffect(() => {
    if (logicConfig) {
      setConfig(logicConfig)
    } else {
      setConfig({ spec_version: '1.0', name: `node-${nodeId}-logic` })
    }
  }, [logicConfig, nodeId])

  function updateConfig(partial: Partial<LogicSpec>) {
    const updated = { ...config, ...partial }
    setConfig(updated)
    onConfigChange(updated)
  }

  return (
    <Tabs defaultValue="strategy" className="w-full">
      <TabsList className="w-full grid grid-cols-4 h-8">
        <TabsTrigger value="strategy" className="text-xs">Strategy</TabsTrigger>
        <TabsTrigger value="contracts" className="text-xs">Contracts</TabsTrigger>
        <TabsTrigger value="gates" className="text-xs">Gates</TabsTrigger>
        <TabsTrigger value="yaml" className="text-xs">Raw YAML</TabsTrigger>
      </TabsList>

      <TabsContent value="strategy" className="mt-3">
        <StrategySelector
          reasoning={config.reasoning}
          onChange={(reasoning) => updateConfig({ reasoning })}
        />
      </TabsContent>

      <TabsContent value="contracts" className="mt-3">
        <p className="text-xs text-muted-foreground py-2">
          Contract editor — coming in Plan 02
        </p>
      </TabsContent>

      <TabsContent value="gates" className="mt-3">
        <p className="text-xs text-muted-foreground py-2">
          Quality gate builder — coming in Plan 02
        </p>
      </TabsContent>

      <TabsContent value="yaml" className="mt-3">
        <p className="text-xs text-muted-foreground py-2">
          YAML view — coming in Plan 03
        </p>
      </TabsContent>
    </Tabs>
  )
}
