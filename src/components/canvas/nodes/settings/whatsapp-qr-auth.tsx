'use client'

// WhatsApp device linking via Baileys QR. Self-contained: owns its polling
// loop and link/disconnect calls against /api/whatsapp/session; the settings
// dialog only supplies the session id.

import { useState, useEffect } from 'react'
import { Plug, Loader2, CheckCircle, AlertCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'

export function WhatsAppQRAuth({ sessionId }: { sessionId: string }) {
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
