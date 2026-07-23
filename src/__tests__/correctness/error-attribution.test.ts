import { describe, it, expect } from "vitest"
import { readFileSync } from "fs"
import { resolve } from "path"

/**
 * CONN-02: Error Attribution Tests
 *
 * Verifies that connector error handling writes failedNodeId to execution_history
 * and that specialist/LLM/KB error handlers do NOT set failedNodeId.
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
      expect(engineSrc).toMatch(/updateRunError\(\s*\n?\s*runId:\s*string,\s*\n?\s*errorMessage:\s*string,\s*\n?\s*nodeLogs:\s*NodeLog\[\],\s*\n?\s*failedNodeId\?:\s*string\s*\|\s*null/)
    })

    it("updateRunError spreads failedNodeId into the .set() call", () => {
      expect(engineSrc).toMatch(/\.\.\.\(failedNodeId\s*\?\s*\{\s*failedNodeId\s*\}\s*:\s*\{\s*\}\)/)
    })

    it("connector catch block writes failedNodeId: node.id to DB", () => {
      // Extract the connector catch block region
      const connCatchIdx = engineSrc.indexOf("catch (connErr")
      expect(connCatchIdx).toBeGreaterThan(-1)

      // Find the next 'continue' after the catch, which bounds the catch block
      const afterCatch = engineSrc.substring(connCatchIdx)
      const continueIdx = afterCatch.indexOf("continue")
      const catchBlock = afterCatch.substring(0, continueIdx)

      expect(catchBlock).toContain("failedNodeId: node.id")
      expect(catchBlock).toContain("CONN-02")
    })

    it("outer catch (specialist/general error) does NOT pass failedNodeId", () => {
      // Find the outer catch that calls updateRunError
      const outerCatchPattern = /await updateRunError\(runId,\s*errorMsg,\s*nodeLogs\)/
      expect(engineSrc).toMatch(outerCatchPattern)

      // Ensure no updateRunError call passes a 4th argument (failedNodeId)
      const updateRunErrorCalls = engineSrc.match(/updateRunError\([^)]+\)/g) ?? []
      for (const call of updateRunErrorCalls) {
        // The call in the outer catch should only have 3 args
        if (call.includes("errorMsg")) {
          const argCount = call.split(",").length
          expect(argCount).toBe(3)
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
    it("specialist/LLM node error handling does NOT contain failedNodeId in the engine", () => {
      // Find the region AFTER the connector catch block up to the outer catch.
      // The KB and specialist error handlers are between the connector section
      // and the outer catch.
      const connCatchIdx = engineSrc.indexOf("catch (connErr")
      const outerCatchIdx = engineSrc.lastIndexOf("} catch (err)")

      expect(connCatchIdx).toBeGreaterThan(-1)
      expect(outerCatchIdx).toBeGreaterThan(connCatchIdx)

      // Skip past the connector catch block (find its closing brace + next section)
      const afterConnector = engineSrc.substring(connCatchIdx)
      const kbSectionIdx = afterConnector.indexOf("Knowledge Base")
      expect(kbSectionIdx).toBeGreaterThan(-1)

      const middleSection = engineSrc.substring(connCatchIdx + kbSectionIdx, outerCatchIdx)
      // This region covers KB + specialist handlers and should NOT contain failedNodeId
      expect(middleSection).not.toContain("failedNodeId")
    })
  })
})
