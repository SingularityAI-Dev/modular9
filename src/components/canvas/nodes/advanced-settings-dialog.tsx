'use client'

import { useState, useEffect } from 'react'
import { GitBranch, Lock, Zap, Plug, Plus, Trash2, Loader2, CheckCircle, AlertCircle, Database, Upload } from 'lucide-react'
import { CustomSkillSelector } from './custom-skill-selector'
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

// ---- Types ----

export interface AdvancedSettings {
  // Look-Ahead
  lookAheadEnabled: boolean
  lookAheadInstruction: string
  // LLM Config
  temperature: number
  maxTokens: number
  systemPrompt: string
}

export const DEFAULT_ADVANCED_SETTINGS: AdvancedSettings = {
  lookAheadEnabled: false,
  lookAheadInstruction: '',
  temperature: 0.7,
  maxTokens: 4096,
  systemPrompt: '',
}

// ---- Zapier Config ----

export interface ZapierConfig {
  webhookUrl: string
  httpMethod: 'POST' | 'GET'
  includeFullContext: boolean
  customHeaders: Record<string, string>
  timeoutSeconds: number
}

export const DEFAULT_ZAPIER_CONFIG: ZapierConfig = {
  webhookUrl: '',
  httpMethod: 'POST',
  includeFullContext: false,
  customHeaders: {},
  timeoutSeconds: 30,
}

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
}

const CONNECTOR_PLUGINS = ['github', 'slack', 'notion', 'hubspot', 'zendesk', 'google-drive'] as const

interface ConnectorMeta {
  label: string
  color: string
  authFields: { key: string; label: string; type: 'text' | 'password' | 'textarea'; placeholder: string }[]
  actions: { value: string; label: string; params: { key: string; label: string; placeholder: string }[] }[]
}

export const CONNECTOR_META: Record<string, ConnectorMeta> = {
  github: {
    label: 'GitHub',
    color: '#333',
    authFields: [
      { key: 'token', label: 'Personal Access Token', type: 'password', placeholder: 'ghp_...' },
    ],
    actions: [
      { value: 'create_issue', label: 'Create Issue', params: [
        { key: 'repo', label: 'Repository', placeholder: 'owner/repo' },
        { key: 'title', label: 'Title', placeholder: 'Issue title' },
        { key: 'labels', label: 'Labels', placeholder: 'bug, feature (comma-sep)' },
      ]},
      { value: 'add_pr_comment', label: 'Add PR Comment', params: [
        { key: 'repo', label: 'Repository', placeholder: 'owner/repo' },
        { key: 'pr_number', label: 'PR Number', placeholder: '123' },
      ]},
      { value: 'create_pr', label: 'Create Pull Request', params: [
        { key: 'repo', label: 'Repository', placeholder: 'owner/repo' },
        { key: 'title', label: 'Title', placeholder: 'PR title' },
        { key: 'head', label: 'Head Branch', placeholder: 'feature-branch' },
        { key: 'base', label: 'Base Branch', placeholder: 'main' },
      ]},
      { value: 'get_pr_diff', label: 'Get PR Diff', params: [
        { key: 'repo', label: 'Repository', placeholder: 'owner/repo' },
        { key: 'pr_number', label: 'PR Number', placeholder: '123' },
      ]},
    ],
  },
  slack: {
    label: 'Slack',
    color: '#4A154B',
    authFields: [
      { key: 'token', label: 'Bot Token', type: 'password', placeholder: 'xoxb-...' },
    ],
    actions: [
      { value: 'send_message', label: 'Send Message', params: [
        { key: 'channel', label: 'Channel', placeholder: '#general or C01234...' },
        { key: 'thread_ts', label: 'Thread TS (optional)', placeholder: '1234567890.123456' },
      ]},
      { value: 'send_blocks', label: 'Send Blocks', params: [
        { key: 'channel', label: 'Channel', placeholder: '#general or C01234...' },
        { key: 'blocks', label: 'Blocks JSON', placeholder: '[{"type":"section",...}]' },
      ]},
    ],
  },
  notion: {
    label: 'Notion',
    color: '#000000',
    authFields: [
      { key: 'token', label: 'Integration Token', type: 'password', placeholder: 'ntn_...' },
    ],
    actions: [
      { value: 'create_page', label: 'Create Page', params: [
        { key: 'parent_page_id', label: 'Parent Page ID', placeholder: 'abc123...' },
        { key: 'title', label: 'Page Title', placeholder: 'My Page' },
      ]},
      { value: 'append_to_page', label: 'Append to Page', params: [
        { key: 'page_id', label: 'Page ID', placeholder: 'abc123...' },
      ]},
      { value: 'create_database_entry', label: 'Create DB Entry', params: [
        { key: 'database_id', label: 'Database ID', placeholder: 'abc123...' },
        { key: 'properties', label: 'Properties JSON', placeholder: '{"Name":{"title":[...]}}' },
      ]},
    ],
  },
  hubspot: {
    label: 'HubSpot',
    color: '#FF7A59',
    authFields: [
      { key: 'token', label: 'Private App Token', type: 'password', placeholder: 'pat-...' },
    ],
    actions: [
      { value: 'create_contact', label: 'Create Contact', params: [
        { key: 'email', label: 'Email', placeholder: 'user@example.com' },
        { key: 'firstname', label: 'First Name', placeholder: 'John' },
        { key: 'lastname', label: 'Last Name', placeholder: 'Doe' },
        { key: 'company', label: 'Company', placeholder: 'Acme Inc' },
      ]},
      { value: 'create_deal', label: 'Create Deal', params: [
        { key: 'dealname', label: 'Deal Name', placeholder: 'New Deal' },
        { key: 'stage', label: 'Stage', placeholder: 'appointmentscheduled' },
        { key: 'amount', label: 'Amount', placeholder: '1000' },
      ]},
      { value: 'add_note', label: 'Add Note', params: [
        { key: 'contact_id', label: 'Contact ID', placeholder: '123' },
      ]},
    ],
  },
  zendesk: {
    label: 'Zendesk',
    color: '#03363D',
    authFields: [
      { key: 'subdomain', label: 'Subdomain', type: 'text', placeholder: 'yourcompany' },
      { key: 'email', label: 'Agent Email', type: 'text', placeholder: 'agent@company.com' },
      { key: 'token', label: 'API Token', type: 'password', placeholder: 'your-api-token' },
    ],
    actions: [
      { value: 'create_ticket', label: 'Create Ticket', params: [
        { key: 'subject', label: 'Subject', placeholder: 'Ticket subject' },
        { key: 'priority', label: 'Priority', placeholder: 'low | normal | high | urgent' },
        { key: 'requester_email', label: 'Requester Email', placeholder: 'user@example.com' },
      ]},
      { value: 'update_ticket', label: 'Update Ticket', params: [
        { key: 'ticket_id', label: 'Ticket ID', placeholder: '123' },
        { key: 'status', label: 'Status', placeholder: 'open | pending | solved' },
        { key: 'comment', label: 'Comment', placeholder: 'Update comment' },
      ]},
      { value: 'add_comment', label: 'Add Comment', params: [
        { key: 'ticket_id', label: 'Ticket ID', placeholder: '123' },
      ]},
    ],
  },
  'google-drive': {
    label: 'Google Drive',
    color: '#4285F4',
    authFields: [
      { key: 'service_account_json', label: 'Service Account JSON', type: 'textarea', placeholder: '{"type":"service_account",...}' },
    ],
    actions: [
      { value: 'create_doc', label: 'Create Document', params: [
        { key: 'title', label: 'Document Title', placeholder: 'My Document' },
      ]},
      { value: 'upload_file', label: 'Upload File', params: [
        { key: 'filename', label: 'Filename', placeholder: 'report.txt' },
        { key: 'mime_type', label: 'MIME Type', placeholder: 'text/plain' },
        { key: 'folder_id', label: 'Folder ID (optional)', placeholder: '1abc...' },
      ]},
      { value: 'append_to_doc', label: 'Append to Document', params: [
        { key: 'doc_id', label: 'Document ID', placeholder: '1abc...' },
      ]},
    ],
  },
  gmail: {
    label: 'Gmail',
    color: '#ea4335',
    authFields: [
      { key: 'service_account_json', label: 'Service Account JSON', type: 'textarea', placeholder: '{"type":"service_account",...}' },
    ],
    actions: [
      { value: 'send_email', label: 'Send Email', params: [
        { key: 'to', label: 'To', placeholder: 'user@example.com' },
        { key: 'subject', label: 'Subject', placeholder: 'Email subject' },
      ]},
      { value: 'create_draft', label: 'Create Draft', params: [
        { key: 'to', label: 'To', placeholder: 'user@example.com' },
        { key: 'subject', label: 'Subject', placeholder: 'Draft subject' },
      ]},
    ],
  },
  outlook: {
    label: 'Outlook',
    color: '#0078d4',
    authFields: [
      { key: 'token', label: 'Access Token', type: 'password', placeholder: 'eyJ...' },
    ],
    actions: [
      { value: 'send_email', label: 'Send Email', params: [
        { key: 'to', label: 'To', placeholder: 'user@example.com' },
        { key: 'subject', label: 'Subject', placeholder: 'Email subject' },
      ]},
      { value: 'create_draft', label: 'Create Draft', params: [
        { key: 'to', label: 'To', placeholder: 'user@example.com' },
        { key: 'subject', label: 'Subject', placeholder: 'Draft subject' },
      ]},
    ],
  },
  mailchimp: {
    label: 'Mailchimp',
    color: '#ffe01b',
    authFields: [
      { key: 'api_key', label: 'API Key', type: 'password', placeholder: 'abc123-us1' },
    ],
    actions: [
      { value: 'create_campaign', label: 'Create Campaign', params: [
        { key: 'list_id', label: 'List ID', placeholder: 'abc123...' },
        { key: 'subject', label: 'Subject', placeholder: 'Campaign subject' },
      ]},
      { value: 'add_subscriber', label: 'Add Subscriber', params: [
        { key: 'list_id', label: 'List ID', placeholder: 'abc123...' },
        { key: 'email', label: 'Email', placeholder: 'user@example.com' },
      ]},
    ],
  },
  sendgrid: {
    label: 'SendGrid',
    color: '#1a82e2',
    authFields: [
      { key: 'api_key', label: 'API Key', type: 'password', placeholder: 'SG...' },
    ],
    actions: [
      { value: 'send_email', label: 'Send Email', params: [
        { key: 'to', label: 'To', placeholder: 'user@example.com' },
        { key: 'from', label: 'From', placeholder: 'sender@yourdomain.com' },
        { key: 'subject', label: 'Subject', placeholder: 'Email subject' },
      ]},
      { value: 'send_template', label: 'Send Template Email', params: [
        { key: 'template_id', label: 'Template ID', placeholder: 'd-abc123...' },
        { key: 'to', label: 'To', placeholder: 'user@example.com' },
      ]},
    ],
  },
  mailerlite: {
    label: 'Mailerlite',
    color: '#70b244',
    authFields: [
      { key: 'api_key', label: 'API Key', type: 'password', placeholder: 'eyJ...' },
    ],
    actions: [
      { value: 'add_subscriber', label: 'Add Subscriber', params: [
        { key: 'email', label: 'Email', placeholder: 'user@example.com' },
        { key: 'group_id', label: 'Group ID (optional)', placeholder: '123456' },
      ]},
      { value: 'create_campaign', label: 'Create Campaign', params: [
        { key: 'subject', label: 'Subject', placeholder: 'Campaign subject' },
        { key: 'group_id', label: 'Group ID', placeholder: '123456' },
      ]},
    ],
  },
  klaviyo: {
    label: 'Klaviyo',
    color: '#1b5e20',
    authFields: [
      { key: 'api_key', label: 'Private API Key', type: 'password', placeholder: 'pk_...' },
    ],
    actions: [
      { value: 'create_profile', label: 'Create/Update Profile', params: [
        { key: 'email', label: 'Email', placeholder: 'user@example.com' },
      ]},
      { value: 'add_to_list', label: 'Add to List', params: [
        { key: 'list_id', label: 'List ID', placeholder: 'abc123...' },
        { key: 'email', label: 'Email', placeholder: 'user@example.com' },
      ]},
    ],
  },
  webhook: {
    label: 'Webhook',
    color: '#888780',
    authFields: [
      { key: 'url', label: 'Webhook URL', type: 'text', placeholder: 'https://example.com/hook' },
      { key: 'secret', label: 'Secret (optional)', type: 'password', placeholder: 'signing-secret' },
    ],
    actions: [
      { value: 'post', label: 'POST', params: [
        { key: 'content_type', label: 'Content-Type', placeholder: 'application/json' },
      ]},
      { value: 'put', label: 'PUT', params: [
        { key: 'content_type', label: 'Content-Type', placeholder: 'application/json' },
      ]},
    ],
  },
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
  /** Zapier-specific webhook config */
  initialZapierConfig?: ZapierConfig
  /** Native connector config (GitHub, Slack, etc.) */
  initialConnectorConfig?: ConnectorConfig
  /** Knowledge Base retrieval config */
  initialKBConfig?: KBRetrievalConfig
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
  initialZapierConfig,
  initialConnectorConfig,
  initialKBConfig,
}: AdvancedSettingsDialogProps) {
  const isZapier = pluginId === 'zapier'
  const isKnowledgeBase = pluginId === 'knowledge-base'
  const connectorMeta = pluginId ? CONNECTOR_META[pluginId] : null
  const isConnector = !!connectorMeta
  // Connectors are pass-through (no LLM) — hide temperature, maxTokens, systemPrompt, skills
  const isConnectorNode = !!pluginId && CONNECTOR_IDS.includes(pluginId)

  const [settings, setSettings] = useState<AdvancedSettings>(initialSettings)
  const [customSkills, setCustomSkills] = useState<string[]>(initialCustomSkills ?? [])
  const [zapierConfig, setZapierConfig] = useState<ZapierConfig>(initialZapierConfig ?? DEFAULT_ZAPIER_CONFIG)
  const [connectorConfig, setConnectorConfig] = useState<ConnectorConfig>(initialConnectorConfig ?? DEFAULT_CONNECTOR_CONFIG)
  const [kbConfig, setKbConfig] = useState<KBRetrievalConfig>(initialKBConfig ?? DEFAULT_KB_CONFIG)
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

  // Sync local state when dialog opens
  useEffect(() => {
    if (open) {
      setSettings(initialSettings)
      setCustomSkills(initialCustomSkills ?? [])
      setZapierConfig(initialZapierConfig ?? DEFAULT_ZAPIER_CONFIG)
      setConnectorConfig(initialConnectorConfig ?? DEFAULT_CONNECTOR_CONFIG)
      setKbConfig(initialKBConfig ?? DEFAULT_KB_CONFIG)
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
    }
  }, [open, initialSettings, initialCustomSkills, initialZapierConfig, initialConnectorConfig, initialKBConfig, pluginId])

  async function fetchKnowledgeBases() {
    setKbLoading(true)
    try {
      const res = await fetch('/api/knowledge-base')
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
      const res = await fetch('/api/knowledge-base', {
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
      formData.append('knowledgeBaseId', kbConfig.knowledgeBaseId)
      formData.append('file', ingestFile)
      const res = await fetch('/api/knowledge-base/ingest', {
        method: 'POST',
        body: formData,
      })
      const data = await res.json()
      if (res.ok) {
        setIngestStatus('success')
        setIngestMessage(`${data.chunksAdded} chunks added from ${data.source}`)
        setIngestFile(null)
        fetchKnowledgeBases() // refresh counts
      } else {
        setIngestStatus('error')
        setIngestMessage(data.error ?? 'Ingestion failed')
      }
    } catch (err: any) {
      setIngestStatus('error')
      setIngestMessage(err?.message ?? 'Ingestion failed')
    }
  }

  function patch(partial: Partial<AdvancedSettings>) {
    setSettings((s) => ({ ...s, ...partial }))
  }

  async function handleTestWebhook() {
    if (!zapierConfig.webhookUrl) return
    setTestStatus('loading')
    setTestMessage('')
    try {
      const res = await fetch(zapierConfig.webhookUrl, {
        method: zapierConfig.httpMethod,
        headers: {
          'Content-Type': 'application/json',
          ...zapierConfig.customHeaders,
        },
        body: zapierConfig.httpMethod === 'POST' ? JSON.stringify({
          vulpin_test: true,
          content: 'Test payload from Vulpin Modular',
          timestamp: new Date().toISOString(),
        }) : undefined,
        signal: AbortSignal.timeout(zapierConfig.timeoutSeconds * 1000),
      })
      setTestStatus(res.ok ? 'success' : 'error')
      setTestMessage(res.ok ? `${res.status} OK` : `${res.status} ${res.statusText}`)
    } catch (err: any) {
      setTestStatus('error')
      setTestMessage(err?.name === 'TimeoutError' ? 'Timed out' : (err?.message ?? 'Failed'))
    }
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
    } catch (err: any) {
      setTestStatus('error')
      setTestMessage(err?.message ?? 'Test failed')
    }
  }

  function handleSave() {
    const store = useCanvasStore.getState()

    // Save settings + custom skills + integration configs to node data
    store.updateNodeData(nodeId, {
      advancedSettings: settings,
      activeCustomSkills: customSkills,
      ...(isZapier ? { zapierConfig } : {}),
      ...(isConnector ? { connectorConfig } : {}),
      ...(isKnowledgeBase ? { kbConfig } : {}),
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
          {/* ---- Zapier Config Section (shown only for Zapier nodes) ---- */}
          {isZapier && (
            <>
              <section className="space-y-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Zap className="size-3" style={{ color: '#FF4A00' }} />
                  Zapier Webhook
                </h4>

                {/* Webhook URL */}
                <div className="space-y-1.5">
                  <Label className="text-sm">Webhook URL</Label>
                  <Input
                    value={zapierConfig.webhookUrl}
                    onChange={(e) => setZapierConfig((c) => ({ ...c, webhookUrl: e.target.value }))}
                    placeholder="https://hooks.zapier.com/hooks/catch/..."
                    className="h-8 text-xs font-mono"
                    type="url"
                  />
                </div>

                {/* HTTP Method */}
                <div className="flex items-center justify-between">
                  <Label className="text-sm">HTTP Method</Label>
                  <div className="flex rounded-md border border-border overflow-hidden">
                    {(['POST', 'GET'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setZapierConfig((c) => ({ ...c, httpMethod: m }))}
                        className={`px-3 py-1 text-xs font-medium transition-colors ${
                          zapierConfig.httpMethod === m
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-transparent text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Include full context */}
                <div className="flex items-center justify-between">
                  <div>
                    <Label className="text-sm">Include full context</Label>
                    <p className="text-[10px] text-muted-foreground mt-0.5">
                      Send all previous node outputs, not just the upstream node
                    </p>
                  </div>
                  <Switch
                    size="sm"
                    checked={zapierConfig.includeFullContext}
                    onCheckedChange={(checked) =>
                      setZapierConfig((c) => ({ ...c, includeFullContext: checked === true }))
                    }
                  />
                </div>

                {/* Timeout */}
                <div className="space-y-1.5">
                  <Label className="text-sm">Timeout (seconds)</Label>
                  <Input
                    type="number"
                    value={zapierConfig.timeoutSeconds}
                    onChange={(e) =>
                      setZapierConfig((c) => ({
                        ...c,
                        timeoutSeconds: Math.max(1, Math.min(120, parseInt(e.target.value) || 30)),
                      }))
                    }
                    min={1}
                    max={120}
                    className="h-8 text-xs w-24"
                  />
                </div>

                {/* Custom Headers */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-sm">Custom Headers</Label>
                    <button
                      type="button"
                      onClick={() =>
                        setZapierConfig((c) => ({
                          ...c,
                          customHeaders: { ...c.customHeaders, '': '' },
                        }))
                      }
                      className="text-xs text-primary hover:text-primary/80 flex items-center gap-1"
                    >
                      <Plus className="size-3" /> Add
                    </button>
                  </div>
                  {Object.entries(zapierConfig.customHeaders).map(([key, value], i) => (
                    <div key={i} className="flex gap-1.5 items-center">
                      <Input
                        value={key}
                        onChange={(e) => {
                          const entries = Object.entries(zapierConfig.customHeaders)
                          entries[i] = [e.target.value, value]
                          setZapierConfig((c) => ({
                            ...c,
                            customHeaders: Object.fromEntries(entries),
                          }))
                        }}
                        placeholder="Header name"
                        className="h-7 text-xs flex-1"
                      />
                      <Input
                        value={value}
                        onChange={(e) => {
                          setZapierConfig((c) => ({
                            ...c,
                            customHeaders: { ...c.customHeaders, [key]: e.target.value },
                          }))
                        }}
                        placeholder="Value"
                        className="h-7 text-xs flex-1"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const { [key]: _, ...rest } = zapierConfig.customHeaders
                          setZapierConfig((c) => ({ ...c, customHeaders: rest }))
                        }}
                        className="p-1 text-muted-foreground hover:text-destructive transition-colors shrink-0"
                      >
                        <Trash2 className="size-3" />
                      </button>
                    </div>
                  ))}
                </div>

                {/* Test Button */}
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleTestWebhook}
                    disabled={!zapierConfig.webhookUrl || testStatus === 'loading'}
                    className="text-xs"
                  >
                    {testStatus === 'loading' ? (
                      <Loader2 className="size-3 animate-spin mr-1" />
                    ) : (
                      <Zap className="size-3 mr-1" style={{ color: '#FF4A00' }} />
                    )}
                    Test Webhook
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

          {/* ---- Connector Config Section (shown for native connectors) ---- */}
          {isConnector && connectorMeta && (
            <>
              <section className="space-y-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Plug className="size-3" style={{ color: connectorMeta.color }} />
                  {connectorMeta.label} Connector
                </h4>

                {/* Auth Fields */}
                {connectorMeta.authFields.map((field) => (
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
                ))}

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
