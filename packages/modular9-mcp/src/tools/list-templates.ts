import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { apiFetch } from './api-client.js'

export function registerListTemplatesTool(server: McpServer): void {
  server.registerTool(
    'modular9_list_templates',
    {
      description:
        'List available workflow templates. Each template can be loaded to create a new workflow.',
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    async () => apiFetch('/api/templates')
  )
}
