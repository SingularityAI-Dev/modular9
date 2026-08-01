/**
 * Google Cloud API connectors: Vertex AI, Search Console, PageSpeed,
 *
 * Indexing, Knowledge Graph, Safe Browsing, Site Verification.
 */

import type { ConnectorConfig, ConnectorResult } from "./types"
import { apiCall, mergedSignal } from "./http"
import { getGoogleAccessTokenWithScopes } from "./google-auth"

export async function executeVertexAI(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const apiKey = config.auth.api_key
  if (!apiKey) return { success: false, data: null, raw: 'Gemini API key is required' }

  const baseUrl = 'https://generativelanguage.googleapis.com/v1beta'
  const merged = mergedSignal(signal, timeout)
  const sig = merged.signal

  try {
  switch (config.action) {
    case 'generate_text': {
      const model = config.params.model || 'gemini-2.5-flash'
      const prompt = upstream || config.params.prompt || ''
      if (!prompt) return { success: false, data: null, raw: 'Prompt is required' }

      const systemInstruction = config.params.system_instruction || ''
      const temperature = config.params.temperature ? parseFloat(config.params.temperature) : undefined
      const maxTokens = config.params.max_tokens ? parseInt(config.params.max_tokens, 10) : undefined

      const body: Record<string, unknown> = {
        contents: [{ parts: [{ text: prompt }] }],
      }
      if (systemInstruction) {
        body.systemInstruction = { parts: [{ text: systemInstruction }] }
      }
      const generationConfig: Record<string, unknown> = {}
      if (temperature !== undefined) generationConfig.temperature = temperature
      if (maxTokens !== undefined) generationConfig.maxOutputTokens = maxTokens
      if (Object.keys(generationConfig).length > 0) body.generationConfig = generationConfig

      const res = await fetch(`${baseUrl}/models/${model}:generateContent?key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: sig,
      })
      const text = await res.text()
      let data: Record<string, unknown> = {}
      try { data = JSON.parse(text) } catch { /* keep empty */ }

      if (res.ok) {
        // Extract the generated text from the response
        const candidates = data.candidates as { content?: { parts?: { text?: string }[] } }[] | undefined
        const generatedText = candidates?.[0]?.content?.parts?.[0]?.text || ''
        return {
          success: true,
          data: { text: generatedText, model, usage: data.usageMetadata, full_response: data },
          raw: generatedText || text,
        }
      }
      return { success: false, data, raw: text }
    }

    case 'generate_image': {
      const model = config.params.model || 'imagen-3.0-generate-002'
      const prompt = upstream || config.params.prompt || ''
      if (!prompt) return { success: false, data: null, raw: 'Prompt is required' }

      const sampleCount = config.params.sample_count ? parseInt(config.params.sample_count, 10) : 1
      const aspectRatio = config.params.aspect_ratio || '1:1'

      const res = await fetch(`${baseUrl}/models/${model}:predict?key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          instances: [{ prompt }],
          parameters: { sampleCount, aspectRatio },
        }),
        signal: sig,
      })
      const text = await res.text()
      let data: Record<string, unknown> = {}
      try { data = JSON.parse(text) } catch { /* keep empty */ }

      if (res.ok) {
        return { success: true, data, raw: text }
      }
      return { success: false, data, raw: text }
    }

    case 'embed_text': {
      const model = config.params.model || 'text-embedding-005'
      const content = upstream || config.params.text || ''
      if (!content) return { success: false, data: null, raw: 'Text is required' }

      const res = await fetch(`${baseUrl}/models/${model}:embedContent?key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: `models/${model}`,
          content: { parts: [{ text: content }] },
        }),
        signal: sig,
      })
      const text = await res.text()
      let data: Record<string, unknown> = {}
      try { data = JSON.parse(text) } catch { /* keep empty */ }
      return { success: res.ok, data, raw: text }
    }

    case 'list_models': {
      const res = await fetch(`${baseUrl}/models?key=${apiKey}`, { signal: sig })
      const text = await res.text()
      let data: Record<string, unknown> = {}
      try { data = JSON.parse(text) } catch { /* keep empty */ }
      return { success: res.ok, data, raw: text }
    }

    case 'count_tokens': {
      const model = config.params.model || 'gemini-2.5-flash'
      const prompt = upstream || config.params.prompt || ''
      if (!prompt) return { success: false, data: null, raw: 'Prompt is required' }

      const res = await fetch(`${baseUrl}/models/${model}:countTokens?key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
        }),
        signal: sig,
      })
      const text = await res.text()
      let data: Record<string, unknown> = {}
      try { data = JSON.parse(text) } catch { /* keep empty */ }
      return { success: res.ok, data, raw: text }
    }

    default:
      return { success: false, data: null, raw: `Unknown Vertex AI action: ${config.action}` }
  }
  } finally {
    merged.cleanup()
  }
}

// ---------------------------------------------------------------------------
// Google Search Console
// ---------------------------------------------------------------------------

export async function executeGoogleSearchConsole(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const serviceAccountJson = config.auth.service_account_json
  if (!serviceAccountJson) {
    return { success: false, data: null, raw: 'Google Service Account JSON key is required' }
  }

  let sa: { client_email: string; private_key: string; token_uri: string }
  try {
    sa = JSON.parse(serviceAccountJson)
  } catch {
    return { success: false, data: null, raw: 'Invalid Service Account JSON' }
  }

  const accessToken = await getGoogleAccessTokenWithScopes(sa, ['https://www.googleapis.com/auth/webmasters.readonly', 'https://www.googleapis.com/auth/webmasters'], signal)
  if (!accessToken) {
    return { success: false, data: null, raw: 'Failed to obtain Google access token' }
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
  }

  const siteUrl = config.params.site_url || ''
  const encodedSiteUrl = encodeURIComponent(siteUrl)

  switch (config.action) {
    case 'query_analytics': {
      const startDate = config.params.start_date || new Date(Date.now() - 28 * 86400000).toISOString().slice(0, 10)
      const endDate = config.params.end_date || new Date().toISOString().slice(0, 10)
      const dimensions = config.params.dimensions ? config.params.dimensions.split(',').map((d) => d.trim()) : ['query', 'page']
      const rowLimit = parseInt(config.params.row_limit || '25', 10)

      return apiCall(`https://searchconsole.googleapis.com/webmasters/v3/sites/${encodedSiteUrl}/searchAnalytics/query`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          startDate,
          endDate,
          dimensions,
          rowLimit,
          ...(config.params.query_filter ? { dimensionFilterGroups: [{ filters: [{ dimension: 'query', expression: config.params.query_filter }] }] } : {}),
        }),
      }, signal, timeout)
    }

    case 'inspect_url': {
      const inspectionUrl = upstream || config.params.url || ''
      if (!inspectionUrl) return { success: false, data: null, raw: 'URL to inspect is required' }
      return apiCall('https://searchconsole.googleapis.com/v1/urlInspection/index:inspect', {
        method: 'POST',
        headers,
        body: JSON.stringify({ inspectionUrl, siteUrl }),
      }, signal, timeout)
    }

    case 'submit_sitemap': {
      const sitemapUrl = upstream || config.params.sitemap_url || ''
      if (!sitemapUrl) return { success: false, data: null, raw: 'Sitemap URL is required' }
      return apiCall(`https://searchconsole.googleapis.com/webmasters/v3/sites/${encodedSiteUrl}/sitemaps/${encodeURIComponent(sitemapUrl)}`, {
        method: 'PUT',
        headers,
      }, signal, timeout)
    }

    case 'list_sitemaps':
      return apiCall(`https://searchconsole.googleapis.com/webmasters/v3/sites/${encodedSiteUrl}/sitemaps`, {
        method: 'GET',
        headers,
      }, signal, timeout)

    default:
      return { success: false, data: null, raw: `Unknown Search Console action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// Google PageSpeed Insights
// ---------------------------------------------------------------------------

export async function executeGooglePageSpeed(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const apiKey = config.auth.api_key
  if (!apiKey) return { success: false, data: null, raw: 'Google API Key is required' }

  switch (config.action) {
    case 'analyze_url': {
      const url = upstream || config.params.url || ''
      if (!url) return { success: false, data: null, raw: 'URL to analyze is required' }
      const strategy = config.params.strategy || 'mobile'
      const categories = config.params.categories || 'performance,accessibility,best-practices,seo'
      const params = new URLSearchParams({
        url,
        key: apiKey,
        strategy,
      })
      categories.split(',').forEach((c) => params.append('category', c.trim().toUpperCase()))
      return apiCall(`https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${params}`, {
        method: 'GET',
      }, signal, timeout ?? 60_000) // PSI can take up to 60s
    }

    case 'get_cwv': {
      const url = upstream || config.params.url || ''
      if (!url) return { success: false, data: null, raw: 'URL is required' }
      const strategy = config.params.strategy || 'mobile'
      const params = new URLSearchParams({ url, key: apiKey, strategy, category: 'PERFORMANCE' })
      const result = await apiCall(`https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${params}`, {
        method: 'GET',
      }, signal, timeout ?? 60_000)
      if (!result.success) return result

      // Extract just the CWV metrics
      const data = result.data as Record<string, unknown>
      const lhr = (data as { lighthouseResult?: Record<string, unknown> }).lighthouseResult
      const audits = lhr?.audits as Record<string, { numericValue?: number; displayValue?: string }> | undefined
      const crux = (data as { loadingExperience?: Record<string, unknown> }).loadingExperience

      const cwv = {
        lab: {
          LCP: audits?.['largest-contentful-paint']?.displayValue,
          CLS: audits?.['cumulative-layout-shift']?.displayValue,
          TBT: audits?.['total-blocking-time']?.displayValue,
          FCP: audits?.['first-contentful-paint']?.displayValue,
          SI: audits?.['speed-index']?.displayValue,
        },
        field: crux,
        performanceScore: (lhr?.categories as Record<string, { score?: number }>)?.performance?.score,
      }
      return { success: true, data: cwv, raw: JSON.stringify(cwv, null, 2) }
    }

    case 'batch_analyze': {
      const urls = (upstream || config.params.urls || '').split('\n').map((u) => u.trim()).filter(Boolean)
      if (urls.length === 0) return { success: false, data: null, raw: 'At least one URL is required (newline-separated)' }
      const strategy = config.params.strategy || 'mobile'
      const results: Record<string, unknown>[] = []
      for (const url of urls.slice(0, 10)) { // Cap at 10 to avoid quota exhaustion
        const params = new URLSearchParams({ url, key: apiKey, strategy, category: 'PERFORMANCE' })
        const r = await apiCall(`https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${params}`, {
          method: 'GET',
        }, signal, timeout ?? 60_000)
        results.push({ url, success: r.success, data: r.success ? r.data : r.raw })
      }
      return { success: true, data: results, raw: JSON.stringify(results, null, 2) }
    }

    default:
      return { success: false, data: null, raw: `Unknown PageSpeed action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// Google Indexing API
// ---------------------------------------------------------------------------

export async function executeGoogleIndexing(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const serviceAccountJson = config.auth.service_account_json
  if (!serviceAccountJson) {
    return { success: false, data: null, raw: 'Google Service Account JSON key is required' }
  }

  let sa: { client_email: string; private_key: string; token_uri: string }
  try {
    sa = JSON.parse(serviceAccountJson)
  } catch {
    return { success: false, data: null, raw: 'Invalid Service Account JSON' }
  }

  const accessToken = await getGoogleAccessTokenWithScopes(sa, ['https://www.googleapis.com/auth/indexing'], signal)
  if (!accessToken) {
    return { success: false, data: null, raw: 'Failed to obtain Google access token' }
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
  }

  switch (config.action) {
    case 'submit_url': {
      const url = upstream || config.params.url || ''
      if (!url) return { success: false, data: null, raw: 'URL is required' }
      return apiCall('https://indexing.googleapis.com/v3/urlNotifications:publish', {
        method: 'POST',
        headers,
        body: JSON.stringify({ url, type: 'URL_UPDATED' }),
      }, signal, timeout)
    }

    case 'remove_url': {
      const url = upstream || config.params.url || ''
      if (!url) return { success: false, data: null, raw: 'URL is required' }
      return apiCall('https://indexing.googleapis.com/v3/urlNotifications:publish', {
        method: 'POST',
        headers,
        body: JSON.stringify({ url, type: 'URL_DELETED' }),
      }, signal, timeout)
    }

    case 'get_status': {
      const url = upstream || config.params.url || ''
      if (!url) return { success: false, data: null, raw: 'URL is required' }
      return apiCall(`https://indexing.googleapis.com/v3/urlNotifications/metadata?url=${encodeURIComponent(url)}`, {
        method: 'GET',
        headers,
      }, signal, timeout)
    }

    case 'batch_submit': {
      const urls = (upstream || config.params.urls || '').split('\n').map((u) => u.trim()).filter(Boolean)
      if (urls.length === 0) return { success: false, data: null, raw: 'At least one URL is required (newline-separated)' }
      const results: { url: string; success: boolean; raw: string }[] = []
      for (const url of urls.slice(0, 200)) { // API quota is typically 200/day
        const r = await apiCall('https://indexing.googleapis.com/v3/urlNotifications:publish', {
          method: 'POST',
          headers,
          body: JSON.stringify({ url, type: 'URL_UPDATED' }),
        }, signal, timeout)
        results.push({ url, success: r.success, raw: r.raw.slice(0, 200) })
      }
      return { success: true, data: results, raw: JSON.stringify(results, null, 2) }
    }

    default:
      return { success: false, data: null, raw: `Unknown Indexing API action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// Google Knowledge Graph Search
// ---------------------------------------------------------------------------

export async function executeGoogleKnowledgeGraph(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const apiKey = config.auth.api_key
  if (!apiKey) return { success: false, data: null, raw: 'Google API Key is required' }

  switch (config.action) {
    case 'search_entities': {
      const query = upstream || config.params.query || ''
      if (!query) return { success: false, data: null, raw: 'Search query is required' }
      const limit = config.params.limit || '10'
      const types = config.params.types || '' // e.g. 'Person,Organization'
      const params = new URLSearchParams({ query, key: apiKey, limit })
      if (types) params.set('types', types)
      return apiCall(`https://kgsearch.googleapis.com/v1/entities:search?${params}`, {
        method: 'GET',
      }, signal, timeout)
    }

    case 'get_entity': {
      const entityId = config.params.entity_id || ''
      if (!entityId) return { success: false, data: null, raw: 'Entity ID (MID) is required, e.g. /m/0d6lp' }
      const params = new URLSearchParams({ ids: entityId, key: apiKey })
      return apiCall(`https://kgsearch.googleapis.com/v1/entities:search?${params}`, {
        method: 'GET',
      }, signal, timeout)
    }

    default:
      return { success: false, data: null, raw: `Unknown Knowledge Graph action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// Google Safe Browsing
// ---------------------------------------------------------------------------

export async function executeGoogleSafeBrowsing(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const apiKey = config.auth.api_key
  if (!apiKey) return { success: false, data: null, raw: 'Google API Key is required' }

  switch (config.action) {
    case 'check_url': {
      const url = upstream || config.params.url || ''
      if (!url) return { success: false, data: null, raw: 'URL to check is required' }
      return apiCall(`https://safebrowsing.googleapis.com/v4/threatMatches:find?key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client: { clientId: 'modular9-seo', clientVersion: '1.0.0' },
          threatInfo: {
            threatTypes: ['MALWARE', 'SOCIAL_ENGINEERING', 'UNWANTED_SOFTWARE', 'POTENTIALLY_HARMFUL_APPLICATION'],
            platformTypes: ['ANY_PLATFORM'],
            threatEntryTypes: ['URL'],
            threatEntries: [{ url }],
          },
        }),
      }, signal, timeout)
    }

    case 'batch_check': {
      const urls = (upstream || config.params.urls || '').split('\n').map((u) => u.trim()).filter(Boolean)
      if (urls.length === 0) return { success: false, data: null, raw: 'At least one URL is required (newline-separated)' }
      const threatEntries = urls.slice(0, 500).map((url) => ({ url }))
      return apiCall(`https://safebrowsing.googleapis.com/v4/threatMatches:find?key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client: { clientId: 'modular9-seo', clientVersion: '1.0.0' },
          threatInfo: {
            threatTypes: ['MALWARE', 'SOCIAL_ENGINEERING', 'UNWANTED_SOFTWARE', 'POTENTIALLY_HARMFUL_APPLICATION'],
            platformTypes: ['ANY_PLATFORM'],
            threatEntryTypes: ['URL'],
            threatEntries,
          },
        }),
      }, signal, timeout)
    }

    case 'get_threat_lists':
      return apiCall(`https://safebrowsing.googleapis.com/v4/threatLists?key=${apiKey}`, {
        method: 'GET',
      }, signal, timeout)

    default:
      return { success: false, data: null, raw: `Unknown Safe Browsing action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// Google Site Verification
// ---------------------------------------------------------------------------

export async function executeGoogleSiteVerification(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const serviceAccountJson = config.auth.service_account_json
  if (!serviceAccountJson) {
    return { success: false, data: null, raw: 'Google Service Account JSON key is required' }
  }

  let sa: { client_email: string; private_key: string; token_uri: string }
  try {
    sa = JSON.parse(serviceAccountJson)
  } catch {
    return { success: false, data: null, raw: 'Invalid Service Account JSON' }
  }

  const accessToken = await getGoogleAccessTokenWithScopes(sa, ['https://www.googleapis.com/auth/siteverification'], signal)
  if (!accessToken) {
    return { success: false, data: null, raw: 'Failed to obtain Google access token' }
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
  }

  switch (config.action) {
    case 'get_token': {
      const siteUrl = upstream || config.params.site_url || ''
      const method = config.params.verification_method || 'META'
      if (!siteUrl) return { success: false, data: null, raw: 'Site URL is required' }
      return apiCall('https://www.googleapis.com/siteVerification/v1/token', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          site: { type: 'SITE', identifier: siteUrl },
          verificationMethod: method,
        }),
      }, signal, timeout)
    }

    case 'verify_site': {
      const siteUrl = upstream || config.params.site_url || ''
      const method = config.params.verification_method || 'META'
      if (!siteUrl) return { success: false, data: null, raw: 'Site URL is required' }
      return apiCall(`https://www.googleapis.com/siteVerification/v1/webResource?verificationMethod=${method}`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          site: { type: 'SITE', identifier: siteUrl },
        }),
      }, signal, timeout)
    }

    case 'list_verified':
      return apiCall('https://www.googleapis.com/siteVerification/v1/webResource', {
        method: 'GET',
        headers,
      }, signal, timeout)

    default:
      return { success: false, data: null, raw: `Unknown Site Verification action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// Ahrefs
// ---------------------------------------------------------------------------
