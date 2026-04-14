import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join, dirname } from 'node:path'
import { registerAllTools } from './tools/index.js'

// Read version from package.json at startup (not build time)
const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)
const pkg = JSON.parse(
  readFileSync(join(__dirname, '../package.json'), 'utf8')
) as { version: string }

export function createServer(): McpServer {
  const server = new McpServer({
    name: 'modular9',
    version: pkg.version,
  })
  // Initialize tool request handlers eagerly so tools/list responds with an
  // empty array even when no tools have been registered yet. McpServer wires
  // these handlers lazily on first .tool()/.registerTool() call — calling it
  // here ensures the server declares the capability from the start. Plan 04
  // will populate the tool set.
  ;(server as unknown as { setToolRequestHandlers(): void }).setToolRequestHandlers()
  registerAllTools(server)
  return server
}
