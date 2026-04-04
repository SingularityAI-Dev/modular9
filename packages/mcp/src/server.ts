import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join, dirname } from 'node:path'
import { registerAllTools } from './tools/index.js'
import { registerAllResources } from './resources/index.js'

// Read version from package.json at startup (not build time)
const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)
const pkg = JSON.parse(
  readFileSync(join(__dirname, '../package.json'), 'utf8')
) as { version: string }

export function createServer(): McpServer {
  const server = new McpServer({
    name: 'logic-md',
    version: pkg.version,
  })
  registerAllTools(server)
  registerAllResources(server)
  return server
}
