/**
 * WhatsApp Personal (Baileys) Session Manager
 *
 * Manages WhatsApp Web sessions via the Baileys library.
 * Sessions are stored locally on the host machine under .modular9/whatsapp-sessions/.
 * This module handles QR code generation, session persistence, and message sending
 * for personal WhatsApp accounts (non-Business API).
 */

import { join } from 'path'
import { mkdirSync, existsSync, rmSync, readdirSync, readFileSync, writeFileSync } from 'fs'
import { homedir } from 'os'

// Session directory — stored in user's home to persist across restarts
const SESSIONS_DIR = join(homedir(), '.modular9', 'whatsapp-sessions')

// Session ids become directory names under SESSIONS_DIR; anything outside this
// alphabet (slashes, dots, null bytes) is a path-traversal vector into join().
const SESSION_ID_RE = /^[A-Za-z0-9_-]{1,64}$/

export function isValidSessionId(sessionId: string): boolean {
  return typeof sessionId === 'string' && SESSION_ID_RE.test(sessionId)
}

function assertValidSessionId(sessionId: string): void {
  if (!isValidSessionId(sessionId)) {
    throw new Error('Invalid session id: must match [A-Za-z0-9_-]{1,64}')
  }
}

// Ownership metadata lives beside the Baileys credentials. Sessions created
// before ownership existed have no owner file; callers decide the claim policy.
const OWNER_FILE = 'owner.json'

export function getSessionOwner(sessionId: string): string | null {
  assertValidSessionId(sessionId)
  const ownerPath = join(SESSIONS_DIR, sessionId, OWNER_FILE)
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- sessionId validated by assertValidSessionId above; SESSION_ID_RE bars separators and dots
  if (!existsSync(ownerPath)) return null
  try {
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- same validated ownerPath as the existsSync check above
    const parsed = JSON.parse(readFileSync(ownerPath, 'utf8')) as { userId?: unknown }
    return typeof parsed.userId === 'string' && parsed.userId.length > 0 ? parsed.userId : null
  } catch {
    return null
  }
}

/** Record ownership. Throws if the session is already owned by another user. */
export function claimSession(sessionId: string, userId: string): void {
  assertValidSessionId(sessionId)
  const existing = getSessionOwner(sessionId)
  if (existing && existing !== userId) {
    throw new Error('Session is owned by another user')
  }
  const dir = ensureSessionDir(sessionId)
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- dir comes from ensureSessionDir, which re-validates sessionId before join()
  writeFileSync(join(dir, OWNER_FILE), JSON.stringify({ userId }), 'utf8')
}

// In-memory cache of active sockets
const activeSessions = new Map<string, {
  sock: unknown
  qr: string | null
  status: 'connecting' | 'qr' | 'connected' | 'disconnected'
  lastQrAt: number
}>()

/**
 * Ensure the sessions directory exists
 */
function ensureSessionDir(sessionId: string): string {
  assertValidSessionId(sessionId)
  const dir = join(SESSIONS_DIR, sessionId)
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- sessionId validated by assertValidSessionId on entry to ensureSessionDir
  mkdirSync(dir, { recursive: true })
  return dir
}

/**
 * Start a WhatsApp session and generate a QR code for linking.
 * Returns the QR code as a data-URL image string.
 */
export async function startSession(sessionId: string): Promise<{
  status: 'qr' | 'connected' | 'error'
  qrDataUrl?: string
  message: string
}> {
  assertValidSessionId(sessionId)
  // If already connected, return status
  const existing = activeSessions.get(sessionId)
  if (existing?.status === 'connected') {
    return { status: 'connected', message: 'Session already connected' }
  }

  // If we have a pending QR, return it
  if (existing?.status === 'qr' && existing.qr) {
    return { status: 'qr', qrDataUrl: existing.qr, message: 'Scan QR code with WhatsApp > Linked Devices > Link a Device' }
  }

  try {
    const { default: makeWASocket, useMultiFileAuthState, DisconnectReason } = await import('@whiskeysockets/baileys')
    const QRCode = await import('qrcode')

    const sessionDir = ensureSessionDir(sessionId)
    // Not a React hook despite the name: Baileys credential-store loader.
    // eslint-disable-next-line react-hooks/rules-of-hooks
    const { state, saveCreds } = await useMultiFileAuthState(sessionDir)

    const sock = makeWASocket({
      auth: state,
      printQRInTerminal: false, // We handle QR ourselves
      // Override stale hardcoded version in rc.9 (causes 405 Connection Failure)
      version: [2, 3000, 1034074495],
      browser: ['Chrome', 'macOS', '14.4.1'],
    })

    // Track session
    activeSessions.set(sessionId, {
      sock,
      qr: null,
      status: 'connecting',
      lastQrAt: 0,
    })

    return new Promise((resolve) => {
      let resolved = false

      sock.ev.on('creds.update', saveCreds)

      sock.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect, qr } = update as { connection?: string; lastDisconnect?: { error?: { output?: { statusCode?: number } } }; qr?: string }

        if (qr) {
          // Generate QR as data URL
          const qrDataUrl = await QRCode.toDataURL(qr, { width: 300, margin: 2 })
          const session = activeSessions.get(sessionId)
          if (session) {
            session.qr = qrDataUrl
            session.status = 'qr'
            session.lastQrAt = Date.now()
          }
          if (!resolved) {
            resolved = true
            resolve({
              status: 'qr',
              qrDataUrl,
              message: 'Scan QR code with WhatsApp > Linked Devices > Link a Device',
            })
          }
        }

        if (connection === 'close') {
          const statusCode = (lastDisconnect?.error as { output?: { statusCode?: number } })?.output?.statusCode
          const shouldReconnect = statusCode !== DisconnectReason.loggedOut
          const session = activeSessions.get(sessionId)
          if (session) session.status = 'disconnected'

          if (shouldReconnect) {
            // Auto-reconnect
            startSession(sessionId).catch(() => { /* silent */ })
          } else {
            // Logged out — clean up session
            activeSessions.delete(sessionId)
          }
        }

        if (connection === 'open') {
          const session = activeSessions.get(sessionId)
          if (session) {
            session.status = 'connected'
            session.qr = null
          }
          if (!resolved) {
            resolved = true
            resolve({ status: 'connected', message: 'WhatsApp connected successfully!' })
          }
        }
      })

      // Timeout after 60 seconds if no QR or connection
      setTimeout(() => {
        if (!resolved) {
          resolved = true
          resolve({ status: 'error', message: 'Timed out waiting for QR code (60s)' })
        }
      }, 60_000)
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error starting session'
    return { status: 'error', message }
  }
}

/**
 * Get the current status of a WhatsApp session
 */
export function getSessionStatus(sessionId: string): {
  status: 'connected' | 'qr' | 'connecting' | 'disconnected' | 'no_session'
  qrDataUrl?: string
} {
  assertValidSessionId(sessionId)
  const session = activeSessions.get(sessionId)
  if (!session) {
    // Check if we have stored credentials
    const sessionDir = join(SESSIONS_DIR, sessionId)
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- sessionId validated by assertValidSessionId on entry to getSessionStatus
    if (existsSync(join(sessionDir, 'creds.json'))) {
      return { status: 'disconnected' } // Has creds but not active
    }
    return { status: 'no_session' }
  }
  return {
    status: session.status as 'connected' | 'qr' | 'connecting' | 'disconnected',
    qrDataUrl: session.qr || undefined,
  }
}

/**
 * Send a message via an active WhatsApp session
 */
export async function sendMessage(
  sessionId: string,
  to: string,
  text: string,
): Promise<{ success: boolean; message: string; data?: unknown }> {
  assertValidSessionId(sessionId)
  const session = activeSessions.get(sessionId)
  if (!session || session.status !== 'connected') {
    return { success: false, message: 'Session not connected. Link device first via QR code.' }
  }

  try {
    const sock = session.sock as { sendMessage: (jid: string, content: { text: string }) => Promise<unknown> }
    // Normalize phone number to WhatsApp JID format
    const jid = to.includes('@') ? to : `${to.replace(/[^0-9]/g, '')}@s.whatsapp.net`
    const result = await sock.sendMessage(jid, { text })
    return { success: true, message: `Message sent to ${to}`, data: result }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to send message'
    return { success: false, message }
  }
}

/**
 * Send an image/document via an active WhatsApp session
 */
export async function sendMedia(
  sessionId: string,
  to: string,
  mediaUrl: string,
  caption?: string,
): Promise<{ success: boolean; message: string; data?: unknown }> {
  assertValidSessionId(sessionId)
  const session = activeSessions.get(sessionId)
  if (!session || session.status !== 'connected') {
    return { success: false, message: 'Session not connected. Link device first via QR code.' }
  }

  try {
    const sock = session.sock as { sendMessage: (jid: string, content: Record<string, unknown>) => Promise<unknown> }
    const jid = to.includes('@') ? to : `${to.replace(/[^0-9]/g, '')}@s.whatsapp.net`
    const result = await sock.sendMessage(jid, {
      image: { url: mediaUrl },
      caption: caption || '',
    })
    return { success: true, message: `Media sent to ${to}`, data: result }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to send media'
    return { success: false, message }
  }
}

/**
 * Disconnect and optionally delete a session
 */
export async function disconnectSession(
  sessionId: string,
  deleteCredentials = false
): Promise<{ success: boolean; message: string }> {
  assertValidSessionId(sessionId)
  const session = activeSessions.get(sessionId)
  if (session) {
    try {
      const sock = session.sock as { logout: () => Promise<void>; end: (reason: unknown) => void }
      if (deleteCredentials) {
        await sock.logout()
      } else {
        sock.end(undefined)
      }
    } catch { /* socket may already be closed */ }
    activeSessions.delete(sessionId)
  }

  if (deleteCredentials) {
    const sessionDir = join(SESSIONS_DIR, sessionId)
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- sessionId validated by assertValidSessionId on entry to disconnectSession; path confined to SESSIONS_DIR
    if (existsSync(sessionDir)) {
      rmSync(sessionDir, { recursive: true, force: true })
    }
    return { success: true, message: 'Session disconnected and credentials deleted' }
  }

  return { success: true, message: 'Session disconnected (credentials preserved for reconnect)' }
}

/**
 * List all stored sessions
 */
export function listSessions(): { id: string; hasCredentials: boolean; active: boolean; status: string }[] {
  const results: { id: string; hasCredentials: boolean; active: boolean; status: string }[] = []

  // Check stored sessions
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- SESSIONS_DIR is a module constant, no caller input
  if (existsSync(SESSIONS_DIR)) {
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- SESSIONS_DIR is a module constant, no caller input
    const dirs = readdirSync(SESSIONS_DIR, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)

    for (const id of dirs) {
      const active = activeSessions.has(id)
      results.push({
        id,
        // eslint-disable-next-line security/detect-non-literal-fs-filename -- id is a directory name read back off SESSIONS_DIR, not caller input
        hasCredentials: existsSync(join(SESSIONS_DIR, id, 'creds.json')),
        active,
        status: active ? (activeSessions.get(id)?.status || 'unknown') : 'inactive',
      })
    }
  }

  return results
}
