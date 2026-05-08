import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { registerListWorkflowsTool } from './list-workflows.js'
import { registerGetWorkflowTool } from './get-workflow.js'
import { registerRunWorkflowTool } from './run-workflow.js'
import { registerGetExecutionStatusTool } from './get-execution-status.js'
import { registerListTemplatesTool } from './list-templates.js'
import { registerLoadTemplateTool } from './load-template.js'
import { registerListPacksTool } from './list-packs.js'
import { registerListPluginsTool } from './list-plugins.js'
import { registerListKnowledgeBasesTool } from './list-knowledge-bases.js'
import { registerGetKnowledgeBaseTool } from './get-knowledge-base.js'

export function registerAllTools(server: McpServer): void {
  registerListWorkflowsTool(server)
  registerGetWorkflowTool(server)
  registerRunWorkflowTool(server)
  registerGetExecutionStatusTool(server)
  registerListTemplatesTool(server)
  registerLoadTemplateTool(server)
  registerListPacksTool(server)
  registerListPluginsTool(server)
  registerListKnowledgeBasesTool(server)
  registerGetKnowledgeBaseTool(server)
}
