'use client'

// Advanced settings dialog shell: owns the savable state (settings, skills,
// connector/kb/logic configs), the open-transition reset, and Save. Section
// UI lives in ./settings/* — each section owns any state Save does not need
// (test-connection, KB list/ingest, QR linking). Same shell + sections
// pattern as trigger-settings-dialog.tsx.

import { useState, useEffect, useRef } from 'react'
import { GitBranch, Lock } from 'lucide-react'
import { CustomSkillSelector } from './custom-skill-selector'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { useCanvasStore } from '@/lib/canvas/store'
import { CONNECTOR_IDS } from '@/lib/plugins/packs'
import type { ConnectorConfig } from '@/lib/execution/connector-executor'
import type { KBRetrievalConfig } from '@/lib/knowledge-base/retriever'
import { DEFAULT_NODE_FAILURE_POLICY } from '@/lib/execution/node-failure-policy'
import type { LogicSpec } from '@logic-md/core'
import { CONNECTOR_META } from '@/lib/canvas/connector-meta'
import type { AdvancedSettings } from '@/lib/canvas/advanced-settings-defaults'
import { ConnectorConfigSection } from './settings/connector-config-section'
import { KBConfigSection } from './settings/kb-config-section'
import { LookAheadSection } from './settings/look-ahead-section'
import { LlmConfigSection } from './settings/llm-config-section'
import { LogicSection } from './settings/logic-section'

export const DEFAULT_CONNECTOR_CONFIG: ConnectorConfig = {
  action: '',
  auth: {},
  params: {},
}

export const DEFAULT_KB_CONFIG: KBRetrievalConfig = {
  knowledgeBaseId: '',
  topK: 5,
  similarityThreshold: 0.7,
  contextPosition: 'before',
  onFailure: DEFAULT_NODE_FAILURE_POLICY,
}

interface AdvancedSettingsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  nodeId: string
  initialSettings: AdvancedSettings
  pluginName: string | null
  pluginId: string | null
  activeCustomSkills?: string[]
  /** User's jurisdiction — filters custom skills by region */
  jurisdiction?: string | null
  /** Native connector config (GitHub, Slack, etc.) */
  initialConnectorConfig?: ConnectorConfig
  /** Knowledge Base retrieval config */
  initialKBConfig?: KBRetrievalConfig
  /** Logic configuration (LOGIC.md spec) */
  initialLogicConfig?: LogicSpec
  /**
   * When 'logic', the dialog scrolls to the Logic Configuration section on open.
   * Defaults to 'general' (no scroll — dialog opens at the top).
   */
  scrollToSection?: 'general' | 'logic'
}

export function AdvancedSettingsDialog({
  open,
  onOpenChange,
  nodeId,
  initialSettings,
  pluginName,
  pluginId,
  activeCustomSkills: initialCustomSkills,
  jurisdiction,
  initialConnectorConfig,
  initialKBConfig,
  initialLogicConfig,
  scrollToSection = 'general',
}: AdvancedSettingsDialogProps) {
  // Ref for scroll-to-logic behaviour when badge is clicked
  const logicSectionRef = useRef<HTMLElement | null>(null)
  const isKnowledgeBase = pluginId === 'knowledge-base'
  const connectorMeta = pluginId ? CONNECTOR_META[pluginId] : null
  const isConnector = !!connectorMeta
  // Connectors are pass-through (no LLM) — hide temperature, maxTokens, systemPrompt, skills
  const isConnectorNode = !!pluginId && CONNECTOR_IDS.includes(pluginId)

  const [settings, setSettings] = useState<AdvancedSettings>(initialSettings)
  const [customSkills, setCustomSkills] = useState<string[]>(initialCustomSkills ?? [])
  const [connectorConfig, setConnectorConfig] = useState<ConnectorConfig>(initialConnectorConfig ?? DEFAULT_CONNECTOR_CONFIG)
  const [kbConfig, setKbConfig] = useState<KBRetrievalConfig>(initialKBConfig ?? DEFAULT_KB_CONFIG)
  const [logicConfig, setLogicConfig] = useState<LogicSpec | undefined>(initialLogicConfig)

  // Sync local state when dialog opens. Guarded to the closed-to-open
  // transition only: logicConfig auto-commits to the node on every change,
  // which mutates initialLogicConfig while the dialog is open; re-running the
  // sync then would wipe every other unsaved field (temperature, skills,
  // connector auth) mid-edit.
  const wasOpen = useRef(false)
  useEffect(() => {
    const justOpened = open && !wasOpen.current
    wasOpen.current = open
    if (justOpened) {
      setSettings(initialSettings)
      setCustomSkills(initialCustomSkills ?? [])
      setConnectorConfig(initialConnectorConfig ?? DEFAULT_CONNECTOR_CONFIG)
      setKbConfig(initialKBConfig ?? DEFAULT_KB_CONFIG)
      setLogicConfig(initialLogicConfig)
    }
  }, [open, initialSettings, initialCustomSkills, initialConnectorConfig, initialKBConfig, initialLogicConfig])

  // Scroll to Logic Configuration section when dialog opens via badge click
  useEffect(() => {
    if (!open || scrollToSection !== 'logic') return
    // The section renders after state sync; a short rAF ensures the DOM is painted
    const id = requestAnimationFrame(() => {
      logicSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
    return () => cancelAnimationFrame(id)
  }, [open, scrollToSection])

  function patch(partial: Partial<AdvancedSettings>) {
    setSettings((s) => ({ ...s, ...partial }))
  }

  function handleSave() {
    const store = useCanvasStore.getState()

    // Save settings + custom skills + integration configs to node data
    store.updateNodeData(nodeId, {
      advancedSettings: settings,
      activeCustomSkills: customSkills,
      ...(isConnector ? { connectorConfig } : {}),
      ...(isKnowledgeBase ? { kbConfig } : {}),
      ...(!isConnectorNode && logicConfig ? { logicConfig } : {}),
    })

    // Sync look-ahead to all outgoing edges from this node
    const outgoingEdges = store.edges.filter((e) => e.source === nodeId)
    for (const edge of outgoingEdges) {
      store.updateEdgeData(edge.id, {
        filterEnabled: settings.lookAheadEnabled,
        filterInstruction: settings.lookAheadInstruction || null,
      })
    }

    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Advanced Settings</DialogTitle>
          <DialogDescription>
            Configure{' '}
            <span className="font-medium text-foreground">
              {pluginName || 'this node'}
            </span>
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          {isConnector && connectorMeta && pluginId && (
            <>
              <ConnectorConfigSection
                pluginId={pluginId}
                meta={connectorMeta}
                config={connectorConfig}
                onConfigChange={setConnectorConfig}
              />
              <hr className="border-border" />
            </>
          )}

          {isKnowledgeBase && (
            <>
              <KBConfigSection config={kbConfig} onConfigChange={setKbConfig} />
              <hr className="border-border" />
            </>
          )}

          {/* Specialist-only sections (hidden for connectors) */}
          {!isConnectorNode && (
            <>
              <LookAheadSection settings={settings} patch={patch} />
              <hr className="border-border" />

              <LlmConfigSection settings={settings} patch={patch} />
              <hr className="border-border" />

              <LogicSection
                nodeId={nodeId}
                logicConfig={logicConfig}
                onLogicConfigChange={setLogicConfig}
                isConnectorNode={isConnectorNode}
                sectionRef={logicSectionRef}
              />
              <hr className="border-border" />

              {/* ---- Custom Skills — Modifier Injection Stack ---- */}
              <section className="space-y-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Custom Skills
                </h4>
                <CustomSkillSelector
                  pluginId={pluginId}
                  activeSkillIds={customSkills}
                  onChange={setCustomSkills}
                  jurisdiction={jurisdiction}
                />
              </section>

              {/* ---- Community / Git Section (Coming Soon) ---- */}
              <section className="space-y-3 opacity-50">
                <div className="flex items-center gap-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Community
                  </h4>
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                    Coming soon
                  </span>
                </div>
                <div className="flex items-center gap-2 rounded-md border border-dashed border-border p-3">
                  <GitBranch className="size-4 text-muted-foreground" />
                  <p className="text-xs text-muted-foreground">
                    Connect Git repos or browse open community skill libraries.
                  </p>
                </div>
                <div className="flex items-center gap-2 rounded-md border border-dashed border-border p-3">
                  <Lock className="size-4 text-muted-foreground" />
                  <p className="text-xs text-muted-foreground">
                    Private skill marketplace with team sharing and access control.
                  </p>
                </div>
              </section>
            </>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleSave}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
