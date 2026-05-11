'use client'
import { useEffect, useRef, useState } from 'react'
import type { KbDocStatus } from './kb-status-badge'

interface KbProgressEvent {
  event: 'document:queued' | 'document:processing' | 'document:indexed' | 'document:failed'
  documentId: string
  kbId: string
  progress?: number
  chunkCount?: number
  errorMessage?: string
}

export interface KbStatusInfo {
  status: KbDocStatus
  chunkCount?: number | null
  errorMessage?: string | null
}

const STALENESS_THRESHOLD_MS = 3000

/**
 * Subscribe to /api/knowledge-bases/[kbId]/events and merge progress events
 * into a Record<documentId, KbStatusInfo>. Mirrors useExecutionStream:
 * - visibility-aware reconnect (pause on hidden, reconnect on visible if stale)
 * - Last-Event-ID resume via ?lastEventId=N (Phase 27 D-21)
 * - EventSource closed on unmount (D-13)
 */
export function useKbStatusStream(
  kbId: string,
  initial: Record<string, KbStatusInfo>,
): Record<string, KbStatusInfo> {
  const [statuses, setStatuses] = useState<Record<string, KbStatusInfo>>(initial)
  const esRef = useRef<EventSource | null>(null)
  const lastEventIdRef = useRef<number>(-1)
  const lastEventReceivedAtRef = useRef<number>(0)

  useEffect(() => {
    // Re-seed when initial changes (e.g., RSC refresh after upload)
    setStatuses(initial)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial])

  useEffect(() => {
    if (!kbId) return

    const close = () => {
      if (esRef.current) {
        esRef.current.close()
        esRef.current = null
      }
    }

    const applyEvent = (raw: MessageEvent) => {
      lastEventReceivedAtRef.current = Date.now()
      if (raw.lastEventId) {
        const parsed = parseInt(raw.lastEventId, 10)
        if (Number.isFinite(parsed)) lastEventIdRef.current = parsed
      }
      let payload: KbProgressEvent
      try {
        payload = JSON.parse(raw.data as string) as KbProgressEvent
      } catch {
        return
      }
      const docId = payload.documentId
      if (!docId) return

      let newStatus: KbDocStatus
      switch (payload.event) {
        case 'document:queued':
          newStatus = 'queued'
          break
        case 'document:processing':
          newStatus = 'processing'
          break
        case 'document:indexed':
          newStatus = 'indexed'
          break
        case 'document:failed':
          newStatus = 'failed'
          break
        default:
          return
      }

      setStatuses((prev) => ({
        ...prev,
        [docId]: {
          status: newStatus,
          chunkCount: payload.chunkCount ?? prev[docId]?.chunkCount,
          errorMessage: payload.errorMessage ?? prev[docId]?.errorMessage,
        },
      }))
    }

    const connect = () => {
      close()
      const url =
        lastEventIdRef.current >= 0
          ? `/api/knowledge-bases/${kbId}/events?lastEventId=${lastEventIdRef.current}`
          : `/api/knowledge-bases/${kbId}/events`
      // Same-origin EventSource sends cookies automatically; no withCredentials needed.
      const es = new EventSource(url)
      esRef.current = es

      // Phase 27 D-21: listen on both default 'message' event and named events
      es.addEventListener('message', applyEvent)
      es.addEventListener('document:queued', applyEvent)
      es.addEventListener('document:processing', applyEvent)
      es.addEventListener('document:indexed', applyEvent)
      es.addEventListener('document:failed', applyEvent)

      es.onerror = () => {
        // Browser auto-reconnects on transient errors.
        // Visibility handler handles stale connections on tab return.
      }
    }

    connect()

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        // Leave EventSource open; rely on stale-check on next visible.
        return
      }
      // Visible: reconnect if last event was more than STALENESS_THRESHOLD_MS ago
      const sinceLast = Date.now() - lastEventReceivedAtRef.current
      if (sinceLast > STALENESS_THRESHOLD_MS) {
        connect()
      }
    }

    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange)
      close()
    }
  }, [kbId])

  return statuses
}
