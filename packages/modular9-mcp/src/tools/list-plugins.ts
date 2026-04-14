import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { apiFetch } from './api-client.js'

export function registerListPluginsTool(server: McpServer): void {
  server.registerTool(
    'modular9_list_plugins',
    {
      description: 'List all available plugins (flat list). Use modular9_list_packs for grouped view.',
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    async () => apiFetch('/api/plugins')
  )
}
