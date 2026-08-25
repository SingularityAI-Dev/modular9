/**
 * Inline-executor parity with the BullMQ worker (HIGH-severity gaps).
 *
 * Pins three worker behaviors the inline path must mirror:
 * 1. Pinned output (Phase 32): pinnedOutput skips the LLM entirely, replays
 *    node:start + node:complete with the pinned value, and feeds ALL outgoing
 *    edges keyed by EDGE id (multi-parent fan-in fix, commit 58aba60).
 * 2. KB queryOverride (D-06): kbConfig.queryOverride takes precedence over
 *    nodeInput; empty/whitespace override falls back to nodeInput.
 * 3. Workflow summary (Phase 31, WFS-03/WFS-04): after updateRunComplete,
 *    resolveUtilityModelChain + summarizeRun run; on success the summary is
 *    persisted and workflow:summary is published; on null nothing happens
 *    and the run stays complete.
 */

import { describe, it, expect, vi, beforeEach } from "vitest"
import { readFileSync } from "fs"
import { resolve } from "path"

const {
  dbUpdateSets,
  runAgentNodeMock,
  retrieveKnowledgeContextMock,
  summarizeRunMock,
  resolveUtilityModelChainMock,
} = vi.hoisted(() => {
  const dbUpdateSets: Array<Record<string, unknown>> = []
  return {
    dbUpdateSets,
    runAgentNodeMock: vi.fn(),
    // Typed parameters mirror retrieveKnowledgeContext(userId, query, config) so the
    // `mock.calls[0][1]` query assertions below typecheck.
    retrieveKnowledgeContextMock: vi.fn(
      async (_userId: string, _query: string, _config?: unknown) => ({ contextBlock: "kb context" }),
    ),
    summarizeRunMock: vi.fn(),
    resolveUtilityModelChainMock: vi.fn(async () => ["resolved/utility-model"]),
  }
})

vi.mock("@/lib/db", () => {
  const db = {
    update: vi.fn(() => ({
      set: (vals: Record<string, unknown>) => {
        dbUpdateSets.push(vals)
        return {
          where: () => {
            const p = Promise.resolve([])
            return Object.assign(p, {
              returning: () => Promise.resolve([{ id: "run-1" }]),
            })
          },
        }
      },
    })),
    execute: vi.fn().mockResolvedValue(undefined),
    transaction: vi.fn(async (fn: (tx: unknown) => unknown) => fn(db)),
  }
  return { db }
})

vi.mock("ioredis", () => ({
  Redis: class {
    disconnect() {}
  },
}))

vi.mock("@upstash/redis", () => ({
  Redis: class {
    async get() {
      return null
    }
    async rpush() {}
    async expire() {}
  },
}))

vi.mock("@/lib/execution/agent-runner", () => ({
  runAgentNode: runAgentNodeMock,
}))

vi.mock("@/lib/execution/look-ahead-filter", () => ({
  resolveFilterModel: vi.fn(async () => "test/filter-model"),
  runLookAheadFilter: vi.fn(
    async ({ upstreamOutput }: { upstreamOutput: string }) => ({
      filteredOutput: upstreamOutput,
      tokens: { prompt: 0, completion: 0 },
      fromCache: false,
    })
  ),
}))

vi.mock("@/lib/plugins/registry", () => ({
  loadSkillContent: vi.fn(async () => ({ inputSchema: null })),
}))

vi.mock("@/lib/execution/connector-executor", () => ({
  CONNECTOR_PLUGIN_IDS: [],
  executeConnector: vi.fn(),
}))

vi.mock("@/lib/knowledge-base/retriever", () => ({
  retrieveKnowledgeContext: retrieveKnowledgeContextMock,
}))

vi.mock("@/lib/feature-flags", () => ({
  isKnowledgeBaseEnabled: () => true,
}))

vi.mock("@/lib/execution/local-event-bus", () => ({
  isLocalInlineMode: () => false,
  publishLocal: vi.fn(),
}))

vi.mock("@/lib/execution/summarizer", () => ({
  summarizeRun: summarizeRunMock,
}))

vi.mock("@/lib/execution/model-resolver", () => ({
  resolveUtilityModelChain: resolveUtilityModelChainMock,
}))

import { executeInline } from "@/lib/execution/inline-executor"
import type { ExecutionJobData } from "@/types/execution"

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

interface CapturedEvent {
  event: string
  data: Record<string, unknown>
}

function makeJobData(overrides: Partial<ExecutionJobData>): ExecutionJobData {
  return {
    runId: "run-1",
    workflowId: "wf-1",
    userId: "user-1",
    source: "manual",
    tokenCeiling: 100000,
    timeoutMinutes: 5,
    nodes: [],
    edges: [],
    ...overrides,
  }
}

async function run(jobData: ExecutionJobData): Promise<CapturedEvent[]> {
  const events: CapturedEvent[] = []
  await executeInline({
    jobData,
    send: (event, data) => {
      events.push({ event, data: data as Record<string, unknown> })
    },
  })
  return events
}

function specialistNode(
  id: string,
  data: Record<string, unknown> = {}
): Record<string, unknown> {
  return {
    id,
    type: "specialist",
    position: { x: 0, y: 0 },
    data: { pluginId: "writer", pluginName: `Node ${id}`, ...data },
  }
}

function edge(id: string, source: string, target: string): Record<string, unknown> {
  return { id, source, target }
}

beforeEach(() => {
  dbUpdateSets.length = 0
  runAgentNodeMock.mockReset()
  runAgentNodeMock.mockImplementation(async ({ node }: { node: { id: string } }) => ({
    text: `llm-output-${node.id}`,
    usage: { promptTokens: 1, completionTokens: 1 },
    durationMs: 5,
  }))
  retrieveKnowledgeContextMock.mockClear()
  summarizeRunMock.mockReset()
  summarizeRunMock.mockResolvedValue(null)
  resolveUtilityModelChainMock.mockClear()
})

// ---------------------------------------------------------------------------
// 1. Pinned output
// ---------------------------------------------------------------------------

describe("pinned output (Phase 32 parity)", () => {
  it("skips the LLM for a pinned node and fans the pinned value out to BOTH outgoing edges", async () => {
    const jobData = makeJobData({
      nodes: [
        specialistNode("A", { pinnedOutput: "PINNED VALUE" }),
        specialistNode("B"),
        specialistNode("C"),
      ],
      edges: [edge("eAB", "A", "B"), edge("eAC", "A", "C")],
    })

    const events = await run(jobData)

    // The pinned node never reaches the LLM
    const calledNodeIds = runAgentNodeMock.mock.calls.map(
      (c) => (c[0] as { node: { id: string } }).node.id
    )
    expect(calledNodeIds).not.toContain("A")
    expect(calledNodeIds.sort()).toEqual(["B", "C"])

    // Both downstream nodes receive the pinned value as input
    for (const call of runAgentNodeMock.mock.calls) {
      const args = call[0] as { previousOutput: string | null }
      expect(args.previousOutput).toBe("PINNED VALUE")
    }

    // Event payload shape mirrors the worker: node:start + node:complete
    // with the pinned value, zero tokens, zero duration
    const start = events.find((e) => e.event === "node:start" && e.data.nodeId === "A")
    expect(start).toBeDefined()
    expect(start!.data.input).toBeNull()

    const complete = events.find(
      (e) => e.event === "node:complete" && e.data.nodeId === "A"
    )
    expect(complete).toBeDefined()
    expect(complete!.data.output).toBe("PINNED VALUE")
    expect(complete!.data.tokens).toEqual({ prompt: 0, completion: 0 })
    expect(complete!.data.durationMs).toBe(0)

    // Run completes
    expect(events.some((e) => e.event === "run:complete")).toBe(true)
    expect(events.some((e) => e.event === "run:error")).toBe(false)
  })

  it("joins two pinned parents into a fan-in node (per-edge slots, no overwrite)", async () => {
    const jobData = makeJobData({
      nodes: [
        specialistNode("X", { pinnedOutput: "FROM-X" }),
        specialistNode("Y", { pinnedOutput: "FROM-Y" }),
        specialistNode("J"),
      ],
      edges: [edge("eXJ", "X", "J"), edge("eYJ", "Y", "J")],
    })

    await run(jobData)

    expect(runAgentNodeMock).toHaveBeenCalledTimes(1)
    const args = runAgentNodeMock.mock.calls[0]![0] as {
      node: { id: string }
      previousOutput: string | null
    }
    expect(args.node.id).toBe("J")
    // Both parents' pinned values survive the join
    expect(args.previousOutput).toContain("FROM-X")
    expect(args.previousOutput).toContain("FROM-Y")
  })

  it("keys pinned filteredInputs by EDGE id, never by target node id (commit 58aba60)", () => {
    // Static guard: the per-edge data structure regression shipped once before.
    // The orchestration spine now lives in the shared engine (dag-runner.ts),
    // which both the inline executor and the BullMQ worker delegate to.
    const engineSrc = readFileSync(
      resolve(__dirname, "../../lib/execution/dag-runner.ts"),
      "utf-8"
    )
    // All raw propagation (trigger/cached/pinned/connector/KB) flows through
    // propagateRawOutput, which is the single place edge keying happens.
    expect(engineSrc).toContain("filteredInputs.set(outEdge.id")
    expect(engineSrc).not.toContain("filteredInputs.set(outEdge.target")
    // The pinned branch uses that canonical propagation path.
    expect(engineSrc).toContain("propagateRawOutput(state, node.id, pinnedOutput)")
  })
})

// ---------------------------------------------------------------------------
// 2. KB queryOverride
// ---------------------------------------------------------------------------

describe("KB queryOverride (D-06 parity)", () => {
  const kbNode = (kbConfig: Record<string, unknown>) =>
    specialistNode("K", { pluginId: "knowledge-base", kbConfig })

  it("uses kbConfig.queryOverride when set", async () => {
    const jobData = makeJobData({
      nodes: [kbNode({ knowledgeBaseId: "kb-1", queryOverride: "OVERRIDE QUERY" })],
      payload: "PAYLOAD INPUT",
    })

    await run(jobData)

    expect(retrieveKnowledgeContextMock).toHaveBeenCalledTimes(1)
    expect(retrieveKnowledgeContextMock.mock.calls[0]![1]).toBe("OVERRIDE QUERY")
  })

  it("falls back to nodeInput when queryOverride is absent", async () => {
    const jobData = makeJobData({
      nodes: [kbNode({ knowledgeBaseId: "kb-1" })],
      payload: "PAYLOAD INPUT",
    })

    await run(jobData)

    expect(retrieveKnowledgeContextMock).toHaveBeenCalledTimes(1)
    expect(retrieveKnowledgeContextMock.mock.calls[0]![1]).toBe("PAYLOAD INPUT")
  })

  it("treats a whitespace-only queryOverride as absent", async () => {
    const jobData = makeJobData({
      nodes: [kbNode({ knowledgeBaseId: "kb-1", queryOverride: "   " })],
      payload: "PAYLOAD INPUT",
    })

    await run(jobData)

    expect(retrieveKnowledgeContextMock).toHaveBeenCalledTimes(1)
    expect(retrieveKnowledgeContextMock.mock.calls[0]![1]).toBe("PAYLOAD INPUT")
  })
})

// ---------------------------------------------------------------------------
// 3. Workflow summary
// ---------------------------------------------------------------------------

describe("workflow summary (Phase 31 parity)", () => {
  it("resolves the utility model, calls summarizeRun, persists and publishes the summary", async () => {
    summarizeRunMock.mockResolvedValue({ summary: "The run did things.", tokens: 42 })

    const jobData = makeJobData({
      nodes: [specialistNode("S")],
    })

    const events = await run(jobData)

    expect(resolveUtilityModelChainMock).toHaveBeenCalledWith("user-1")
    expect(summarizeRunMock).toHaveBeenCalledTimes(1)
    expect(summarizeRunMock.mock.calls[0]![0]).toMatchObject({
      runId: "run-1",
      userId: "user-1",
      models: ["resolved/utility-model"],
    })
    const nodeLogs = (summarizeRunMock.mock.calls[0]![0] as { nodeLogs: Array<{ nodeId: string }> }).nodeLogs
    expect(nodeLogs.some((l) => l.nodeId === "S")).toBe(true)

    // Summary persisted to executionHistory
    const summaryWrite = dbUpdateSets.find((s) => "summary" in s)
    expect(summaryWrite).toBeDefined()
    expect(summaryWrite!.summary).toBe("The run did things.")
    expect(summaryWrite!.summaryTokens).toBe(42)

    // workflow:summary published AFTER run:complete
    const summaryEvent = events.find((e) => e.event === "workflow:summary")
    expect(summaryEvent).toBeDefined()
    expect(summaryEvent!.data.summary).toBe("The run did things.")
    const completeIdx = events.findIndex((e) => e.event === "run:complete")
    const summaryIdx = events.findIndex((e) => e.event === "workflow:summary")
    expect(summaryIdx).toBeGreaterThan(completeIdx)
  })

  it("on summarizeRun returning null: no summary write, no publish, run stays complete", async () => {
    summarizeRunMock.mockResolvedValue(null)

    const jobData = makeJobData({
      nodes: [specialistNode("S")],
    })

    const events = await run(jobData)

    expect(summarizeRunMock).toHaveBeenCalledTimes(1)
    expect(dbUpdateSets.some((s) => "summary" in s)).toBe(false)
    expect(events.some((e) => e.event === "workflow:summary")).toBe(false)

    // The run is still complete, never flipped to error
    expect(events.some((e) => e.event === "run:complete")).toBe(true)
    expect(events.some((e) => e.event === "run:error")).toBe(false)
    expect(dbUpdateSets.some((s) => s.status === "complete")).toBe(true)
    expect(dbUpdateSets.some((s) => s.status === "error")).toBe(false)
  })
})
