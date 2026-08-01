/**
 * SEO data connectors: Ahrefs and SEMrush.
 *
 */

import type { ConnectorConfig, ConnectorResult } from "./types"
import { apiCall } from "./http"

export async function executeAhrefs(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const token = config.auth.token
  if (!token) return { success: false, data: null, raw: 'Ahrefs API Bearer Token is required' }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/json',
  }

  const target = upstream || config.params.target || ''

  switch (config.action) {
    case 'get_backlinks': {
      if (!target) return { success: false, data: null, raw: 'Target domain or URL is required' }
      const limit = config.params.limit || '50'
      const mode = config.params.mode || 'domain' // domain, prefix, exact
      const params = new URLSearchParams({ target, limit, mode, output: 'json', select: 'url_from,url_to,ahrefs_rank,domain_rating_source,anchor,first_seen,last_seen' })
      return apiCall(`https://api.ahrefs.com/v3/site-explorer/all-backlinks?${params}`, {
        method: 'GET',
        headers,
      }, signal, timeout)
    }

    case 'get_domain_rating': {
      if (!target) return { success: false, data: null, raw: 'Target domain is required' }
      const params = new URLSearchParams({ target, output: 'json' })
      return apiCall(`https://api.ahrefs.com/v3/site-explorer/domain-rating?${params}`, {
        method: 'GET',
        headers,
      }, signal, timeout)
    }

    case 'get_keywords': {
      if (!target) return { success: false, data: null, raw: 'Target domain is required' }
      const limit = config.params.limit || '50'
      const country = config.params.country || 'us'
      const params = new URLSearchParams({ target, limit, country, output: 'json', select: 'keyword,position,volume,difficulty,traffic,url' })
      return apiCall(`https://api.ahrefs.com/v3/site-explorer/organic-keywords?${params}`, {
        method: 'GET',
        headers,
      }, signal, timeout)
    }

    case 'get_competitors': {
      if (!target) return { success: false, data: null, raw: 'Target domain is required' }
      const limit = config.params.limit || '20'
      const country = config.params.country || 'us'
      const params = new URLSearchParams({ target, limit, country, output: 'json' })
      return apiCall(`https://api.ahrefs.com/v3/site-explorer/competitors?${params}`, {
        method: 'GET',
        headers,
      }, signal, timeout)
    }

    default:
      return { success: false, data: null, raw: `Unknown Ahrefs action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// SEMrush
// ---------------------------------------------------------------------------

export async function executeSEMrush(
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
): Promise<ConnectorResult> {
  const apiKey = config.auth.api_key
  if (!apiKey) return { success: false, data: null, raw: 'SEMrush API Key is required' }

  const domain = upstream || config.params.domain || ''

  switch (config.action) {
    case 'domain_overview': {
      if (!domain) return { success: false, data: null, raw: 'Domain is required' }
      const database = config.params.database || 'us'
      const params = new URLSearchParams({
        type: 'domain_ranks',
        key: apiKey,
        export_columns: 'Dn,Rk,Or,Ot,Oc,Ad,At,Ac',
        domain,
        database,
      })
      return apiCall(`https://api.semrush.com/?${params}`, {
        method: 'GET',
      }, signal, timeout)
    }

    case 'keyword_research': {
      const keyword = config.params.keyword || upstream || ''
      if (!keyword) return { success: false, data: null, raw: 'Keyword is required' }
      const database = config.params.database || 'us'
      const params = new URLSearchParams({
        type: 'phrase_all',
        key: apiKey,
        export_columns: 'Ph,Nq,Cp,Co,Nr,Td',
        phrase: keyword,
        database,
      })
      return apiCall(`https://api.semrush.com/?${params}`, {
        method: 'GET',
      }, signal, timeout)
    }

    case 'backlink_audit': {
      if (!domain) return { success: false, data: null, raw: 'Domain is required' }
      const params = new URLSearchParams({
        type: 'backlinks_overview',
        key: apiKey,
        target: domain,
        target_type: 'root_domain',
        export_columns: 'total,domains_num,urls_num,ips_num,follows_num,nofollows_num,texts_num,images_num',
      })
      return apiCall(`https://api.semrush.com/analytics/v1/?${params}`, {
        method: 'GET',
      }, signal, timeout)
    }

    case 'position_tracking': {
      if (!domain) return { success: false, data: null, raw: 'Domain is required' }
      const database = config.params.database || 'us'
      const params = new URLSearchParams({
        type: 'domain_organic',
        key: apiKey,
        export_columns: 'Ph,Po,Pp,Pd,Nq,Cp,Ur,Tg,Tr,Tc',
        domain,
        database,
        display_limit: config.params.limit || '50',
      })
      return apiCall(`https://api.semrush.com/?${params}`, {
        method: 'GET',
      }, signal, timeout)
    }

    default:
      return { success: false, data: null, raw: `Unknown SEMrush action: ${config.action}` }
  }
}

// ---------------------------------------------------------------------------
// Google JWT auth with configurable scopes
// ---------------------------------------------------------------------------
