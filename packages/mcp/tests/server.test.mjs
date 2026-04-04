import { describe, it } from 'node:test'
import { strict as assert } from 'node:assert'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { createServer } from '../dist/server.js'

/**
 * Create a fully connected test client via InMemoryTransport.
 * Returns a Client that has completed MCP initialization handshake.
 */
async function createTestClient() {
  const server = createServer()
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
  await server.connect(serverTransport)
  const client = new Client({ name: 'test-client', version: '0.0.0' })
  await client.connect(clientTransport)
  return client
}

describe('MCP server integration', () => {
  it('server responds to initialize', async () => {
    const client = await createTestClient()
    assert.ok(client, 'client should be truthy after connect (initialize succeeds)')
  })

  it('tools/list returns an array', async () => {
    const client = await createTestClient()
    const result = await client.listTools()
    assert.ok(Array.isArray(result.tools), 'result.tools should be an array')
    // Phase 17 has zero tools registered
    assert.strictEqual(result.tools.length, 0, 'tools array should be empty in Phase 17')
  })

  it('resources/list returns an array', async () => {
    const client = await createTestClient()
    const result = await client.listResources()
    assert.ok(Array.isArray(result.resources), 'result.resources should be an array')
    // Phase 17 has zero resources registered
    assert.strictEqual(result.resources.length, 0, 'resources array should be empty in Phase 17')
  })

  it('server name is logic-md', async () => {
    const client = await createTestClient()
    const version = client.getServerVersion()
    assert.ok(version, 'server version info should exist')
    assert.ok(
      version?.name?.includes('logic-md'),
      `server name should include 'logic-md', got: ${version?.name}`
    )
  })
})
