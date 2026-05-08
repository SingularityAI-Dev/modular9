import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { apiFetch } from './api-client.js'

export function registerGetKnowledgeBaseTool(server: McpServer): void {
  server.registerTool(
    'modular9_get_knowledge_base',
    {
      description:
        'Get a knowledge base by ID, including its document list ordered by createdAt DESC.',
      inputSchema: {
        id: z.string().uuid().describe('The knowledge base UUID'),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ id }) => apiFetch(`/api/knowledge-bases/${id}`),
  )
}
