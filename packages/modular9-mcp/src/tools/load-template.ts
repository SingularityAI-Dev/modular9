import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { apiFetch } from './api-client.js'

export function registerLoadTemplateTool(server: McpServer): void {
  server.registerTool(
    'modular9_load_template',
    {
      description: 'Create a new workflow from a template. Returns the created workflow.',
      inputSchema: {
        templateId: z.string().describe('Template slug (from modular9_list_templates)'),
        name: z.string().optional().describe('Optional custom name for the new workflow'),
      },
      // Intentionally no annotations — this tool mutates state (creates a workflow).
    },
    async ({ templateId, name }) =>
      apiFetch('/api/workflows', {
        method: 'POST',
        body: JSON.stringify({ templateId, ...(name ? { name } : {}) }),
      })
  )
}
