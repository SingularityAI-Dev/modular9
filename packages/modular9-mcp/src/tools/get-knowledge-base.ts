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
    async ({ id }) => {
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
      return apiFetch(`/api/knowledge-bases/${id}`)
    },
  )
}
