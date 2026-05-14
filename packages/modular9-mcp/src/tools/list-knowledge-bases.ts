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
    async () => {
      if (process.env.ENABLE_KNOWLEDGE_BASE !== 'true') {
        return {
          content: [
            {
              type: 'text' as const,
              text: 'Knowledge Base feature is currently disabled on this Modular9 instance.',
            },
          ],
          isError: true,
        }
      }
      return apiFetch('/api/knowledge-bases')
    },
  )
}
