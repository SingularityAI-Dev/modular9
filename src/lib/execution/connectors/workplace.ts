/**
 * Workplace SaaS connectors: Slack, Notion, HubSpot, Zendesk.
 *
 */

import type { ConnectorConfig, ConnectorResult } from "./types"
import { apiCall } from "./http"

export async function executeSlack(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const token = config.auth.token
  if (!token) return { success: false, data: null, raw: 'Slack Bot Token is required' }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  }

  switch (config.action) {
    case 'send_message':
      return apiCall('https://slack.com/api/chat.postMessage', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          channel: config.params.channel || '',
          text: upstream || config.params.text || '',
          ...(config.params.thread_ts ? { thread_ts: config.params.thread_ts } : {}),
        }),
      }, signal, timeout)

    case 'send_blocks': {
      let blocks: unknown[] = []
      try { blocks = JSON.parse(config.params.blocks || '[]') } catch { /* ignore */ }
      return apiCall('https://slack.com/api/chat.postMessage', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          channel: config.params.channel || '',
          text: upstream || 'Workflow output',
          blocks,
        }),
      }, signal, timeout)
    }

    default:
      return { success: false, data: null, raw: `Unknown Slack action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// Notion
// ---------------------------------------------------------------------------

export async function executeNotion(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const token = config.auth.token
  if (!token) return { success: false, data: null, raw: 'Notion Integration Token is required' }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
    'Notion-Version': '2022-06-28',
  }

  const content = upstream || config.params.content || ''

  // Convert plain text to Notion blocks
  const paragraphBlocks = content.split('\n').filter(Boolean).map((line) => ({
    object: 'block' as const,
    type: 'paragraph' as const,
    paragraph: {
      rich_text: [{ type: 'text' as const, text: { content: line } }],
    },
  }))

  switch (config.action) {
    case 'create_page':
      return apiCall('https://api.notion.com/v1/pages', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          parent: { page_id: config.params.parent_page_id || '' },
          properties: {
            title: {
              title: [{ text: { content: config.params.title || 'Untitled' } }],
            },
          },
          children: paragraphBlocks,
        }),
      }, signal, timeout)

    case 'append_to_page':
      return apiCall(`https://api.notion.com/v1/blocks/${config.params.page_id}/children`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ children: paragraphBlocks }),
      }, signal, timeout)

    case 'create_database_entry': {
      let properties: Record<string, unknown> = {}
      try { properties = JSON.parse(config.params.properties || '{}') } catch { /* ignore */ }
      return apiCall('https://api.notion.com/v1/pages', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          parent: { database_id: config.params.database_id || '' },
          properties,
        }),
      }, signal, timeout)
    }

    default:
      return { success: false, data: null, raw: `Unknown Notion action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// HubSpot
// ---------------------------------------------------------------------------

export async function executeHubSpot(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const token = config.auth.token
  if (!token) return { success: false, data: null, raw: 'HubSpot Private App Token is required' }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  }

  switch (config.action) {
    case 'create_contact':
      return apiCall('https://api.hubapi.com/crm/v3/objects/contacts', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          properties: {
            email: config.params.email || '',
            firstname: config.params.firstname || '',
            lastname: config.params.lastname || '',
            company: config.params.company || '',
          },
        }),
      }, signal, timeout)

    case 'create_deal':
      return apiCall('https://api.hubapi.com/crm/v3/objects/deals', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          properties: {
            dealname: config.params.dealname || upstream || '',
            dealstage: config.params.stage || '',
            amount: config.params.amount || '',
          },
        }),
      }, signal, timeout)

    case 'add_note':
      return apiCall('https://api.hubapi.com/crm/v3/objects/notes', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          properties: {
            hs_note_body: upstream || config.params.body || '',
            hs_timestamp: new Date().toISOString(),
          },
          associations: config.params.contact_id ? [{
            to: { id: config.params.contact_id },
            types: [{ associationCategory: 'HUBSPOT_DEFINED', associationTypeId: 202 }],
          }] : [],
        }),
      }, signal, timeout)

    default:
      return { success: false, data: null, raw: `Unknown HubSpot action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// Zendesk
// ---------------------------------------------------------------------------

export async function executeZendesk(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const { token, email, subdomain } = config.auth
  if (!token || !email || !subdomain) {
    return { success: false, data: null, raw: 'Zendesk requires API token, email, and subdomain' }
  }

  const base = `https://${subdomain}.zendesk.com/api/v2`
  const authHeader = 'Basic ' + btoa(`${email}/token:${token}`)
  const headers: Record<string, string> = {
    Authorization: authHeader,
    'Content-Type': 'application/json',
  }

  switch (config.action) {
    case 'create_ticket':
      return apiCall(`${base}/tickets.json`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          ticket: {
            subject: config.params.subject || 'New Ticket',
            description: upstream || config.params.description || '',
            priority: config.params.priority || 'normal',
            ...(config.params.requester_email ? {
              requester: { email: config.params.requester_email },
            } : {}),
          },
        }),
      }, signal, timeout)

    case 'update_ticket':
      return apiCall(`${base}/tickets/${config.params.ticket_id}.json`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          ticket: {
            status: config.params.status || undefined,
            comment: config.params.comment ? { body: config.params.comment } : undefined,
          },
        }),
      }, signal, timeout)

    case 'add_comment':
      return apiCall(`${base}/tickets/${config.params.ticket_id}.json`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          ticket: {
            comment: { body: upstream || config.params.body || '' },
          },
        }),
      }, signal, timeout)

    default:
      return { success: false, data: null, raw: `Unknown Zendesk action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// Google Drive
// ---------------------------------------------------------------------------
