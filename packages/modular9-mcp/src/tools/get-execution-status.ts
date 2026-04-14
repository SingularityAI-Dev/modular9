import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { apiFetch } from './api-client.js'

export function registerGetExecutionStatusTool(server: McpServer): void {
  server.registerTool(
    'modular9_get_execution_status',
    {
      description: 'Get the status and logs of a workflow execution by run ID.',
      inputSchema: {
        runId: z.string().uuid().describe('The execution run UUID'),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ runId }) => apiFetch(`/api/executions/${runId}`)
  )
}
