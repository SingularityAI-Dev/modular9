import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { apiFetch } from './api-client.js'

/**
 * Static pack metadata — mirrors PLUGIN_PACKS from src/lib/plugins/packs.ts.
 *
 * Pack definitions are static per codebase version (not per-user), so we
 * hardcode them here rather than calling a ?grouped=true endpoint. If packs
 * change in src/lib/plugins/packs.ts, update this list and rebuild the MCP.
 */
const PACK_METADATA: Array<{ id: string; label: string; pluginIds: string[] }> = [
  {
    id: 'dev-pack',
    label: 'DevPack',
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
    pluginIds: [
      'marketing',
      'sales',
      'customer-support',
      'product-management',
      'design',
      'seo-strategist',
      'ads-optimizer',
    ],
  },
  {
    id: 'ops-pack',
    label: 'OpsPack',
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
    pluginIds: [
      'frontend-design',
      'artifacts-builder',
      'theme-factory',
      'canvas-design',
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
    pluginIds: [
      'data-engineer',
      'ml-engineer',
      'vector-db-specialist',
      'data-pipeline-debugger',
      'analytics-engineer',
      'dataset-curator',
    ],
  },
  {
    id: 'web-dev-pack',
    label: 'WebDevPack',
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
]

export function registerListPacksTool(server: McpServer): void {
  server.registerTool(
    'modular9_list_packs',
    {
      description:
        'List plugin packs with their grouped plugins. Each pack is a themed collection of specialist plugins.',
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    async () => {
      const result = await apiFetch('/api/plugins')
      if (result.isError) return result

      // Parse the flat plugin list and group by pack
      try {
        const plugins = JSON.parse(result.content[0].text) as Array<{
          id: string
          name?: string
          description?: string
        }>
        const pluginMap = new Map(plugins.map((p) => [p.id, p]))

        const packs = PACK_METADATA.map((pack) => ({
          id: pack.id,
          label: pack.label,
          plugins: pack.pluginIds.map((pid) => pluginMap.get(pid)).filter(Boolean),
        }))

        return {
          content: [{ type: 'text' as const, text: JSON.stringify(packs, null, 2) }],
        }
      } catch {
        // Fallback to raw plugin list if response shape is unexpected.
        return result
      }
    }
  )
}
