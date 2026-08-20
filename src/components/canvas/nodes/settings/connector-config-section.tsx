'use client'

// Connector auth + action configuration section of the settings dialog.
// Owns the test-connection state (not needed by Save); the connector config
// itself lives in the dialog shell so Save can persist it. On mount for a
// WhatsApp node it seeds dedicated mode + a session id so the QR renders
// immediately (mount == dialog open; Radix unmounts content when closed).

import { useEffect, useState } from 'react'
import { Plug, Loader2, CheckCircle, AlertCircle } from 'lucide-react'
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
import type { ConnectorConfig } from '@/lib/execution/connector-executor'
import type { ConnectorMeta } from '@/lib/canvas/connector-meta'
import { getErrorMessage } from '@/lib/error-message'
import { WhatsAppQRAuth } from './whatsapp-qr-auth'

interface ConnectorConfigSectionProps {
  pluginId: string
  meta: ConnectorMeta
  config: ConnectorConfig
  onConfigChange: (updater: (c: ConnectorConfig) => ConnectorConfig) => void
}

export function ConnectorConfigSection({ pluginId, meta, config, onConfigChange }: ConnectorConfigSectionProps) {
  const [testStatus, setTestStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle')
  const [testMessage, setTestMessage] = useState('')

  const selectedAction = meta.actions.find((a) => a.value === config.action) ?? null

  // WhatsApp: auto-default to dedicated mode with a session ID so QR shows immediately
  useEffect(() => {
    if (pluginId !== 'whatsapp') return
    onConfigChange((c) =>
      c.auth.number_type
        ? c
        : {
            ...c,
            auth: {
              ...c.auth,
              number_type: 'dedicated',
              session_id: c.auth.session_id || `session-${Date.now()}`,
            },
          },
    )
    // Mount-only: runs once when the dialog opens with this section visible.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function handleTestConnector() {
    setTestStatus('loading')
    setTestMessage('')
    try {
      const res = await fetch('/api/connectors/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pluginId, auth: config.auth }),
      })
      const data = await res.json()
      setTestStatus(data.ok ? 'success' : 'error')
      setTestMessage(data.message || (data.ok ? 'Connected' : 'Failed'))
    } catch (err) {
      setTestStatus('error')
      setTestMessage(getErrorMessage(err) || 'Test failed')
    }
  }

  function setNumberType(numberType: 'personal' | 'dedicated') {
    onConfigChange((c) => ({
      ...c,
      auth: {
        ...c.auth,
        number_type: numberType,
        session_id: c.auth.session_id || `session-${Date.now()}`,
      },
    }))
  }

  return (
    <section className="space-y-3">
      <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
        <Plug className="size-3" style={{ color: meta.color }} />
        {meta.label} Connector
      </h4>

      {/* Auth Fields */}
      {meta.authFields.map((field) => {
        // WhatsApp number_type: render as toggle buttons
        if (pluginId === 'whatsapp' && field.key === 'number_type') {
          const numType = config.auth.number_type || 'dedicated'
          return (
            <div key={field.key} className="space-y-2">
              <Label className="text-sm">{field.label}</Label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setNumberType('personal')}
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
                  onClick={() => setNumberType('dedicated')}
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
                value={config.auth[field.key] ?? ''}
                onChange={(e) =>
                  onConfigChange((c) => ({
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
                value={config.auth[field.key] ?? ''}
                onChange={(e) =>
                  onConfigChange((c) => ({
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
      {pluginId === 'whatsapp' && config.auth.session_id && (
        <WhatsAppQRAuth sessionId={config.auth.session_id} />
      )}

      {/* Action Selector */}
      <div className="space-y-1.5">
        <Label className="text-sm">Action</Label>
        <Select
          value={config.action || undefined}
          onValueChange={(action) => onConfigChange((c) => ({ ...c, action, params: {} }))}
        >
          <SelectTrigger className="h-8 text-xs">
            <SelectValue placeholder="Select action…" />
          </SelectTrigger>
          <SelectContent>
            {meta.actions.map((a) => (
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
            value={config.params[param.key] ?? ''}
            onChange={(e) =>
              onConfigChange((c) => ({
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
          disabled={Object.values(config.auth).every((v) => !v) || testStatus === 'loading'}
          className="text-xs"
        >
          {testStatus === 'loading' ? (
            <Loader2 className="size-3 animate-spin mr-1" />
          ) : (
            <Plug className="size-3 mr-1" style={{ color: meta.color }} />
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
  )
}
