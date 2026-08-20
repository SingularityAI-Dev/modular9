import { describe, it, expect } from "vitest"
import { deriveFlagSync } from "@/lib/canvas/execution-flag-sync"
import type { TraceData, TraceStepData } from "@/hooks/use-execution-stream"

// Characterization of the stream->store flag bridge extracted from
// canvas-shell.tsx lines 610-690 (remediation plan Phase 5). Synthetic trace
// data pins: latest-failed-gate selection, flag accumulation across steps,
// execution-error appending, and stale-flag clearing.

function step(gates: Array<{ name: string; passed: boolean; action?: string | null; msg?: string | null }>): TraceStepData {
  return {
    stepName: "s",
    strategy: null,
    dagLevel: 0,
    confidenceScore: null,
    branchDecisions: [],
    gateResults: gates.map((g, i) => ({
      gateName: g.name,
      passed: g.passed,
      actionTaken: g.action ?? null,
      attemptNumber: i + 1,
      failureMessage: g.msg ?? null,
    })),
    retryAttempts: 0,
    scaffoldInjected: false,
  }
}

function trace(nodeId: string, steps: TraceStepData[]): [string, TraceData] {
  return [nodeId, { nodeId, pluginId: "p", steps, durationMs: 1, timestamp: 1 }]
}

describe("deriveFlagSync", () => {
  it("records the LATEST failed gate (newest-to-oldest scan) and clears when none fail", () => {
    const { gateFailures } = deriveFlagSync({
      traceData: new Map([
        trace("n1", [
          step([{ name: "old-fail", passed: false }]),
          step([{ name: "new-fail", passed: false }]),
        ]),
        trace("n2", [step([{ name: "fine", passed: true }])]),
      ]),
      nodeLogs: [],
      previouslyFlagged: [],
    })
    expect(gateFailures.get("n1")).toBe("new-fail")
    expect(gateFailures.get("n2")).toBeNull()
  })

  it("collects every failed gate across all steps with severity from actionTaken", () => {
    const { flags } = deriveFlagSync({
      traceData: new Map([
        trace("n1", [
          step([
            { name: "g1", passed: false, action: "retry", msg: "too vague" },
            { name: "g2", passed: true },
          ]),
          step([{ name: "g3", passed: false, action: "escalate", msg: "still vague" }]),
        ]),
      ]),
      nodeLogs: [],
      previouslyFlagged: [],
    })
    const n1 = flags.get("n1")!
    expect(n1.map((f) => f.gateName)).toEqual(["g1", "g3"])
    expect(n1[0]!.failureMessage).toBe("too vague")
  })

  it("appends a critical execution flag after gate flags for error-status logs", () => {
    const { flags } = deriveFlagSync({
      traceData: new Map([trace("n1", [step([{ name: "g1", passed: false }])])]),
      nodeLogs: [
        { nodeId: "n1", status: "error", error: "connector exploded" },
        { nodeId: "n2", status: "error", error: null },
        { nodeId: "n3", status: "complete" },
      ],
      previouslyFlagged: [],
    })
    const n1 = flags.get("n1")!
    expect(n1.at(-1)).toEqual({
      gateName: "execution",
      failureMessage: "connector exploded",
      actionTaken: null,
      severity: "critical",
    })
    // Node with error log but no traceData still gets a flag entry
    expect(flags.get("n2")![0]!.failureMessage).toBe("Node execution failed")
    expect(flags.has("n3")).toBe(false)
  })

  it("emits empty arrays for previously-flagged nodes absent from this snapshot", () => {
    const { flags } = deriveFlagSync({
      traceData: new Map([trace("n1", [step([{ name: "g", passed: false }])])]),
      nodeLogs: [],
      previouslyFlagged: ["n1", "stale-node"],
    })
    expect(flags.get("stale-node")).toEqual([])
    expect(flags.get("n1")!.length).toBe(1)
  })
})
