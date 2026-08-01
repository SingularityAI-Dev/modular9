/**
 * Generic web connectors: the universal HTTP webhook and Supabase.
 *
 */

import type { ConnectorConfig, ConnectorResult } from "./types"
import { apiCall } from "./http"

export async function executeWebhook(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const url = config.auth.url || config.params.url
  if (!url) return { success: false, data: null, raw: 'Webhook URL is required' }

  const method = (config.params.method || config.action || 'post').toUpperCase() as 'POST' | 'PUT' | 'PATCH'
  const validMethods = ['POST', 'PUT', 'PATCH']
  if (!validMethods.includes(method)) {
    return { success: false, data: null, raw: `Invalid HTTP method: ${method}. Use POST, PUT, or PATCH.` }
  }

  // Parse custom headers
  let customHeaders: Record<string, string> = {}
  if (config.params.headers) {
    try { customHeaders = JSON.parse(config.params.headers) } catch { /* ignore */ }
  }

  const contentType = config.params.content_type || 'application/json'

  // Build body: use bodyTemplate with {{output}} interpolation, or raw upstream
  let body: string
  const bodyTemplate = config.params.bodyTemplate
  if (bodyTemplate) {
    body = bodyTemplate.replace(/\{\{output\}\}/g, upstream || '')
  } else {
    // Default: wrap upstream in JSON
    body = JSON.stringify({
      content: upstream || '',
      timestamp: new Date().toISOString(),
    })
  }

  // Signing: if secret is configured, add HMAC signature header
  const secret = config.auth.secret
  let signatureHeaders: Record<string, string> = {}
  if (secret) {
    const encoder = new TextEncoder()
    const key = await crypto.subtle.importKey(
      'raw',
      encoder.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    )
    const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(body))
    const hex = Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, '0')).join('')
    signatureHeaders = { 'X-Modular9-Signature': `sha256=${hex}` }
  }

  return apiCall(url, {
    method,
    headers: {
      'Content-Type': contentType,
      ...customHeaders,
      ...signatureHeaders,
    },
    body,
  }, signal, timeout)
}

// ---------------------------------------------------------------------------
// Supabase — query, insert, rpc, storage
// ---------------------------------------------------------------------------

export async function executeSupabase(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const supabaseUrl = config.auth.supabase_url || config.auth.url
  const apiKey = config.auth.service_key || config.auth.anon_key || config.auth.api_key
  if (!supabaseUrl) return { success: false, data: null, raw: 'Supabase URL is required' }
  if (!apiKey) return { success: false, data: null, raw: 'Supabase API key is required' }

  const base = supabaseUrl.replace(/\/$/, '')
  const headers: Record<string, string> = {
    apikey: apiKey,
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
    Prefer: 'return=representation',
  }

  const controller = new AbortController()
  const combinedSignal = signal
    ? AbortSignal.any([signal, controller.signal])
    : controller.signal
  const timer = timeout ? setTimeout(() => controller.abort(), timeout) : null

  try {
    switch (config.action) {
      case 'select':
      case 'query': {
        const table = config.params.table
        if (!table) return { success: false, data: null, raw: 'Table name is required' }
        const filter = config.params.filter || ''
        const url = `${base}/rest/v1/${table}${filter ? `?${filter}` : ''}`
        const res = await fetch(url, { method: 'GET', headers, signal: combinedSignal })
        const data = await res.json()
        if (!res.ok) return { success: false, data, raw: JSON.stringify(data) }
        return { success: true, data, raw: JSON.stringify(data, null, 2) }
      }

      case 'insert': {
        const table = config.params.table
        if (!table) return { success: false, data: null, raw: 'Table name is required' }
        let body: string
        try {
          body = upstream ? upstream : JSON.stringify(config.params.data || {})
        } catch {
          body = upstream
        }
        const res = await fetch(`${base}/rest/v1/${table}`, {
          method: 'POST',
          headers,
          body,
          signal: combinedSignal,
        })
        const data = await res.json()
        if (!res.ok) return { success: false, data, raw: JSON.stringify(data) }
        return { success: true, data, raw: JSON.stringify(data, null, 2) }
      }

      case 'rpc': {
        const fn = config.params.function || config.params.fn
        if (!fn) return { success: false, data: null, raw: 'Function name is required' }
        let body: string
        try {
          body = upstream ? upstream : JSON.stringify(config.params.args || {})
        } catch {
          body = upstream
        }
        const res = await fetch(`${base}/rest/v1/rpc/${fn}`, {
          method: 'POST',
          headers,
          body,
          signal: combinedSignal,
        })
        const data = await res.json()
        if (!res.ok) return { success: false, data, raw: JSON.stringify(data) }
        return { success: true, data, raw: JSON.stringify(data, null, 2) }
      }

      case 'invoke':
      case 'edge_function': {
        const fn = config.params.function || config.params.fn
        if (!fn) return { success: false, data: null, raw: 'Edge function name is required' }
        const res = await fetch(`${base}/functions/v1/${fn}`, {
          method: 'POST',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: upstream || JSON.stringify(config.params.body || {}),
          signal: combinedSignal,
        })
        const text = await res.text()
        let data: unknown
        try { data = JSON.parse(text) } catch { data = text }
        if (!res.ok) return { success: false, data, raw: text }
        return { success: true, data, raw: typeof data === 'string' ? data : JSON.stringify(data, null, 2) }
      }

      default:
        return { success: false, data: null, raw: `Unknown Supabase action: ${config.action}` }
    }
  } finally {
    if (timer) clearTimeout(timer)
  }
}

// ---------------------------------------------------------------------------
// Test connection — lightweight auth verification
// ---------------------------------------------------------------------------
