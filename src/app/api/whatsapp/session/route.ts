import { NextRequest, NextResponse } from 'next/server'
import {
  startSession,
  getSessionStatus,
  sendMessage,
  disconnectSession,
  listSessions,
} from '@/lib/whatsapp/session-manager'

/**
 * POST /api/whatsapp/session
 *
 * Actions:
 * - { action: 'link',       sessionId: string }              → Start session & get QR
 * - { action: 'status',     sessionId: string }              → Check session status
 * - { action: 'send',       sessionId: string, to, text }    → Send message
 * - { action: 'disconnect', sessionId: string, delete: bool } → Disconnect
 * - { action: 'list' }                                       → List all sessions
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { action, sessionId } = body

    switch (action) {
      case 'link': {
        if (!sessionId) return NextResponse.json({ error: 'sessionId required' }, { status: 400 })
        const result = await startSession(sessionId)
        return NextResponse.json(result)
      }

      case 'status': {
        if (!sessionId) return NextResponse.json({ error: 'sessionId required' }, { status: 400 })
        const status = getSessionStatus(sessionId)
        return NextResponse.json(status)
      }

      case 'send': {
        if (!sessionId) return NextResponse.json({ error: 'sessionId required' }, { status: 400 })
        const { to, text } = body
        if (!to || !text) return NextResponse.json({ error: 'to and text required' }, { status: 400 })
        const result = await sendMessage(sessionId, to, text)
        return NextResponse.json(result)
      }

      case 'disconnect': {
        if (!sessionId) return NextResponse.json({ error: 'sessionId required' }, { status: 400 })
        const result = await disconnectSession(sessionId, body.delete === true)
        return NextResponse.json(result)
      }

      case 'list': {
        const sessions = listSessions()
        return NextResponse.json({ sessions })
      }

      default:
        return NextResponse.json({ error: `Unknown action: ${action}` }, { status: 400 })
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal error'
    console.error('[whatsapp/session]', err)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
