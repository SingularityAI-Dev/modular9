'use client'

import { useState, useEffect, useRef } from 'react'
import { GitBranch, Lock, Plug, Plus, Loader2, CheckCircle, AlertCircle, Database, Upload, Brain } from 'lucide-react'
import { CustomSkillSelector } from './custom-skill-selector'
import { LogicTab } from './logic-editor/logic-tab'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Slider } from '@/components/ui/slider'
import { useCanvasStore } from '@/lib/canvas/store'
import { CONNECTOR_IDS } from '@/lib/plugins/packs'
import type { ConnectorConfig } from '@/lib/execution/connector-executor'
import type { KBRetrievalConfig } from '@/lib/knowledge-base/retriever'
import {
  DEFAULT_NODE_FAILURE_POLICY,
  type NodeFailurePolicy,
} from '@/lib/execution/node-failure-policy'
import type { LogicSpec } from '@logic-md/core'
import { getErrorMessage } from '@/lib/error-message'
import { CONNECTOR_META } from '@/lib/canvas/connector-meta'
import type { AdvancedSettings } from '@/lib/canvas/advanced-settings-defaults'

// ---- Types ----
// AdvancedSettings + DEFAULT_ADVANCED_SETTINGS moved to
// @/lib/canvas/advanced-settings-defaults (dependency-free module) so
// consumers that need only the defaults no longer pull this dialog in.

// ---- Connector Config ----

export const DEFAULT_CONNECTOR_CONFIG: ConnectorConfig = {
  action: '',
  auth: {},
  params: {},
}

// ---- Knowledge Base Config ----

export const DEFAULT_KB_CONFIG: KBRetrievalConfig = {
  knowledgeBaseId: '',
  topK: 5,
  similarityThreshold: 0.7,
  contextPosition: 'before',
  onFailure: DEFAULT_NODE_FAILURE_POLICY,
}



// ---- Props ----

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

// ---- WhatsApp QR Component ----
function WhatsAppQRAuth({ sessionId }: { sessionId: string }) {
  const [status, setStatus] = useState<'idle' | 'loading' | 'qr' | 'connected' | 'error'>('idle')
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null)
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (!sessionId) return
    const check = async () => {
      try {
        const res = await fetch('/api/whatsapp/session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'status', sessionId })
        })
        const data = await res.json()
        if (data.status === 'connected') {
          setStatus('connected')
          setMessage('WhatsApp connected successfully!')
        } else if (data.status === 'qr') {
          setStatus('qr')
          setQrDataUrl(data.qrDataUrl)
          setMessage('Scan QR code to link device')
        }
      } catch { /* ignore */ }
    }
    check()
    const interval = setInterval(check, 5000)
    return () => clearInterval(interval)
  }, [sessionId])

  const linkDevice = async () => {
    if (!sessionId) return
    setStatus('loading')
    setMessage('Generating QR code...')
    try {
      const res = await fetch('/api/whatsapp/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'link', sessionId })
      })
      const data = await res.json()
      if (data.status === 'qr') {
        setStatus('qr')
        setQrDataUrl(data.qrDataUrl)
        setMessage(data.message)
      } else if (data.status === 'connected') {
        setStatus('connected')
        setMessage(data.message)
      } else {
        setStatus('error')
        setMessage(data.error || data.message || 'Failed to start session')
      }
    } catch (err: unknown) {
      setStatus('error')
      setMessage(err instanceof Error ? err.message : 'Failed to connect')
    }
  }

  const disconnectDevice = async () => {
    if (!sessionId) return
    setStatus('loading')
    try {
      await fetch('/api/whatsapp/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'disconnect', sessionId, delete: true })
      })
      setStatus('idle')
      setQrDataUrl(null)
      setMessage('Session disconnected.')
    } catch { /* ignore */ }
  }

  if (!sessionId) return null

  return (
    <div className="space-y-3 rounded-md border border-border p-3 mt-4">
      <div className="flex items-center justify-between">
        <Label className="text-sm font-semibold flex items-center gap-1.5">
          <Plug className="size-4 text-[#25D366]" /> Personal Account Linking
        </Label>
        {status === 'connected' ? (
          <Button size="sm" variant="destructive" onClick={disconnectDevice} className="h-7 text-xs">
            Disconnect
          </Button>
        ) : (
          <Button size="sm" variant="outline" onClick={linkDevice} disabled={status === 'loading'} className="h-7 text-xs">
            {status === 'loading' ? <Loader2 className="size-3 animate-spin mr-1" /> : 'Link Device'}
          </Button>
        )}
      </div>
      
      {status === 'qr' && qrDataUrl && (
        <div className="flex flex-col items-center justify-center p-4 bg-white rounded-md border border-border">
          {/* Plain img is intentional: qrDataUrl is a data: URL, next/image adds nothing */}
          <img src={qrDataUrl} alt="WhatsApp QR Code" className="w-48 h-48" />
          <p className="text-xs text-center mt-3 text-slate-800 font-medium">{message}</p>
          <p className="text-[10px] text-center mt-1 text-slate-500">Open WhatsApp &gt; Linked Devices &gt; Link a Device</p>
        </div>
      )}
      
      {status === 'connected' && (
        <div className="flex items-center gap-2 p-3 bg-green-500/10 text-green-500 rounded-md border border-green-500/20 text-xs">
          <CheckCircle className="size-4 shrink-0" />
          <span className="font-medium">Device Linked Successfully</span>
        </div>
      )}

      {status === 'error' && (
        <div className="flex items-center gap-2 p-3 bg-red-500/10 text-red-500 rounded-md border border-red-500/20 text-xs">
          <AlertCircle className="size-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}
    </div>
  )
}

// ---- Component ----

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
  const [testStatus, setTestStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle')
  const [testMessage, setTestMessage] = useState('')

  // Knowledge Base state
  const [knowledgeBases, setKnowledgeBases] = useState<Array<{ id: string; name: string; chunkCount: number }>>([])
  const [kbLoading, setKbLoading] = useState(false)
  const [newKbName, setNewKbName] = useState('')
  const [ingestFile, setIngestFile] = useState<File | null>(null)
  const [ingestStatus, setIngestStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle')
  const [ingestMessage, setIngestMessage] = useState('')

  // Derived: currently selected action's metadata
  const selectedAction = connectorMeta?.actions.find((a) => a.value === connectorConfig.action) ?? null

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
      setTestStatus('idle')
      setTestMessage('')
      setIngestStatus('idle')
      setIngestMessage('')
      setIngestFile(null)
      setNewKbName('')

      // Fetch knowledge bases when KB node opens
      if (pluginId === 'knowledge-base') {
        fetchKnowledgeBases()
      }

      // WhatsApp: auto-default to dedicated mode with a session ID so QR shows immediately
      if (pluginId === 'whatsapp') {
        const existing = initialConnectorConfig ?? DEFAULT_CONNECTOR_CONFIG
        if (!existing.auth.number_type) {
          setConnectorConfig((c) => ({
            ...c,
            auth: {
              ...c.auth,
              number_type: 'dedicated',
              session_id: c.auth.session_id || `session-${Date.now()}`,
            },
          }))
        }
      }
    }
  }, [open, initialSettings, initialCustomSkills, initialConnectorConfig, initialKBConfig, initialLogicConfig, pluginId])

  // Scroll to Logic Configuration section when dialog opens via badge click
  useEffect(() => {
    if (!open || scrollToSection !== 'logic') return
    // The section renders after state sync; a short rAF ensures the DOM is painted
    const id = requestAnimationFrame(() => {
      logicSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
    return () => cancelAnimationFrame(id)
  }, [open, scrollToSection])

  async function fetchKnowledgeBases() {
    setKbLoading(true)
    try {
      const res = await fetch('/api/knowledge-bases')
      const data = await res.json()
      setKnowledgeBases(data.bases ?? [])
    } catch {
      setKnowledgeBases([])
    } finally {
      setKbLoading(false)
    }
  }

  async function handleCreateKB() {
    if (!newKbName.trim()) return
    try {
      const res = await fetch('/api/knowledge-bases', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newKbName.trim() }),
      })
      const data = await res.json()
      if (data.knowledgeBase) {
        setKnowledgeBases((prev) => [...prev, data.knowledgeBase])
        setKbConfig((c) => ({ ...c, knowledgeBaseId: data.knowledgeBase.id }))
        setNewKbName('')
      }
    } catch {
      // Non-fatal
    }
  }

  async function handleIngest() {
    if (!ingestFile || !kbConfig.knowledgeBaseId) return
    setIngestStatus('loading')
    setIngestMessage('')
    try {
      const formData = new FormData()
      formData.append('file', ingestFile)
      const res = await fetch(`/api/knowledge-bases/${kbConfig.knowledgeBaseId}/documents`, {
        method: 'POST',
        body: formData,
      })
      const data = await res.json()
      if (res.ok) {
        setIngestStatus('success')
        setIngestMessage(`File queued for ingestion (id: ${data.documentId})`)
        setIngestFile(null)
        fetchKnowledgeBases() // refresh counts
      } else {
        setIngestStatus('error')
        setIngestMessage(data.error ?? 'Ingestion failed')
      }
    } catch (err) {
      setIngestStatus('error')
      setIngestMessage(getErrorMessage(err) || 'Ingestion failed')
    }
  }

  function patch(partial: Partial<AdvancedSettings>) {
    setSettings((s) => ({ ...s, ...partial }))
  }

  async function handleTestConnector() {
    if (!pluginId) return
    setTestStatus('loading')
    setTestMessage('')
    try {
      const res = await fetch('/api/connectors/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pluginId, auth: connectorConfig.auth }),
      })
      const data = await res.json()
      setTestStatus(data.ok ? 'success' : 'error')
      setTestMessage(data.message || (data.ok ? 'Connected' : 'Failed'))
    } catch (err) {
      setTestStatus('error')
      setTestMessage(getErrorMessage(err) || 'Test failed')
    }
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
          {/* ---- Connector Config Section (shown for native connectors) ---- */}
          {isConnector && connectorMeta && (
            <>
              <section className="space-y-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Plug className="size-3" style={{ color: connectorMeta.color }} />
                  {connectorMeta.label} Connector
                </h4>

                {/* Auth Fields */}
                {connectorMeta.authFields.map((field) => {
                  // WhatsApp number_type: render as toggle buttons
                  if (pluginId === 'whatsapp' && field.key === 'number_type') {
                    const numType = connectorConfig.auth.number_type || 'dedicated'
                    return (
                      <div key={field.key} className="space-y-2">
                        <Label className="text-sm">{field.label}</Label>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              const sessionId = connectorConfig.auth.session_id || `session-${Date.now()}`
                              setConnectorConfig((c) => ({
                                ...c,
                                auth: { ...c.auth, number_type: 'personal', session_id: sessionId },
                              }))
                            }}
                            className={`flex-1 px-3 py-1.5 rounded-md text-xs font-medium border transition-colors ${
                              numType === 'personal'
                                ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400'
                                : 'border-border text-muted-foreground hover:text-foreground'
                            }`}
                          >
                            📱 Personal Number
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const sessionId = connectorConfig.auth.session_id || `session-${Date.now()}`
                              setConnectorConfig((c) => ({
                                ...c,
                                auth: { ...c.auth, number_type: 'dedicated', session_id: sessionId },
                              }))
                            }}
                            className={`flex-1 px-3 py-1.5 rounded-md text-xs font-medium border transition-colors ${
                              numType === 'dedicated'
                                ? 'bg-blue-500/20 border-blue-500 text-blue-400'
                                : 'border-border text-muted-foreground hover:text-foreground'
                            }`}
                          >
                            📲 Dedicated Number
                          </button>
                        </div>
                        {numType === 'personal' && (
                          <p className="text-[10px] text-amber-400/80 leading-tight">
                            ⚠️ You can&apos;t message yourself on your own number. Install WhatsApp Business on your phone alongside WhatsApp to get a second number on the same device, or use a separate SIM/eSIM.
                          </p>
                        )}
                        {numType === 'dedicated' && (
                          <p className="text-[10px] text-emerald-400/60 leading-tight">
                            ✓ Recommended — use a second number so you can message the agent from your personal WhatsApp.
                          </p>
                        )}
                      </div>
                    )
                  }

                  // WhatsApp session_id: hide the raw field (it's auto-managed)
                  if (pluginId === 'whatsapp' && field.key === 'session_id') return null

                  return (
                    <div key={field.key} className="space-y-1.5">
                      <Label className="text-sm">{field.label}</Label>
                      {field.type === 'textarea' ? (
                        <Textarea
                          value={connectorConfig.auth[field.key] ?? ''}
                          onChange={(e) =>
                            setConnectorConfig((c) => ({
                              ...c,
                              auth: { ...c.auth, [field.key]: e.target.value },
                            }))
                          }
                          placeholder={field.placeholder}
                          className="min-h-[80px] text-xs font-mono resize-y"
                          rows={4}
                        />
                      ) : (
                        <Input
                          type={field.type}
                          value={connectorConfig.auth[field.key] ?? ''}
                          onChange={(e) =>
                            setConnectorConfig((c) => ({
                              ...c,
                              auth: { ...c.auth, [field.key]: e.target.value },
                            }))
                          }
                          placeholder={field.placeholder}
                          className="h-8 text-xs font-mono"
                        />
                      )}
                    </div>
                  )
                })}

                {/* WhatsApp QR Auth — both modes use Baileys QR */}
                {pluginId === 'whatsapp' && connectorConfig.auth.session_id && (
                  <WhatsAppQRAuth sessionId={connectorConfig.auth.session_id} />
                )}

                {/* Action Selector */}
                <div className="space-y-1.5">
                  <Label className="text-sm">Action</Label>
                  <Select
                    value={connectorConfig.action || undefined}
                    onValueChange={(action) =>
                      setConnectorConfig((c) => ({ ...c, action, params: {} }))
                    }
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder="Select action…" />
                    </SelectTrigger>
                    <SelectContent>
                      {connectorMeta.actions.map((a) => (
                        <SelectItem key={a.value} value={a.value} className="text-xs">
                          {a.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Dynamic Params for selected action */}
                {selectedAction && selectedAction.params.map((param) => (
                  <div key={param.key} className="space-y-1.5">
                    <Label className="text-sm">{param.label}</Label>
                    <Input
                      value={connectorConfig.params[param.key] ?? ''}
                      onChange={(e) =>
                        setConnectorConfig((c) => ({
                          ...c,
                          params: { ...c.params, [param.key]: e.target.value },
                        }))
                      }
                      placeholder={param.placeholder}
                      className="h-8 text-xs"
                    />
                  </div>
                ))}

                <p className="text-[10px] text-muted-foreground">
                  Upstream node output is automatically used as the content/body field.
                </p>

                {/* Test Connection Button */}
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleTestConnector}
                    disabled={Object.values(connectorConfig.auth).every((v) => !v) || testStatus === 'loading'}
                    className="text-xs"
                  >
                    {testStatus === 'loading' ? (
                      <Loader2 className="size-3 animate-spin mr-1" />
                    ) : (
                      <Plug className="size-3 mr-1" style={{ color: connectorMeta.color }} />
                    )}
                    Test Connection
                  </Button>
                  {testStatus === 'success' && (
                    <span className="flex items-center gap-1 text-xs text-green-400">
                      <CheckCircle className="size-3" /> {testMessage}
                    </span>
                  )}
                  {testStatus === 'error' && (
                    <span className="flex items-center gap-1 text-xs text-red-400">
                      <AlertCircle className="size-3" /> {testMessage}
                    </span>
                  )}
                </div>
              </section>

              <hr className="border-border" />
            </>
          )}

          {/* ---- Knowledge Base Config Section ---- */}
          {isKnowledgeBase && (
            <>
              <section className="space-y-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Database className="size-3 text-cyan-400" />
                  Knowledge Base
                </h4>

                {/* KB Selector */}
                <div className="space-y-1.5">
                  <Label className="text-sm">Select Knowledge Base</Label>
                  {kbLoading ? (
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <Loader2 className="size-3 animate-spin" /> Loading...
                    </div>
                  ) : (
                    <Select
                      value={kbConfig.knowledgeBaseId || undefined}
                      onValueChange={(id) => setKbConfig((c) => ({ ...c, knowledgeBaseId: id }))}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue placeholder="Select a knowledge base..." />
                      </SelectTrigger>
                      <SelectContent>
                        {knowledgeBases.map((kb) => (
                          <SelectItem key={kb.id} value={kb.id} className="text-xs">
                            {kb.name} ({kb.chunkCount} chunks)
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>

                {/* Create New KB */}
                <div className="flex gap-1.5">
                  <Input
                    value={newKbName}
                    onChange={(e) => setNewKbName(e.target.value)}
                    placeholder="New knowledge base name"
                    className="h-8 text-xs flex-1"
                    onKeyDown={(e) => e.key === 'Enter' && handleCreateKB()}
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleCreateKB}
                    disabled={!newKbName.trim()}
                    className="text-xs shrink-0"
                  >
                    <Plus className="size-3 mr-1" /> Create
                  </Button>
                </div>

                {/* Ingest Documents */}
                {kbConfig.knowledgeBaseId && (
                  <div className="space-y-2 rounded-md border border-border p-3">
                    <Label className="text-sm flex items-center gap-1.5">
                      <Upload className="size-3" /> Ingest Document
                    </Label>
                    <input
                      type="file"
                      accept=".pdf,.txt,.md,.mdx,.csv,.json,.log,.yml,.yaml,.xml,.html"
                      onChange={(e) => setIngestFile(e.target.files?.[0] ?? null)}
                      className="text-xs file:mr-2 file:py-1 file:px-3 file:rounded-md file:border-0 file:text-xs file:bg-muted file:text-muted-foreground"
                    />
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={handleIngest}
                        disabled={!ingestFile || ingestStatus === 'loading'}
                        className="text-xs"
                      >
                        {ingestStatus === 'loading' ? (
                          <Loader2 className="size-3 animate-spin mr-1" />
                        ) : (
                          <Upload className="size-3 mr-1" />
                        )}
                        Upload & Embed
                      </Button>
                      {ingestStatus === 'success' && (
                        <span className="flex items-center gap-1 text-xs text-green-400">
                          <CheckCircle className="size-3" /> {ingestMessage}
                        </span>
                      )}
                      {ingestStatus === 'error' && (
                        <span className="flex items-center gap-1 text-xs text-red-400">
                          <AlertCircle className="size-3" /> {ingestMessage}
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {/* Retrieval Settings */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-sm">Top-K Chunks</Label>
                    <span className="text-xs tabular-nums text-muted-foreground">{kbConfig.topK}</span>
                  </div>
                  <Slider
                    value={[kbConfig.topK]}
                    onValueChange={([v]) => setKbConfig((c) => ({ ...c, topK: v }))}
                    min={1}
                    max={10}
                    step={1}
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-sm">Similarity Threshold</Label>
                    <span className="text-xs tabular-nums text-muted-foreground">
                      {kbConfig.similarityThreshold.toFixed(2)}
                    </span>
                  </div>
                  <Slider
                    value={[kbConfig.similarityThreshold]}
                    onValueChange={([v]) => setKbConfig((c) => ({ ...c, similarityThreshold: v }))}
                    min={0}
                    max={1}
                    step={0.05}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-sm">Context Position</Label>
                  <Select
                    value={kbConfig.contextPosition}
                    onValueChange={(v) => setKbConfig((c) => ({ ...c, contextPosition: v as 'before' | 'after' | 'replace' }))}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="before" className="text-xs">Before input (prepend)</SelectItem>
                      <SelectItem value="after" className="text-xs">After input (append)</SelectItem>
                      <SelectItem value="replace" className="text-xs">Replace input</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-sm">On Retrieval Failure</Label>
                  <Select
                    value={kbConfig.onFailure ?? DEFAULT_NODE_FAILURE_POLICY}
                    onValueChange={(v) =>
                      setKbConfig((c) => ({ ...c, onFailure: v as NodeFailurePolicy }))
                    }
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="halt" className="text-xs">Stop the run (default)</SelectItem>
                      <SelectItem value="continue" className="text-xs">Continue without context</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-[11px] leading-snug text-muted-foreground">
                    {(kbConfig.onFailure ?? DEFAULT_NODE_FAILURE_POLICY) === 'halt'
                      ? 'A retrieval failure stops the run and is attributed to this node, matching connector behaviour.'
                      : 'Downstream specialists will run with no retrieved context, so the run can finish with ungrounded output.'}
                  </p>
                </div>
              </section>

              <hr className="border-border" />
            </>
          )}

          {/* ---- Specialist-only sections (hidden for connectors) ---- */}
          {!isConnectorNode && (
            <>
              {/* ---- Look-Ahead Section ---- */}
              <section className="space-y-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Look-Ahead Filter
                </h4>
                <div className="flex items-center justify-between">
                  <Label htmlFor="lookahead-toggle" className="text-sm">
                    Enable outgoing look-ahead
                  </Label>
                  <Switch
                    id="lookahead-toggle"
                    size="sm"
                    checked={settings.lookAheadEnabled}
                    onCheckedChange={(checked) =>
                      patch({ lookAheadEnabled: checked === true })
                    }
                  />
                </div>
                {settings.lookAheadEnabled && (
                  <div className="space-y-1.5">
                    <Label className="text-xs text-muted-foreground">
                      Filter instruction
                    </Label>
                    <Textarea
                      value={settings.lookAheadInstruction}
                      onChange={(e) =>
                        patch({ lookAheadInstruction: e.target.value })
                      }
                      placeholder="e.g., Extract only email addresses and names"
                      className="min-h-[60px] text-xs resize-y"
                      rows={3}
                    />
                  </div>
                )}
              </section>

              <hr className="border-border" />

              {/* ---- LLM Configuration Section ---- */}
              <section className="space-y-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  LLM Configuration
                </h4>

                {/* Temperature */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-sm">Temperature</Label>
                    <span className="text-xs tabular-nums text-muted-foreground">
                      {settings.temperature.toFixed(2)}
                    </span>
                  </div>
                  <Slider
                    value={[settings.temperature]}
                    onValueChange={([v]) => patch({ temperature: v })}
                    min={0}
                    max={2}
                    step={0.05}
                  />
                </div>

                {/* Max Tokens */}
                <div className="space-y-1.5">
                  <Label className="text-sm">Max Tokens</Label>
                  <Input
                    type="number"
                    value={settings.maxTokens}
                    onChange={(e) =>
                      patch({
                        maxTokens: Math.max(1, parseInt(e.target.value) || 1),
                      })
                    }
                    min={1}
                    max={128000}
                    className="h-8 text-xs"
                  />
                </div>

                {/* System Prompt */}
                <div className="space-y-1.5">
                  <Label className="text-sm">System Prompt</Label>
                  <Textarea
                    value={settings.systemPrompt}
                    onChange={(e) => patch({ systemPrompt: e.target.value })}
                    placeholder="Optional system prompt override for this node..."
                    className="min-h-[60px] text-xs resize-y"
                    rows={3}
                  />
                </div>
              </section>

              <hr className="border-border" />

              {/* ---- Logic Configuration Section ---- */}
              <section ref={logicSectionRef} className="space-y-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Brain className="size-3 text-violet-400" />
                  Logic Configuration
                </h4>
                <LogicTab
                  nodeId={nodeId}
                  logicConfig={logicConfig}
                  onConfigChange={(cfg) => {
                    setLogicConfig(cfg)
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
