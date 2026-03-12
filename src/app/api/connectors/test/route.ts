import { NextResponse } from 'next/server'
import { testConnectorAuth } from '@/lib/execution/connector-executor'

export async function POST(request: Request) {
  try {
    const { pluginId, auth } = await request.json()

    if (!pluginId || !auth) {
      return NextResponse.json({ ok: false, message: 'Missing pluginId or auth' }, { status: 400 })
    }

    const result = await testConnectorAuth(pluginId, auth)
    return NextResponse.json(result)
  } catch (err: any) {
    return NextResponse.json({ ok: false, message: err?.message ?? 'Test failed' }, { status: 500 })
  }
}
