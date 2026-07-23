import { NextResponse } from 'next/server'
import { resolveAuthenticatedUserId } from '@/lib/api-key-auth'
import { testConnectorAuth } from '@/lib/execution/connector-executor'

export async function POST(request: Request) {
  const auth = await resolveAuthenticatedUserId(request)
  if ('response' in auth) return auth.response

  try {
    const { pluginId, auth: connectorAuth } = await request.json()

    if (!pluginId || !connectorAuth) {
      return NextResponse.json({ ok: false, message: 'Missing pluginId or auth' }, { status: 400 })
    }

    const result = await testConnectorAuth(pluginId, connectorAuth)
    return NextResponse.json(result)
  } catch (err: unknown) {
    // Upstream provider clients can embed request context (URLs, tokens) in
    // thrown messages; log server-side, return a generic message to the client.
    console.error('[connectors/test] auth test threw:', err)
    return NextResponse.json(
      { ok: false, message: 'Connector test failed. Check the server logs for details.' },
      { status: 500 }
    )
  }
}
