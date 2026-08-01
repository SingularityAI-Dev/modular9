/**
 * Email and marketing-automation connectors: Outlook, Mailchimp, SendGrid,
 *
 * Mailerlite, Klaviyo.
 */

import type { ConnectorConfig, ConnectorResult } from "./types"
import { apiCall } from "./http"

export async function executeOutlook(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const accessToken = config.auth.token
  if (!accessToken) return { success: false, data: null, raw: 'Outlook access token is required' }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
  }

  const base = 'https://graph.microsoft.com/v1.0/me'

  switch (config.action) {
    case 'send_email':
      return apiCall(`${base}/sendMail`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          message: {
            subject: config.params.subject || 'Modular9 Workflow Output',
            body: { contentType: 'Text', content: upstream || config.params.body || '' },
            toRecipients: [{ emailAddress: { address: config.params.to || '' } }],
          },
        }),
      }, signal, timeout)

    case 'create_draft':
      return apiCall(`${base}/messages`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          subject: config.params.subject || 'Modular9 Draft',
          body: { contentType: 'Text', content: upstream || config.params.body || '' },
          toRecipients: [{ emailAddress: { address: config.params.to || '' } }],
        }),
      }, signal, timeout)

    case 'list_messages': {
      const qs = new URLSearchParams({
        $top: config.params.top || '10',
        ...(config.params.filter ? { $filter: config.params.filter } : {}),
      })
      return apiCall(`${base}/messages?${qs}`, {
        method: 'GET',
        headers,
      }, signal, timeout)
    }

    case 'get_message':
      if (!config.params.messageId) return { success: false, data: null, raw: 'Message ID is required' }
      return apiCall(`${base}/messages/${config.params.messageId}`, {
        method: 'GET',
        headers,
      }, signal, timeout)

    default:
      return { success: false, data: null, raw: `Unknown Outlook action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// Mailchimp
// ---------------------------------------------------------------------------

export async function executeMailchimp(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const apiKey = config.auth.api_key
  if (!apiKey) return { success: false, data: null, raw: 'Mailchimp API key is required' }

  // Extract server prefix from API key (e.g., "abc123-us1" → "us1")
  const serverPrefix = config.auth.server_prefix || apiKey.split('-').pop() || 'us1'
  const base = `https://${serverPrefix}.api.mailchimp.com/3.0`

  const headers: Record<string, string> = {
    Authorization: `Basic ${btoa(`apikey:${apiKey}`)}`,
    'Content-Type': 'application/json',
  }

  switch (config.action) {
    case 'add_subscriber': {
      const listId = config.params.listId
      if (!listId) return { success: false, data: null, raw: 'List ID is required' }

      const memberData: Record<string, unknown> = {
        email_address: config.params.email || '',
        status: 'subscribed',
      }
      if (config.params.firstName || config.params.lastName) {
        memberData.merge_fields = {
          ...(config.params.firstName ? { FNAME: config.params.firstName } : {}),
          ...(config.params.lastName ? { LNAME: config.params.lastName } : {}),
        }
      }
      if (config.params.tags) {
        memberData.tags = config.params.tags.split(',').map((t) => t.trim())
      }

      return apiCall(`${base}/lists/${listId}/members`, {
        method: 'POST',
        headers,
        body: JSON.stringify(memberData),
      }, signal, timeout)
    }

    case 'send_campaign': {
      const campaignId = config.params.campaignId
      if (!campaignId) return { success: false, data: null, raw: 'Campaign ID is required' }
      return apiCall(`${base}/campaigns/${campaignId}/actions/send`, {
        method: 'POST',
        headers,
      }, signal, timeout)
    }

    case 'create_campaign': {
      const listId = config.params.listId
      if (!listId) return { success: false, data: null, raw: 'List ID is required' }

      // Step 1: Create campaign
      const createRes = await apiCall(`${base}/campaigns`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          type: 'regular',
          recipients: { list_id: listId },
          settings: {
            subject_line: config.params.subject || 'Modular9 Campaign',
            from_name: config.params.fromName || 'Modular9',
            reply_to: config.params.fromEmail || '',
          },
        }),
      }, signal, timeout)

      if (!createRes.success) return createRes
      const campaignId = (createRes.data as { id?: string })?.id
      if (!campaignId) return { success: false, data: createRes.data, raw: 'No campaign ID returned' }

      // Step 2: Set content
      const content = upstream || config.params.content || ''
      await apiCall(`${base}/campaigns/${campaignId}/content`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({ html: content }),
      }, signal, timeout)

      return { success: true, data: { campaignId }, raw: JSON.stringify({ campaignId }) }
    }

    case 'get_list_stats': {
      const listId = config.params.listId
      if (!listId) return { success: false, data: null, raw: 'List ID is required' }
      return apiCall(`${base}/lists/${listId}`, {
        method: 'GET',
        headers,
      }, signal, timeout)
    }

    default:
      return { success: false, data: null, raw: `Unknown Mailchimp action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// SendGrid
// ---------------------------------------------------------------------------

export async function executeSendGrid(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const apiKey = config.auth.api_key
  if (!apiKey) return { success: false, data: null, raw: 'SendGrid API key is required' }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
  }

  switch (config.action) {
    case 'send_email': {
      const isHtml = config.params.isHtml === 'true'
      const body = upstream || config.params.body || ''

      return apiCall('https://api.sendgrid.com/v3/mail/send', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          personalizations: [{ to: [{ email: config.params.to || '' }] }],
          from: { email: config.params.from || '' },
          subject: config.params.subject || 'Modular9 Workflow Output',
          content: [{ type: isHtml ? 'text/html' : 'text/plain', value: body }],
        }),
      }, signal, timeout)
    }

    case 'send_template': {
      let dynamicData: Record<string, unknown> = {}
      try { dynamicData = JSON.parse(config.params.dynamicData || '{}') } catch { /* ignore */ }

      return apiCall('https://api.sendgrid.com/v3/mail/send', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          personalizations: [{
            to: [{ email: config.params.to || '' }],
            dynamic_template_data: { ...dynamicData, content: upstream || '' },
          }],
          from: { email: config.params.from || '' },
          template_id: config.params.templateId || '',
        }),
      }, signal, timeout)
    }

    case 'get_stats': {
      const qs = new URLSearchParams({
        start_date: config.params.startDate || new Date().toISOString().split('T')[0]!,
        ...(config.params.endDate ? { end_date: config.params.endDate } : {}),
      })
      return apiCall(`https://api.sendgrid.com/v3/stats?${qs}`, {
        method: 'GET',
        headers,
      }, signal, timeout)
    }

    default:
      return { success: false, data: null, raw: `Unknown SendGrid action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// Mailerlite
// ---------------------------------------------------------------------------

export async function executeMailerlite(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const apiKey = config.auth.api_key
  if (!apiKey) return { success: false, data: null, raw: 'Mailerlite API key is required' }

  const base = 'https://connect.mailerlite.com/api'
  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
  }

  switch (config.action) {
    case 'add_subscriber': {
      const subData: Record<string, unknown> = {
        email: config.params.email || '',
      }
      if (config.params.fields) {
        try { subData.fields = JSON.parse(config.params.fields) } catch { /* ignore */ }
      }
      if (config.params.groups) {
        subData.groups = config.params.groups.split(',').map((g) => g.trim())
      }

      return apiCall(`${base}/subscribers`, {
        method: 'POST',
        headers,
        body: JSON.stringify(subData),
      }, signal, timeout)
    }

    case 'create_campaign': {
      const content = upstream || config.params.content || ''
      const groupIds = config.params.groupIds
        ? config.params.groupIds.split(',').map((g) => g.trim())
        : []

      return apiCall(`${base}/campaigns`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          name: config.params.name || 'Modular9 Campaign',
          type: 'regular',
          emails: [{
            subject: config.params.subject || 'Modular9 Campaign',
            content,
          }],
          groups: groupIds,
        }),
      }, signal, timeout)
    }

    case 'get_subscribers': {
      const qs = new URLSearchParams({
        limit: config.params.limit || '25',
        ...(config.params.filter ? { 'filter[status]': config.params.filter } : {}),
      })
      return apiCall(`${base}/subscribers?${qs}`, {
        method: 'GET',
        headers,
      }, signal, timeout)
    }

    default:
      return { success: false, data: null, raw: `Unknown Mailerlite action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// Klaviyo
// ---------------------------------------------------------------------------

export async function executeKlaviyo(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const apiKey = config.auth.api_key
  if (!apiKey) return { success: false, data: null, raw: 'Klaviyo API key is required' }

  const headers: Record<string, string> = {
    Authorization: `Klaviyo-API-Key ${apiKey}`,
    'Content-Type': 'application/json',
    revision: '2024-02-15',
  }

  switch (config.action) {
    case 'add_profile': {
      let properties: Record<string, unknown> = {}
      if (config.params.properties) {
        try { properties = JSON.parse(config.params.properties) } catch { /* ignore */ }
      }

      return apiCall('https://a.klaviyo.com/api/profiles/', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          data: {
            type: 'profile',
            attributes: {
              email: config.params.email || '',
              properties,
            },
          },
        }),
      }, signal, timeout)
    }

    case 'trigger_flow': {
      if (!config.params.flowId) return { success: false, data: null, raw: 'Flow ID is required' }
      let properties: Record<string, unknown> = {}
      if (config.params.properties) {
        try { properties = JSON.parse(config.params.properties) } catch { /* ignore */ }
      }

      return apiCall('https://a.klaviyo.com/api/events/', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          data: {
            type: 'event',
            attributes: {
              metric: { data: { type: 'metric', attributes: { name: config.params.flowId } } },
              profile: { data: { type: 'profile', attributes: { email: config.params.email || '' } } },
              properties: { ...properties, content: upstream || '' },
            },
          },
        }),
      }, signal, timeout)
    }

    case 'create_campaign': {
      const content = upstream || config.params.content || ''

      return apiCall('https://a.klaviyo.com/api/campaigns/', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          data: {
            type: 'campaign',
            attributes: {
              name: config.params.name || 'Modular9 Campaign',
              audiences: { included: [config.params.listId || ''] },
              send_strategy: { method: 'immediate' },
              campaign_messages: {
                data: [{
                  type: 'campaign-message',
                  attributes: {
                    channel: 'email',
                    label: 'Email',
                    content: { subject: config.params.subject || 'Modular9 Campaign', body: content },
                  },
                }],
              },
            },
          },
        }),
      }, signal, timeout)
    }

    case 'get_metrics': {
      if (!config.params.metricId) return { success: false, data: null, raw: 'Metric ID is required' }
      const qs = new URLSearchParams({
        ...(config.params.startDate ? { 'filter': `greater-or-equal(datetime,${config.params.startDate})` } : {}),
      })
      return apiCall(`https://a.klaviyo.com/api/metrics/${config.params.metricId}?${qs}`, {
        method: 'GET',
        headers,
      }, signal, timeout)
    }

    default:
      return { success: false, data: null, raw: `Unknown Klaviyo action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// Social API error handler
// ---------------------------------------------------------------------------

/**
 * Wraps social API calls with human-readable error messages for common
 * HTTP status codes. Social APIs rate-limit aggressively, so 429/401/403
 * get specific messaging.
 */
