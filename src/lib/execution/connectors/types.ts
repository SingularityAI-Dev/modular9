/**
 * Connector contracts: the id list, the config/result shapes, and the
 *
 * executor signature every connector module implements.
 *
 * CONNECTOR_PLUGIN_IDS stays the SSOT for what counts as a connector node;
 * the Composer catalog, the DAG engine, and the registry all read it.
 */



export const CONNECTOR_PLUGIN_IDS = [
  'github',
  'slack',
  'notion',
  'hubspot',
  'zendesk',
  'google-drive',
  'gmail',
  'outlook',
  'mailchimp',
  'sendgrid',
  'mailerlite',
  'klaviyo',
  'webhook',
  'twitter',
  'linkedin-connector',
  'instagram',
  'youtube-connector',
  'facebook-pages',
  'supabase',
  'storyforge-renderer',
  'firecrawl',
  'stitch',
  'claude-code',
  'browserbase',
  'vercel-connector',
  'whatsapp',
  'telegram',
  'discord',
  'clickup',
  'noyz-machine',
  'neon',
  'upstash',
  'elevenlabs',
  'trigger-dev',
  'render',
  'openclaw',
  'notebooklm',
  'vertex-ai',
  'google-search-console',
  'google-pagespeed',
  'google-indexing',
  'google-knowledge-graph',
  'google-safe-browsing',
  'google-site-verification',
  'ahrefs-connector',
  'semrush-connector',
] as const

export type ConnectorPluginId = (typeof CONNECTOR_PLUGIN_IDS)[number]

export interface ConnectorConfig {
  action: string
  auth: Record<string, string>
  params: Record<string, string>
}

export interface ConnectorResult {
  success: boolean
  data: unknown
  raw: string
}

// ---------------------------------------------------------------------------
// Main dispatcher
// ---------------------------------------------------------------------------


/**
 * Every connector executor has this shape. The registry maps a plugin id to
 * one of these, which is what lets the dispatcher be a table lookup instead
 * of a 100-line switch.
 */
export type ConnectorExecutor = (
  config: ConnectorConfig,
  upstream: string,
  signal?: AbortSignal,
  timeout?: number
) => Promise<ConnectorResult>
