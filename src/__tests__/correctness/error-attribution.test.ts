import { describe, it, expect } from "vitest"
import { readFileSync } from "fs"
import { resolve } from "path"

/**
 * CONN-02: Error Attribution Tests
 *
 * Verifies that connector error handling writes failedNodeId to execution_history
 * in both execution paths (worker + inline-executor), and that specialist/LLM/KB
 * error handlers do NOT set failedNodeId.
 *
 * Approach: Static analysis of source files — the connector catch blocks do a direct
 * db.update() that is not exported, so we verify the source patterns directly.
 */

const ROOT = resolve(__dirname, "../../..")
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

  describe("execution.worker.ts", () => {
    it("updateRunError accepts optional failedNodeId parameter", () => {
      expect(workerSrc).toMatch(/updateRunError\(\s*\n?\s*runId:\s*string,\s*\n?\s*errorMessage:\s*string,\s*\n?\s*nodeLogs:\s*NodeLog\[\],\s*\n?\s*failedNodeId\?:\s*string\s*\|\s*null/)
    })

    it("updateRunError spreads failedNodeId into the .set() call", () => {
      expect(workerSrc).toMatch(/\.\.\.\(failedNodeId\s*\?\s*\{\s*failedNodeId\s*\}\s*:\s*\{\s*\}\)/)
    })

    it("connector catch block writes failedNodeId: node.id to DB", () => {
      // Extract the connector catch block region
      const connCatchIdx = workerSrc.indexOf("catch (connErr")
      expect(connCatchIdx).toBeGreaterThan(-1)

      // Find the next 'continue' after the catch — that bounds the catch block
      const afterCatch = workerSrc.substring(connCatchIdx)
      const continueIdx = afterCatch.indexOf("continue")
      const catchBlock = afterCatch.substring(0, continueIdx)

      expect(catchBlock).toContain("failedNodeId: node.id")
      expect(catchBlock).toContain("CONN-02")
    })

    it("outer catch (specialist/general error) does NOT pass failedNodeId", () => {
      // Find the outer catch that calls updateRunError
      const outerCatchPattern = /await updateRunError\(runId,\s*errorMsg,\s*nodeLogs\)/
      expect(workerSrc).toMatch(outerCatchPattern)

      // Ensure no updateRunError call passes a 4th argument (failedNodeId)
      const updateRunErrorCalls = workerSrc.match(/updateRunError\([^)]+\)/g) ?? []
      for (const call of updateRunErrorCalls) {
        // The call in the outer catch should only have 3 args
        if (call.includes("errorMsg")) {
          const argCount = call.split(",").length
          expect(argCount).toBe(3)
        }
      }
    })
  })

  describe("inline-executor.ts", () => {
    it("updateRunError accepts optional failedNodeId parameter", () => {
      expect(inlineSrc).toMatch(/updateRunError\(\s*\n?\s*runId:\s*string,\s*\n?\s*errorMessage:\s*string,\s*\n?\s*nodeLogs:\s*NodeLog\[\],\s*\n?\s*failedNodeId\?:\s*string\s*\|\s*null/)
    })

    it("updateRunError spreads failedNodeId into the .set() call", () => {
      expect(inlineSrc).toMatch(/\.\.\.\(failedNodeId\s*\?\s*\{\s*failedNodeId\s*\}\s*:\s*\{\s*\}\)/)
    })

    it("connector catch block writes failedNodeId: node.id to DB", () => {
      const connCatchIdx = inlineSrc.indexOf("catch (connErr")
      expect(connCatchIdx).toBeGreaterThan(-1)

      const afterCatch = inlineSrc.substring(connCatchIdx)
      const continueIdx = afterCatch.indexOf("continue")
      const catchBlock = afterCatch.substring(0, continueIdx)

      expect(catchBlock).toContain("failedNodeId: node.id")
      expect(catchBlock).toContain("CONN-02")
    })

    it("outer catch (specialist/general error) does NOT pass failedNodeId", () => {
      const outerCatchPattern = /await updateRunError\(runId,\s*errorMsg,\s*nodeLogs\)/
      expect(inlineSrc).toMatch(outerCatchPattern)

      const updateRunErrorCalls = inlineSrc.match(/updateRunError\([^)]+\)/g) ?? []
      for (const call of updateRunErrorCalls) {
        if (call.includes("errorMsg")) {
          const argCount = call.split(",").length
          expect(argCount).toBe(3)
        }
      }
    })
  })

  describe("scope boundary (D-05)", () => {
    it("specialist/LLM node error handling does NOT contain failedNodeId in worker", () => {
      // Find the region AFTER the connector catch block up to the outer catch
      // The KB and specialist error handlers are between the connector section and the outer catch
      const connCatchIdx = workerSrc.indexOf("catch (connErr")
      const outerCatchIdx = workerSrc.lastIndexOf("} catch (err)")

      if (connCatchIdx > -1 && outerCatchIdx > connCatchIdx) {
        // Skip past the connector catch block (find its closing brace + next section)
        const afterConnector = workerSrc.substring(connCatchIdx)
        const kbSectionIdx = afterConnector.indexOf("Knowledge Base")
        if (kbSectionIdx > -1) {
          const middleSection = workerSrc.substring(connCatchIdx + kbSectionIdx, outerCatchIdx)
          // This region covers KB + specialist handlers — should NOT contain failedNodeId
          expect(middleSection).not.toContain("failedNodeId")
        }
      }
    })

    it("specialist/LLM node error handling does NOT contain failedNodeId in inline-executor", () => {
      const connCatchIdx = inlineSrc.indexOf("catch (connErr")
      const outerCatchIdx = inlineSrc.lastIndexOf("} catch (err)")

      if (connCatchIdx > -1 && outerCatchIdx > connCatchIdx) {
        const afterConnector = inlineSrc.substring(connCatchIdx)
        const kbSectionIdx = afterConnector.indexOf("Knowledge Base")
        if (kbSectionIdx > -1) {
          const middleSection = inlineSrc.substring(connCatchIdx + kbSectionIdx, outerCatchIdx)
          expect(middleSection).not.toContain("failedNodeId")
        }
      }
    })
  })
})
