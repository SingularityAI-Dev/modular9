/**
 * Index drift guard (Brief 002).
 *
 * A stale committed skill-router-index.json must fail the suite. Asserts the index
 * is 1024-dim, has exactly one entry per CUSTOM_SKILLS id, and that the id sets
 * match exactly. Regenerate with:
 *   pnpm tsx --env-file=.env.local scripts/build-skill-router-index.ts
 */
import { describe, it, expect } from "vitest"
import index from "@/lib/execution/skill-router-index.json"
import { CUSTOM_SKILLS } from "@/lib/custom-skills"

describe("skill-router index drift", () => {
  it("declares dim 1024", () => {
    expect(index.dim).toBe(1024)
  })

  it("has exactly one entry per CUSTOM_SKILLS id, sets matching", () => {
    expect(index.skills.length).toBe(CUSTOM_SKILLS.length)
    const indexIds = new Set(index.skills.map((s) => s.id))
    const corpusIds = new Set(CUSTOM_SKILLS.map((s) => s.id))
    expect(indexIds).toEqual(corpusIds)
  })

  it("stores a 1024-dim vector for every entry", () => {
    for (const entry of index.skills) {
      expect(entry.vector.length).toBe(1024)
    }
  })
})
