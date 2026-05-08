import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { apiFetch } from './api-client.js'

export function registerListKnowledgeBasesTool(server: McpServer): void {
  server.registerTool(
    'modular9_list_knowledge_bases',
    {
      description:
        'List all knowledge bases owned by the caller, with documentCount and chunkCount per row.',
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    async () => apiFetch('/api/knowledge-bases'),
  )
}
