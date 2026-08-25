import { describe, it, expect } from "vitest"
import { readFileSync } from "fs"
import { resolve } from "path"

/**
 * CONN-02: Error Attribution Tests
 *
 * Verifies that non-agent node failures write failedNodeId to execution_history
 * through ONE shared helper, and that the specialist/LLM path does not.
 *
 * Attribution used to be inline in the connector catch block only, which is how
 * the connector and knowledge-base branches drifted apart (connector halted
 * with attribution, KB silently continued with none). Both now call
 * recordNodeFailure, so the two cannot diverge again.
 *
 * The orchestration spine (connector catch block, updateRunError) now lives in
 * the shared DAG engine (src/lib/execution/dag-runner.ts), which BOTH execution
 * paths (BullMQ worker + inline executor) delegate to. The static analysis
 * therefore targets the engine source, plus a delegation guard proving both
 * transports actually route through it.
 *
 * Approach: Static analysis of source files: the connector catch block does a
 * direct db.update() that is not exported, so we verify the source patterns
 * directly. (Runtime coverage of the same paths lives in
 * src/__tests__/execution/dag-runner.test.ts.)
 */

const ROOT = resolve(__dirname, "../../..")
const engineSrc = readFileSync(resolve(ROOT, "src/lib/execution/dag-runner.ts"), "utf-8")
const workerSrc = readFileSync(resolve(ROOT, "src/workers/execution.worker.ts"), "utf-8")
const inlineSrc = readFileSync(resolve(ROOT, "src/lib/execution/inline-executor.ts"), "utf-8")
const schemaSrc = readFileSync(resolve(ROOT, "src/lib/db/schema.ts"), "utf-8")

describe("CONN-02: Error Attribution", () => {
  describe("schema", () => {
    it("executionHistory table has failedNodeId column", () => {
      expect(schemaSrc).toContain('failedNodeId: text("failed_node_id")')
    })

    it("failedNodeId column has CONN-02 comment", () => {
      expect(schemaSrc).toMatch(/failedNodeId.*CONN-02/)
    })
  })

  describe("dag-runner.ts (shared engine)", () => {
    it("updateRunError accepts optional failedNodeId parameter", () => {
      expect(engineSrc).toMatch(/updateRunError\(\s*\n?\s*runId:\s*string,\s*\n?\s*userId:\s*string,\s*\n?\s*errorMessage:\s*string,\s*\n?\s*nodeLogs:\s*NodeLog\[\],\s*\n?\s*failedNodeId\?:\s*string\s*\|\s*null/)
    })

    it("updateRunError spreads failedNodeId into the .set() call", () => {
      expect(engineSrc).toMatch(/\.\.\.\(failedNodeId\s*\?\s*\{\s*failedNodeId\s*\}\s*:\s*\{\s*\}\)/)
    })

    it("recordNodeFailure is the single writer of failedNodeId", () => {
      const helperIdx = engineSrc.indexOf("async function recordNodeFailure")
      expect(helperIdx).toBeGreaterThan(-1)
      // Window rather than brace-matching: the signature's inline args type
      // closes with its own "\n}" well before the function body does.
      const helperBody = engineSrc.substring(helperIdx, helperIdx + 1600)
      expect(helperBody).toContain("failedNodeId: nodeId")
      expect(helperBody).toContain("CONN-02")

      // No branch may write the column inline any more. The helper's own
      // .set({ failedNodeId }) is the one permitted write, so search everywhere
      // except the helper; updateRunError's optional spread only forwards what
      // the caller already resolved.
      const outsideHelper =
        engineSrc.substring(0, helperIdx) + engineSrc.substring(helperIdx + 1600)
      const inlineSets = outsideHelper.match(/set\(\{\s*failedNodeId/g) ?? []
      expect(inlineSets.length).toBe(0)
    })

    it("both the connector and KB catch blocks route through the helper", () => {
      for (const marker of ["catch (connErr", "catch (kbErr"]) {
        const idx = engineSrc.indexOf(marker)
        expect(idx).toBeGreaterThan(-1)
        const block = engineSrc.substring(idx, idx + 800)
        expect(block).toContain("recordNodeFailure({")
      }
    })

    it("outer catch (specialist/general error) does NOT pass failedNodeId", () => {
      // Find the outer catch that calls updateRunError
      const outerCatchPattern = /await updateRunError\((?:state\.)?runId,\s*(?:state\.)?userId,\s*errorMsg,\s*(?:state\.)?nodeLogs\)/
      expect(engineSrc).toMatch(outerCatchPattern)

      // Ensure no updateRunError call passes a 5th argument (failedNodeId) —
      // runId, userId, errorMsg, nodeLogs is the full 4-arg outer-catch call
      // since RLS Phase 3 threaded userId through for session scoping.
      const updateRunErrorCalls = engineSrc.match(/updateRunError\([^)]+\)/g) ?? []
      for (const call of updateRunErrorCalls) {
        // The call in the outer catch should only have 4 args
        if (call.includes("errorMsg")) {
          const argCount = call.split(",").length
          expect(argCount).toBe(4)
        }
      }
    })
  })

  describe("transport delegation", () => {
    it("execution.worker.ts delegates DAG execution to the shared engine", () => {
      expect(workerSrc).toContain('from "@/lib/execution/dag-runner"')
      expect(workerSrc).toContain("runWorkflowDag(")
      // The connector catch block must not be duplicated in the transport
      expect(workerSrc).not.toContain("catch (connErr")
    })

    it("inline-executor.ts delegates DAG execution to the shared engine", () => {
      expect(inlineSrc).toContain('from "@/lib/execution/dag-runner"')
      expect(inlineSrc).toContain("runWorkflowDag(")
      expect(inlineSrc).not.toContain("catch (connErr")
    })
  })

  describe("scope boundary (D-05)", () => {
    it("the specialist/LLM path never attributes a failed node", () => {
      // KB nodes now attribute like connectors (deliberate, 2026-08-01: both
      // branches share one policy path). The boundary that remains is the agent
      // branch: an LLM failure is a run-level error, not a node the user can
      // point at, so nothing between the KB attribution call and the outer
      // catch may touch the column.
      const kbCatchIdx = engineSrc.indexOf("catch (kbErr")
      const outerCatchIdx = engineSrc.lastIndexOf("} catch (err)")
      expect(kbCatchIdx).toBeGreaterThan(-1)
      expect(outerCatchIdx).toBeGreaterThan(kbCatchIdx)

      const kbHelperIdx = engineSrc.indexOf("recordNodeFailure({", kbCatchIdx)
      expect(kbHelperIdx).toBeGreaterThan(-1)
      const agentRegion = engineSrc.substring(kbHelperIdx + 20, outerCatchIdx)
      expect(agentRegion).not.toContain("recordNodeFailure")
      expect(agentRegion).not.toContain("failedNodeId")
    })
  })
})
