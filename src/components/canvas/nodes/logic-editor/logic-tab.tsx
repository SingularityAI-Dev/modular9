'use client'

import { useState, useEffect } from 'react'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { StrategySelector } from './strategy-selector'
import { ContractEditor } from './contract-editor'
import { QualityGateBuilder } from './quality-gate-builder'
import { RawYamlTab } from './raw-yaml-tab'
import { ImportExportBar } from './import-export'
import { LoadExampleDropdown } from '@/components/logic/load-example-dropdown'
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

  function updateConfig(next: Partial<LogicSpec> | LogicSpec) {
    // Support both partial updates and full config replacements (e.g. from Import)
    const updated = Object.keys(next).length > 0 && 'spec_version' in next
      ? (next as LogicSpec)
      : { ...config, ...(next as Partial<LogicSpec>) }
    setConfig(updated)
    onConfigChange(updated)
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Load example — userId is 'anonymous': the canvas is a pure client component tree
          with no SessionProvider and no prop chain from the Server Component page. The
          next-auth session is server-only. Wire a real userId when a Task 7.5 adds
          SessionProvider to the canvas layout or passes userId down from CanvasPage. */}
      <LoadExampleDropdown
        nodeId={nodeId}
        userId="anonymous"
        currentSpec={logicConfig ?? null}
        onApply={(spec) => updateConfig(spec)}
      />
      <ImportExportBar
        config={config}
        onImport={(imported) => updateConfig(imported)}
      />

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
          <ContractEditor
            contracts={config.contracts}
            onChange={(contracts) => updateConfig({ ...config, contracts })}
          />
        </TabsContent>

        <TabsContent value="gates" className="mt-3">
          <QualityGateBuilder
            qualityGates={config.quality_gates}
            onChange={(gates) => updateConfig({ ...config, quality_gates: gates })}
          />
        </TabsContent>

        <TabsContent value="yaml" className="mt-3">
          <RawYamlTab
            config={config}
            onChange={(newConfig) => updateConfig(newConfig)}
          />
        </TabsContent>
      </Tabs>
    </div>
  )
}
