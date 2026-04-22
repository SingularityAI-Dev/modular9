/**
 * Shared execution types for worker, API routes, and monitor UI.
 *
 * These types define the contract between the BullMQ worker, SSE stream,
 * and the browser-side execution monitor panel.
 */

// ---------------------------------------------------------------------------
// Status enums
// ---------------------------------------------------------------------------

/** Status of a full workflow run */
export type RunStatus = "pending" | "running" | "complete" | "error" | "cancelled"

/** Status of an individual node execution within a run */
export type NodeStatus = "pending" | "running" | "complete" | "error" | "skipped"

// ---------------------------------------------------------------------------
// Per-node log record
// ---------------------------------------------------------------------------

/**
 * Persisted log entry for a single node's execution.
 * Stored in executionHistory.nodeLogs as a JSONB array.
 */
export interface NodeLog {
  nodeId: string
  nodeName: string
  status: NodeStatus
  /** Input text this node received from the previous node (or initial payload) */
  input: string | null
  /** Full output text this node produced */
  output: string | null
  tokens: {
    prompt: number
    completion: number
  }
  durationMs: number
  /** Human-readable error message if status === 'error' */
  error: string | null
}

// ---------------------------------------------------------------------------
// SSE event shapes (worker → browser via Redis pub/sub → SSE route)
// ---------------------------------------------------------------------------

/**
 * Discriminated union of all execution events published by the worker
 * and consumed by the monitor panel via SSE.
 *
 * Each event has an `event` discriminator field.
 */
export type ExecutionEvent =
  | {
      event: "node:start"
      nodeId: string
      nodeName: string
      /** Input text this node will process (from upstream node or trigger payload) */
      input?: string | null
    }
  | {
      event: "node:chunk"
      nodeId: string
      /** Incremental text delta from LLM streaming */
      textDelta: string
    }
  | {
      event: "node:complete"
      nodeId: string
      /** Input text this node received (from upstream node or trigger payload) */
      input?: string | null
      output: string
      tokens: {
        prompt: number
        completion: number
      }
      durationMs: number
    }
  | {
      event: "node:error"
      nodeId: string
      /** Human-readable error message (already normalized via normalizeError) */
      error: string
    }
  | {
      event: "run:complete"
      runId: string
      totalTokens: {
        prompt: number
        completion: number
      }
      /** Look-ahead filter tokens tracked separately — NOT counted toward tokenCeiling (Pitfall 7) */
      lookAheadTokens?: {
        prompt: number
        completion: number
      }
    }
  | {
      event: "run:error"
      runId: string
      /** Human-readable error message for the overall run failure */
      error: string
    }
  | {
      event: "run:cancelled"
      runId: string
    }
  | {
      event: "node:contract-violation"
      nodeId: string
      /** Which contract fields failed validation */
      errors: Array<{ field: string; message: string }>
    }
  | {
      event: "edge:filter:complete"
      /** React Flow edge ID */
      edgeId: string
      sourceNodeId: string
      targetNodeId: string
      /** Upstream output before filtering (may be truncated at 8K token ceiling) */
      rawInput: string
      /** Output after LLM filter (or raw input when no filter/schema) */
      filteredOutput: string
      tokens: {
        prompt: number
        completion: number
      }
      /** true = Redis cache hit (no LLM call made), false = LLM was called */
      fromCache: boolean
      /** Non-fatal diagnostic — e.g. "upstream-empty" when the upstream node produced no text and the filter short-circuited to passthrough. */
      warning?: string
    }
  | {
      event: "node:quality-gate"
      nodeId: string
      /** Whether all quality gates passed */
      passed: boolean
      /** Current attempt number */
      attemptNumber: number
      /** Action being taken: pass, retry, escalate, fallback, circuit-open */
      action: string
      /** Failed gates with names and messages */
      failures: Array<{ gateName: string; message: string; action: string }>
    }
  | {
      event: "node:circuit-breaker"
      nodeId: string
      /** Current circuit breaker state */
      state: string
      /** Consecutive failure count */
      failureCount: number
      /** Cooldown remaining in ms (0 if closed) */
      cooldownRemainingMs: number
    }
  | {
      event: "node:trace"
      nodeId: string
      /** Plugin ID for this node */
      pluginId: string
      /** Step-by-step reasoning trace */
      steps: Array<{
        stepName: string
        strategy: string | null
        dagLevel: number
        confidenceScore: number | null
        branchDecisions: Array<{
          condition: string
          selectedBranch: string
          alternativeBranches: string[]
          reason: string
        }>
        gateResults: Array<{
          gateName: string
          passed: boolean
          actionTaken: string | null
          attemptNumber: number
          failureMessage: string | null
        }>
        retryAttempts: number
        scaffoldInjected: boolean
      }>
      durationMs: number
      timestamp: number
    }
  | {
      event: "workflow:summary"
      runId: string
      summary: string
      /** ISO-8601 timestamp of when the summary was generated (DB summaryGeneratedAt field) */
      generatedAt: string
    }

// ---------------------------------------------------------------------------
// Per-edge filter log record (Phase 4 — look-ahead filter)
// ---------------------------------------------------------------------------

/**
 * Persisted log entry for a single edge's look-ahead filter execution.
 * Stored alongside NodeLog entries for full execution history.
 */
export interface EdgeFilterLog {
  edgeId: string
  sourceNodeId: string
  targetNodeId: string
  /** Upstream output received (may be truncated at 8K token ceiling) */
  rawInput: string
  /** Filtered output passed to the downstream node */
  filteredOutput: string
  tokens: {
    prompt: number
    completion: number
  }
  /** true = served from Redis cache (zero LLM cost), false = LLM was called */
  fromCache: boolean
}

// ---------------------------------------------------------------------------
// BullMQ job data payload
// ---------------------------------------------------------------------------

/**
 * Data stored in each BullMQ job when a workflow execution is enqueued.
 * Kept small — full node content comes from DB, not Redis storage.
 */
export interface ExecutionJobData {
  /** Matches executionHistory.id — used as the SSE channel key (run:{runId}) */
  runId: string
  workflowId: string
  userId: string
  /** Origin of this execution run */
  source: "manual" | "chat" | "cron" | "webhook"
  /** Per-run token ceiling — enforced by checkTokenLimit in limits.ts */
  tokenCeiling: number
  /** Wall-clock timeout in minutes — enforced via AbortController */
  timeoutMinutes: number
  /** React Flow nodes array (serialized canvas) */
  nodes: unknown[]
  /** React Flow edges array (serialized canvas) */
  edges: unknown[]
  /** Optional payload from webhook or chat trigger */
  payload?: unknown
  /** User's operating jurisdiction — used for silent compliance prefix injection */
  jurisdiction?: string | null
  /** Phase 32: Node ID to retry from — nodes before this in topological order use cachedOutputs */
  retryFromNodeId?: string
  /** Phase 32: Map of nodeId → output text from a prior successful run, used during retry */
  cachedOutputs?: Record<string, string>
}
