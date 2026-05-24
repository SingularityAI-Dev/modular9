/**
 * Shared canvas node data types.
 *
 * Extracted from specialist-node.tsx to break the circular dependency
 * introduced in Task 6 (LogicMD visibility surface): use-logic-execution-state.ts
 * needs SpecialistNodeData, and specialist-node.tsx needs use-logic-execution-state.ts.
 */

import type { LogicSpec } from '@logic-md/core'
import type { AdvancedSettings } from '@/components/canvas/nodes/advanced-settings-dialog'
import type { ConnectorConfig } from '@/lib/execution/connector-executor'
import type { KBRetrievalConfig } from '@/lib/knowledge-base/retriever'

export interface SpecialistNodeData {
  pluginId: string | null
  pluginName: string | null
  pluginColor: string
  pluginIcon: string
  skills: string[]         // available skill names for the selected plugin
  selectedSkill: string | null
  selectedModel: string | null
  status: 'idle' | 'pending' | 'running' | 'complete' | 'error'
  customPayload: string | null
  advancedSettings: AdvancedSettings
  /** Ordered list of active custom skill IDs — injection order into prompt */
  activeCustomSkills?: string[]
  /** Native connector config — only used for connector plugins */
  connectorConfig?: ConnectorConfig
  /** Knowledge Base retrieval config — only used when pluginId is 'knowledge-base' */
  kbConfig?: KBRetrievalConfig
  /** Per-node LOGIC.md override — written by the visual editor (Phase 10), read by middleware (Phase 8 Plan 02) */
  logicConfig?: LogicSpec
  /** Phase 32: Pinned output — when set, the worker skips LLM and uses this value */
  pinnedOutput?: string | null
}
