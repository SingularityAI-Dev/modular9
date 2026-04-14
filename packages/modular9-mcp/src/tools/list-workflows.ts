import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { apiFetch } from './api-client.js'

export function registerListWorkflowsTool(server: McpServer): void {
  server.registerTool(
    'modular9_list_workflows',
    {
      description: 'List all workflows for the authenticated Modular9 user.',
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    async () => apiFetch('/api/workflows')
  )
}
