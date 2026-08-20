/**
 * Pure derivation for the stream -> store flag bridge.
 *
 * From an execution stream snapshot (LOGIC.md trace data + node logs) derive:
 * - per-node latest failed gate (LogicBadge signal; null = clear the badge)
 * - per-node NodeFlag arrays (gate failures + terminal execution errors)
 *
 * The hook (use-execution-flag-sync) applies the result to the canvas store;
 * everything decision-shaped lives here so it is unit-testable without React.
 */

import { actionSeverity, type NodeFlag } from '@/lib/canvas/execution-flags'
import type { TraceData } from '@/hooks/use-execution-stream'

export interface FlagSyncInput {
  traceData: Map<string, TraceData>
  nodeLogs: Array<{ nodeId: string; status: string; error?: string | null }>
  /** Node ids currently flagged in the store — flags are cleared for any not re-derived. */
  previouslyFlagged: Iterable<string>
}

export interface FlagSyncResult {
  /** nodeId -> latest failed gate name, or null when the badge must clear. */
  gateFailures: Map<string, string | null>
  /** Complete desired flag state, including empty arrays for stale nodes. */
  flags: Map<string, NodeFlag[]>
}

export function deriveFlagSync({ traceData, nodeLogs, previouslyFlagged }: FlagSyncInput): FlagSyncResult {
  const gateFailures = new Map<string, string | null>()
  const flagsMap = new Map<string, NodeFlag[]>()

  for (const [nodeId, td] of traceData) {
    // Latest failed gate: iterate steps newest-to-oldest, record the first
    // (latest) failure; a node with no failing gate clears its badge.
    let lastFailedGate: string | null = null
    for (let i = td.steps.length - 1; i >= 0; i--) {
      const step = td.steps[i]!
      const failed = step.gateResults.find((g) => !g.passed)
      if (failed) {
        lastFailedGate = failed.gateName
        break
      }
    }
    gateFailures.set(nodeId, lastFailedGate)

    // NodeFlag derivation: every failed gate result across all steps.
    const flags: NodeFlag[] = []
    for (const step of td.steps) {
      for (const gr of step.gateResults) {
        if (!gr.passed) {
          flags.push({
            gateName: gr.gateName,
            failureMessage: gr.failureMessage,
            actionTaken: gr.actionTaken,
            severity: actionSeverity(gr.actionTaken),
          })
        }
      }
    }
    flagsMap.set(nodeId, flags)
  }

  // Execution-error flags are appended after gate failures deliberately:
  // a node can have both gate failures and a terminal execution error.
  for (const log of nodeLogs) {
    if (log.status === 'error') {
      const existing = flagsMap.get(log.nodeId) ?? []
      flagsMap.set(log.nodeId, [
        ...existing,
        {
          gateName: 'execution',
          failureMessage: log.error ?? 'Node execution failed',
          actionTaken: null,
          severity: 'critical' as const,
        },
      ])
    }
  }

  // Clear flags for nodes no longer represented in this stream snapshot.
  for (const nodeId of previouslyFlagged) {
    if (!flagsMap.has(nodeId)) {
      flagsMap.set(nodeId, [])
    }
  }

  return { gateFailures, flags: flagsMap }
}
