import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { apiFetch } from './api-client.js'

export function registerRunWorkflowTool(server: McpServer): void {
  server.registerTool(
    'modular9_run_workflow',
    {
      description:
        'Start a workflow execution. Returns a runId that can be polled for status via modular9_get_execution_status.',
      inputSchema: {
        workflowId: z.string().uuid().describe('The workflow UUID to execute'),
        triggerInput: z
          .string()
          .optional()
          .describe('Optional input payload for the workflow trigger'),
      },
      // Intentionally no annotations — this tool mutates state (creates an execution).
    },
    async ({ workflowId, triggerInput }) =>
      apiFetch('/api/executions', {
        method: 'POST',
        body: JSON.stringify({
          workflowId,
          source: 'manual',
          ...(triggerInput ? { payload: triggerInput } : {}),
        }),
      })
  )
}
