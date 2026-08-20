import { NextRequest, NextResponse } from 'next/server'
import { resolveAuthenticatedUserId } from '@/lib/api-key-auth'
import { checkWhatsAppSendLimit } from '@/lib/whatsapp/rate-limit'
import {
  startSession,
  getSessionStatus,
  sendMessage,
  disconnectSession,
  listSessions,
  isValidSessionId,
  getSessionOwner,
  claimSession,
} from '@/lib/whatsapp/session-manager'

/**
 * POST /api/whatsapp/session
 *
 * Auth: Bearer API key or session cookie (resolveAuthenticatedUserId).
 * Sessions are owned by the user who links them (owner.json in the session dir);
 * an unowned (legacy) session is claimed by the first authenticated toucher.
 * Ownership mismatch returns 404 (never confirm another user's session exists).
 *
 * Actions:
 * - { action: 'link',       sessionId: string }              → Start session & get QR
 * - { action: 'status',     sessionId: string }              → Check session status
 * - { action: 'send',       sessionId: string, to, text }    → Send message (rate-limited)
 * - { action: 'disconnect', sessionId: string, delete: bool } → Disconnect
 * - { action: 'list' }                                       → List caller's sessions
 */
/**
 * Validation + ownership guard for session-scoped actions. Rejects other
 * users' sessions as not-found; unowned sessions are claimable.
 * Returns the error response, or null when access is allowed.
 */
function guardSessionAccess(sessionId: string | undefined, userId: string): NextResponse | null {
  if (!sessionId) return NextResponse.json({ error: 'sessionId required' }, { status: 400 })
  if (!isValidSessionId(sessionId)) {
    return NextResponse.json(
      { error: 'Invalid sessionId: must match [A-Za-z0-9_-]{1,64}' },
      { status: 400 },
    )
  }
  const owner = getSessionOwner(sessionId)
  if (owner && owner !== userId) {
    return NextResponse.json({ error: 'Session not found' }, { status: 404 })
  }
  return null
}

/** Rate-limited message send. */
async function handleSend(
  sessionId: string,
  userId: string,
  { to, text }: { to?: string; text?: string },
): Promise<NextResponse> {
  if (!to || !text) return NextResponse.json({ error: 'to and text required' }, { status: 400 })
  const rate = await checkWhatsAppSendLimit(userId)
  if (!rate.ok) {
    return NextResponse.json(rate.body, { status: rate.status, headers: rate.headers })
  }
  const result = await sendMessage(sessionId, to, text)
  return NextResponse.json(result)
}

export async function POST(req: NextRequest) {
  const auth = await resolveAuthenticatedUserId(req)
  if ('response' in auth) return auth.response
  const { userId } = auth

  try {
    const body = await req.json()
    const { action, sessionId } = body as { action?: string; sessionId?: string }

    if (action !== 'list') {
      const guard = guardSessionAccess(sessionId, userId)
      if (guard) return guard
    }

    switch (action) {
      case 'link': {
        claimSession(sessionId!, userId)
        const result = await startSession(sessionId!)
        return NextResponse.json(result)
      }

      case 'status': {
        const status = getSessionStatus(sessionId!)
        return NextResponse.json(status)
      }

      case 'send':
        return handleSend(sessionId!, userId, body as { to?: string; text?: string })

      case 'disconnect': {
        const result = await disconnectSession(sessionId!, body.delete === true)
        return NextResponse.json(result)
      }

      case 'list': {
        const sessions = listSessions().filter((s) => getSessionOwner(s.id) === userId)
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
