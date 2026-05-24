/**
 * Structured telemetry for LogicMD UX surfaces.
 *
 * JSON-line shape mirrors src/lib/knowledge-base/retriever.ts kb.retrieve emission
 * so existing log aggregation can ingest both event families uniformly.
 */

interface BaseFields {
  userId: string
  nodeId?: string
}

export function emitExampleLoaded(p: BaseFields & { exampleId: string; strategy: string; hadPriorConfig: boolean }) {
  console.log(JSON.stringify({ event: 'logic.example.loaded', ts: new Date().toISOString(), ...p }))
}

/**
 * Badge state is the display state, NOT the raw execution state.
 * Call site (specialist-node onClick) must map LogicExecutionState 'idle'
 * to 'none' (no logicConfig) or 'enabled' (logicConfig present) before
 * emitting. 'running' and 'failed' pass through unchanged.
 */
export function emitBadgeClicked(p: BaseFields & { state: 'none' | 'enabled' | 'running' | 'failed' }) {
  console.log(JSON.stringify({ event: 'logic.badge.clicked', ts: new Date().toISOString(), ...p }))
}

export function emitTabOpened(p: BaseFields & { source: 'badge' | 'dialog' | 'deeplink' }) {
  console.log(JSON.stringify({ event: 'logic.tab.opened', ts: new Date().toISOString(), ...p }))
}

export function emitConfigCleared(p: BaseFields & { priorStrategy: string }) {
  console.log(JSON.stringify({ event: 'logic.config.cleared', ts: new Date().toISOString(), ...p }))
}

export function emitExampleParseError(p: { userId: string; exampleId: string; error: string }) {
  console.log(JSON.stringify({ event: 'logic.example.parse_error', ts: new Date().toISOString(), ...p }))
}
