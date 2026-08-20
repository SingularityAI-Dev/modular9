'use client'

// LOGIC.md configuration section. logicConfig auto-commits to the canvas
// store on every change (unlike the other sections) so the on-node badge
// stays in sync and Cancel does not discard loaded examples — see memory
// project_settings_dialog_save_model.

import type { RefObject } from 'react'
import { Brain } from 'lucide-react'
import type { LogicSpec } from '@logic-md/core'
import { LogicTab } from '../logic-editor/logic-tab'
import { useCanvasStore } from '@/lib/canvas/store'

interface LogicSectionProps {
  nodeId: string
  logicConfig: LogicSpec | undefined
  onLogicConfigChange: (cfg: LogicSpec | undefined) => void
  /** Connector nodes never persist logicConfig. */
  isConnectorNode: boolean
  sectionRef: RefObject<HTMLElement | null>
}

export function LogicSection({ nodeId, logicConfig, onLogicConfigChange, isConnectorNode, sectionRef }: LogicSectionProps) {
  return (
    <section ref={sectionRef} className="space-y-3">
      <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
        <Brain className="size-3 text-violet-400" />
        Logic Configuration
      </h4>
      <LogicTab
        nodeId={nodeId}
        logicConfig={logicConfig}
        onConfigChange={(cfg) => {
          onLogicConfigChange(cfg)
          // Auto-commit logicConfig to the store so the node badge
          // reflects edits immediately and Cancel/close-without-Save
          // does not discard loaded examples. Other fields (settings,
          // skills, connector/kb) still require Save.
          if (!isConnectorNode) {
            useCanvasStore.getState().updateNodeData(nodeId, { logicConfig: cfg })
          }
        }}
      />
    </section>
  )
}
