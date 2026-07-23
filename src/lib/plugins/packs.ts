/**
 * Plugin Packs — named bundles of plugins for sidebar and dropdown grouping.
 *
 * Each pack has a display name, icon (Lucide), accent color, and ordered list
 * of plugin IDs.  This is the single source of truth — UI components read from
 * here; no pack data is hardcoded in JSX.
 *
 * To reassign a plugin, move its ID between arrays.
 * To add a new pack, append to PLUGIN_PACKS and PACK_ORDER.
 */

export interface PluginPack {
  /** Machine-readable slug (used as map key and collapse-state key) */
  id: string
  /** Human-readable name shown in sidebar and dropdowns */
  label: string
  /** Lucide icon name (must exist in the ICON_MAP of consuming components) */
  icon: string
  /** Hex accent color for the pack header strip / badge */
  color: string
  /** Ordered list of plugin IDs belonging to this pack */
  pluginIds: string[]
}

// ---- Pack definitions ----

export const PLUGIN_PACKS: PluginPack[] = [
  {
    id: 'dev-pack',
    label: 'DevPack',
    icon: 'code',
    color: '#22c55e',
    pluginIds: [
      'code-review',
      'pr-review',
      'test-writer',
      'ship',
      'debugger',
      'bug-fix',
      'backend-architect',
      'engineering',
      'security-guidance',
      'commit-helper',
      'create-pr',
      'changelog-generator',
      'perf-optimizer',
      'audit-project',
      'documentation-generator',
      'feature-architect',
      'code-simplifier',
      'api-designer',
    ],
  },
  {
    id: 'growth-pack',
    label: 'GrowthPack',
    icon: 'trending-up',
    color: '#8b5cf6',
    pluginIds: [
      'marketing',
      'sales',
      'customer-support',
      'product-management',
      'design',
      'ads-optimizer',
    ],
  },
  {
    id: 'ops-pack',
    label: 'OpsPack',
    icon: 'settings-2',
    color: '#f59e0b',
    pluginIds: [
      'human-resources',
      'legal',
      'operations',
      'finance',
      'productivity',
      'enterprise-search',
      'data-analyst',
      'wealth-management',
    ],
  },
  {
    id: 'build-pack',
    label: 'BuildPack',
    icon: 'blocks',
    color: '#ec4899',
    pluginIds: [
      'frontend-design',
      'artifacts-builder',
      'theme-factory',
      'canvas-design',
      'design-md-specialist',
      'senior-frontend',
      'frontend-developer',
      'mcp-builder',
      'agent-sdk-dev',
      'connect-apps',
      'developer-growth',
      'skill-bus',
      'devops-engineer',
      'database-architect',
      'cloud-architect',
    ],
  },
  {
    id: 'content-pack',
    label: 'ContentPack',
    icon: 'pen-line',
    color: '#0ea5e9',
    pluginIds: [
      'ad-copywriter',
      'blog-writer',
      'article-writer',
      'email-copywriter',
      'newsletter-writer',
      'landing-page-copy',
      'seo-writer',
      'script-writer',
      'press-release',
      'case-study-writer',
    ],
  },
  {
    id: 'social-pack',
    label: 'SocialPack',
    icon: 'share-2',
    color: '#ec4899',
    pluginIds: [
      'instagram-copy',
      'linkedin-copy',
      'twitter-copy',
      'tiktok-scripts',
      'youtube-copy',
      'content-calendar',
      'community-manager',
      'hashtag-strategist',
    ],
  },
  {
    id: 'agency-pack',
    label: 'AgencyPack',
    icon: 'briefcase',
    color: '#a855f7',
    pluginIds: [
      'brief-interpreter',
      'campaign-planner',
      'brand-strategist',
      'client-report-writer',
      'creative-director',
      'pitch-deck-writer',
      'media-buyer',
      'brand-voice-keeper',
    ],
  },
  {
    id: 'media-pack',
    label: 'MediaPack',
    icon: 'newspaper',
    color: '#f59e0b',
    pluginIds: [
      'magazine-editor',
      'editorial-planner',
      'fact-checker',
      'headline-writer',
      'caption-writer',
      'layout-briefer',
      'subeditor',
      'interview-prep',
    ],
  },
  {
    id: 'creator-pack',
    label: 'CreatorPack',
    icon: 'video',
    color: '#ef4444',
    pluginIds: [
      'youtube-scripts',
      'podcast-show-notes',
      'video-hook-writer',
      'thumbnail-concept',
      'channel-strategy',
      'sponsorship-pitch',
      'merch-copy',
    ],
  },
  {
    id: 'security-pack',
    label: 'SecurityPack',
    icon: 'shield-check',
    color: '#ef4444',
    pluginIds: [
      'security-auditor',
      'dependency-scanner',
      'secrets-detector',
      'compliance-checker',
      'penetration-tester',
      'threat-modeler',
    ],
  },
  {
    id: 'data-pack',
    label: 'DataPack',
    icon: 'database',
    color: '#06b6d4',
    pluginIds: [
      'data-engineer',
      'ml-engineer',
      'vector-db-specialist',
      'data-pipeline-debugger',
      'analytics-engineer',
      'dataset-curator',
      'kb-verifier',
    ],
  },
  {
    id: 'web-dev-pack',
    label: 'WebDevPack',
    icon: 'globe',
    color: '#06b6d4',
    pluginIds: [
      'site-researcher',
      'design-director',
      'component-architect',
      'web-copywriter',
      'seo-strategist-web',
      'accessibility-auditor',
      'performance-auditor',
      'test-strategist',
    ],
  },
  {
    id: 'seo-pack',
    label: 'SEOPack',
    icon: 'search-code',
    color: '#16a34a',
    pluginIds: [
      'seo-strategist',
      'seo-writer',
      'seo-strategist-web',
      'seo-index-manager',
      'seo-performance-specialist',
      'seo-authority-specialist',
      'seo-health-monitor',
      'seo-onboarding-bot',
      'seo-competitive-analyst',
    ],
  },
]

/**
 * Connector plugin IDs — shown in the Connectors tab, not in sidebar packs.
 * These bypass the LLM and call service APIs directly.
 */
export const CONNECTOR_IDS: string[] = [
  'slack',
  'github',
  'notion',
  'hubspot',
  'zendesk',
  'google-drive',
  'knowledge-base',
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
]

/** Ordered pack IDs — controls render order in sidebar and dropdowns */
export const PACK_ORDER = PLUGIN_PACKS.map((p) => p.id)

/** Quick lookup: pluginId → pack */
export const PLUGIN_TO_PACK: Record<string, PluginPack> = {}
for (const pack of PLUGIN_PACKS) {
  for (const pid of pack.pluginIds) {
    PLUGIN_TO_PACK[pid] = pack
  }
}

/** Quick lookup: packId → pack definition */
export const PACK_BY_ID: Record<string, PluginPack> = {}
for (const pack of PLUGIN_PACKS) {
  PACK_BY_ID[pack.id] = pack
}
