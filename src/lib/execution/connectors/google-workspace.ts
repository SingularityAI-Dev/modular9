/**
 * Google Workspace connectors: Drive and Gmail.
 *
 */

import type { ConnectorConfig, ConnectorResult } from "./types"
import { apiCall } from "./http"
import { getGoogleAccessToken } from "./google-auth"

export async function executeGoogleDrive(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const serviceAccountJson = config.auth.service_account_json
  if (!serviceAccountJson) {
    return { success: false, data: null, raw: 'Google Service Account JSON key is required' }
  }

  // Parse service account and get access token via JWT
  let sa: { client_email: string; private_key: string; token_uri: string }
  try {
    sa = JSON.parse(serviceAccountJson)
  } catch {
    return { success: false, data: null, raw: 'Invalid Service Account JSON' }
  }

  const accessToken = await getGoogleAccessToken(sa, signal)
  if (!accessToken) {
    return { success: false, data: null, raw: 'Failed to obtain Google access token' }
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
  }

  const content = upstream || config.params.content || ''

  switch (config.action) {
    case 'create_doc': {
      // Step 1: Create empty doc
      const createRes = await apiCall('https://docs.googleapis.com/v1/documents', {
        method: 'POST',
        headers,
        body: JSON.stringify({ title: config.params.title || 'Untitled Document' }),
      }, signal, timeout)

      if (!createRes.success) return createRes
      const docId = (createRes.data as { documentId?: string })?.documentId
      if (!docId) return { success: false, data: createRes.data, raw: 'No document ID returned' }

      // Step 2: Insert content
      if (content) {
        await apiCall(`https://docs.googleapis.com/v1/documents/${docId}:batchUpdate`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            requests: [{
              insertText: { location: { index: 1 }, text: content },
            }],
          }),
        }, signal, timeout)
      }

      return { success: true, data: { documentId: docId, title: config.params.title }, raw: JSON.stringify({ documentId: docId }) }
    }

    case 'upload_file': {
      const mimeType = config.params.mime_type || 'text/plain'
      const metadata: Record<string, unknown> = {
        name: config.params.filename || 'untitled',
        mimeType,
      }
      if (config.params.folder_id) {
        metadata.parents = [config.params.folder_id]
      }

      // Multipart upload
      const boundary = '---modular9-upload-boundary'
      const body = [
        `--${boundary}`,
        'Content-Type: application/json; charset=UTF-8',
        '',
        JSON.stringify(metadata),
        `--${boundary}`,
        `Content-Type: ${mimeType}`,
        '',
        content,
        `--${boundary}--`,
      ].join('\r\n')

      return apiCall('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': `multipart/related; boundary=${boundary}`,
        },
        body,
      }, signal, timeout)
    }

    case 'append_to_doc':
      return apiCall(`https://docs.googleapis.com/v1/documents/${config.params.doc_id}:batchUpdate`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          requests: [{
            insertText: { endOfSegmentLocation: {}, text: '\n' + content },
          }],
        }),
      }, signal, timeout)

    default:
      return { success: false, data: null, raw: `Unknown Google Drive action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// Google JWT auth (minimal, no external deps)
// ---------------------------------------------------------------------------

export async function executeGmail(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const accessToken = config.auth.token
  if (!accessToken) return { success: false, data: null, raw: 'Gmail access token is required' }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
  }

  switch (config.action) {
    case 'send_email': {
      const to = config.params.to
      const subject = config.params.subject || 'Modular9 Workflow Output'
      const body = upstream || config.params.body || ''

      const rawMessage = [
        `To: ${to}`,
        `Subject: ${subject}`,
        'Content-Type: text/plain; charset=utf-8',
        '',
        body,
      ].join('\r\n')

      const encoded = btoa(unescape(encodeURIComponent(rawMessage)))
        .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

      return apiCall('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
        method: 'POST',
        headers,
        body: JSON.stringify({ raw: encoded }),
      }, signal, timeout)
    }

    case 'create_draft': {
      const to = config.params.to
      const subject = config.params.subject || 'Modular9 Draft'
      const body = upstream || config.params.body || ''

      const rawMessage = [
        `To: ${to}`,
        `Subject: ${subject}`,
        'Content-Type: text/plain; charset=utf-8',
        '',
        body,
      ].join('\r\n')

      const encoded = btoa(unescape(encodeURIComponent(rawMessage)))
        .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

      return apiCall('https://gmail.googleapis.com/gmail/v1/users/me/drafts', {
        method: 'POST',
        headers,
        body: JSON.stringify({ message: { raw: encoded } }),
      }, signal, timeout)
    }

    case 'list_threads': {
      const query = config.params.query || ''
      const maxResults = config.params.maxResults || '10'
      const qs = new URLSearchParams({ maxResults, ...(query ? { q: query } : {}) })
      return apiCall(`https://gmail.googleapis.com/gmail/v1/users/me/threads?${qs}`, {
        method: 'GET',
        headers,
      }, signal, timeout)
    }

    case 'get_thread':
      if (!config.params.threadId) return { success: false, data: null, raw: 'Thread ID is required' }
      return apiCall(`https://gmail.googleapis.com/gmail/v1/users/me/threads/${config.params.threadId}`, {
        method: 'GET',
        headers,
      }, signal, timeout)

    default:
      return { success: false, data: null, raw: `Unknown Gmail action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// Outlook (Microsoft Graph API)
// TODO: Replace with OAuth flow in Phase 2
// ---------------------------------------------------------------------------
