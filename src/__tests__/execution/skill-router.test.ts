/**
 * Smart Skill Router selection engine (Brief 002).
 *
 * Gating uses the REAL getSkillsForPlugin (the SSOT under test); embeddings, the
 * LLM gateway, and resolveFilterModel are mocked so no live calls happen. Cosine
 * scores are controlled by injecting a fixture index through
 * selectSkillForContextWithIndex, so the relevance floor and ranking are
 * deterministic without depending on the committed vectors.
 *
 * Error classification is by HTTP status upstream, never response text; this engine
 * degrades to null on ANY internal failure, so the tests assert passthrough on both
 * embed-call and selection-call failures.
 */
import { describe, it, expect, vi, beforeEach } from "vitest"

const { embedQueryMock, callLLMMock, resolveFilterModelMock } = vi.hoisted(() => ({
  embedQueryMock: vi.fn(),
  callLLMMock: vi.fn(),
  resolveFilterModelMock: vi.fn(),
}))

vi.mock("@/lib/knowledge-base/embeddings", () => ({
  embedQuery: embedQueryMock,
  embedTexts: vi.fn(),
}))
vi.mock("@/lib/execution/llm-gateway", () => ({ callLLM: callLLMMock }))
vi.mock("@/lib/execution/look-ahead-filter", () => ({
  resolveFilterModel: resolveFilterModelMock,
}))

import {
  cosineSimilarity,
  cosineTopK,
  parseSelection,
  selectSkillForContext,
  selectSkillForContextWithIndex,
  RELEVANCE_FLOOR,
  type SkillRouterIndex,
  type SkillRouterIndexEntry,
} from "@/lib/execution/skill-router"
import { getSkillsForPlugin } from "@/lib/custom-skills"

const PLUGIN = "engineering"
const ok = (text: string) => ({ text, usage: { promptTokens: 1, completionTokens: 1 } })

function httpError(status: number): Error & { status: number } {
  const e = new Error(`HTTP ${status}`) as Error & { status: number }
  e.status = status
  return e
}

// Build a fixture index over the REAL gated ids for PLUGIN, mapping each id to a
// vector via vecFn. A design-md id (legal only for design plugins) is appended so
// tests can prove it is gated out for PLUGIN.
function fixtureIndex(gatedIds: string[], vecFn: (i: number) => number[]): SkillRouterIndex {
  const skills: SkillRouterIndexEntry[] = gatedIds.map((id, i) => ({ id, vector: vecFn(i) }))
  skills.push({ id: "design-md-stripe", vector: [1, 0, 0] })
  return { model: "fixture", dim: 3, skills }
}

let gatedIds: string[]

beforeEach(() => {
  vi.clearAllMocks()
  resolveFilterModelMock.mockResolvedValue("filter-model")
  gatedIds = getSkillsForPlugin(PLUGIN).map((s) => s.id)
})

describe("cosineSimilarity / cosineTopK", () => {
  it("scores identical direction 1 and orthogonal 0", () => {
    expect(cosineSimilarity([1, 0, 0], [1, 0, 0])).toBeCloseTo(1)
    expect(cosineSimilarity([1, 0, 0], [0, 1, 0])).toBeCloseTo(0)
  })

  it("returns 0 for empty or mismatched-length vectors", () => {
    expect(cosineSimilarity([], [])).toBe(0)
    expect(cosineSimilarity([1, 0], [1, 0, 0])).toBe(0)
  })

  it("ranks entries by cosine and honours k", () => {
    const entries: SkillRouterIndexEntry[] = [
      { id: "far", vector: [0, 1, 0] },
      { id: "near", vector: [1, 0, 0] },
      { id: "mid", vector: [1, 1, 0] },
    ]
    const top = cosineTopK([1, 0, 0], entries, 2)
    expect(top.map((c) => c.id)).toEqual(["near", "mid"])
    expect(top).toHaveLength(2)
    expect(top[0]!.score).toBeGreaterThan(top[1]!.score)
  })
})

describe("parseSelection", () => {
  const candidates = [
    { id: "design-md-stripe", score: 0.9 },
    { id: "code-review-strict", score: 0.8 },
  ]

  it("returns the exact candidate id", () => {
    expect(parseSelection("design-md-stripe", candidates)).toBe("design-md-stripe")
  })
  it("extracts an id embedded in prose", () => {
    expect(parseSelection("The answer is code-review-strict.", candidates)).toBe("code-review-strict")
  })
  it("returns null for the literal none", () => {
    expect(parseSelection("none", candidates)).toBeNull()
  })
  it("returns null for an unrecognised answer or empty text", () => {
    expect(parseSelection("banana", candidates)).toBeNull()
    expect(parseSelection("", candidates)).toBeNull()
  })
  it("does not collide on a bare substring of a hyphenated id", () => {
    // "stripe" alone must not select "design-md-stripe"
    expect(parseSelection("stripe", candidates)).toBeNull()
  })
})

describe("selectSkillForContext gating", () => {
  it("returns null with no embed or LLM call when the gated set is empty (null plugin id)", async () => {
    const result = await selectSkillForContext("ctx", "user-1", { downstreamPluginId: null })
    expect(result).toEqual({ skillId: null, candidates: [] })
    expect(embedQueryMock).not.toHaveBeenCalled()
    expect(callLLMMock).not.toHaveBeenCalled()
  })

  it("gates in wildcard skills even for an unrecognised plugin id", async () => {
    // Skills with pluginIds ['*'] are legal for any downstream plugin, so an
    // unknown plugin still yields a non-empty gated set (not a passthrough).
    const wildcardIds = getSkillsForPlugin("__no_such_plugin__").map((s) => s.id)
    expect(wildcardIds.length).toBeGreaterThan(0)
    embedQueryMock.mockResolvedValue([1, 0, 0])
    callLLMMock.mockResolvedValue(ok("none"))
    const index = fixtureIndex(wildcardIds, (i) => (i === 0 ? [1, 0, 0] : [0, 1, 0]))
    const result = await selectSkillForContextWithIndex(
      "ctx",
      "user-1",
      { downstreamPluginId: "__no_such_plugin__" },
      index,
    )
    expect(result.candidates.length).toBeGreaterThan(0)
    for (const c of result.candidates) expect(wildcardIds).toContain(c.id)
  })

  it("excludes skills not legal for the downstream plugin", async () => {
    embedQueryMock.mockResolvedValue([1, 0, 0])
    callLLMMock.mockResolvedValue(ok("none"))
    const index = fixtureIndex(gatedIds, (i) => (i === 0 ? [1, 0, 0] : [0, 1, 0]))
    const result = await selectSkillForContextWithIndex("ctx", "user-1", { downstreamPluginId: PLUGIN }, index)
    const ids = result.candidates.map((c) => c.id)
    expect(ids).not.toContain("design-md-stripe")
    for (const id of ids) expect(gatedIds).toContain(id)
  })
})

describe("selectSkillForContext selection", () => {
  it("returns the LLM-chosen winner", async () => {
    embedQueryMock.mockResolvedValue([1, 0, 0])
    const winner = gatedIds[0]!
    callLLMMock.mockResolvedValue(ok(winner))
    const index = fixtureIndex(gatedIds, (i) => (i === 0 ? [1, 0, 0] : [0, 1, 0]))
    const result = await selectSkillForContextWithIndex("ctx", "user-1", { downstreamPluginId: PLUGIN }, index)
    expect(result.skillId).toBe(winner)
    expect(result.candidates[0]!.id).toBe(winner)
    expect(callLLMMock).toHaveBeenCalledTimes(1)
  })

  it("returns null when the model answers none, keeping candidates", async () => {
    embedQueryMock.mockResolvedValue([1, 0, 0])
    callLLMMock.mockResolvedValue(ok("none"))
    const index = fixtureIndex(gatedIds, (i) => (i === 0 ? [1, 0, 0] : [0, 1, 0]))
    const result = await selectSkillForContextWithIndex("ctx", "user-1", { downstreamPluginId: PLUGIN }, index)
    expect(result.skillId).toBeNull()
    expect(result.candidates.length).toBeGreaterThan(0)
  })

  it("short-circuits below the relevance floor with no LLM call", async () => {
    // Query orthogonal to every gated vector: all cosine 0, below the floor.
    embedQueryMock.mockResolvedValue([0, 1, 0])
    const index = fixtureIndex(gatedIds, () => [1, 0, 0])
    const result = await selectSkillForContextWithIndex("ctx", "user-1", { downstreamPluginId: PLUGIN }, index)
    expect(result.skillId).toBeNull()
    expect(result.candidates[0]!.score).toBeLessThan(RELEVANCE_FLOOR)
    expect(callLLMMock).not.toHaveBeenCalled()
  })

  it("degrades to null when embedQuery throws, with no LLM call", async () => {
    embedQueryMock.mockRejectedValue(httpError(401))
    const index = fixtureIndex(gatedIds, () => [1, 0, 0])
    const result = await selectSkillForContextWithIndex("ctx", "user-1", { downstreamPluginId: PLUGIN }, index)
    expect(result).toEqual({ skillId: null, candidates: [] })
    expect(callLLMMock).not.toHaveBeenCalled()
  })

  it("degrades to null when the selection call fails, keeping candidates", async () => {
    embedQueryMock.mockResolvedValue([1, 0, 0])
    callLLMMock.mockRejectedValue(httpError(500))
    const index = fixtureIndex(gatedIds, (i) => (i === 0 ? [1, 0, 0] : [0, 1, 0]))
    const result = await selectSkillForContextWithIndex("ctx", "user-1", { downstreamPluginId: PLUGIN }, index)
    expect(result.skillId).toBeNull()
    expect(result.candidates.length).toBeGreaterThan(0)
    expect(callLLMMock).toHaveBeenCalledTimes(1)
  })
})
