import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { apiFetch } from './api-client.js'

export function registerGetWorkflowTool(server: McpServer): void {
  server.registerTool(
    'modular9_get_workflow',
    {
      description: 'Get a specific workflow by ID, including its canvas data (nodes and edges).',
      inputSchema: {
        id: z.string().uuid().describe('The workflow UUID'),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ id }) => apiFetch(`/api/workflows/${id}`)
  )
}
