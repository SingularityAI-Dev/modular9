/**
 * Audit script: finds every persisted selectedModel across all workflow canvases.
 *
 * Prints:
 *   1. Detailed table — every (workflow, node) row with its selectedModel
 *   2. Aggregated counts — distinct selectedModel value → count of nodes using it
 *
 * Read-only. No mutations.
 *
 * Usage: npm run audit:nodes
 */

import "dotenv/config"
import { drizzle } from "drizzle-orm/postgres-js"
import postgres from "postgres"
import { sql } from "drizzle-orm"

interface CanvasNode {
  id: string
  type?: string
  data?: {
    pluginId?: string
    selectedModel?: string | null
    [key: string]: unknown
  }
  [key: string]: unknown
}

interface WorkflowRow {
  id: string
  name: string
  canvas: unknown
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL
  if (!databaseUrl) {
    console.error("DATABASE_URL is not set")
    process.exit(1)
  }

  const client = postgres(databaseUrl)
  const db = drizzle(client)

  const rows = await db.execute(
    sql`SELECT id, name, canvas FROM workflows`
  ) as unknown as WorkflowRow[]

  const details: Array<{
    workflowId: string
    workflowName: string
    nodeId: string
    pluginId: string
    selectedModel: string
  }> = []

  for (const row of rows) {
    const canvas = row.canvas as { nodes?: CanvasNode[] } | null
    if (!canvas?.nodes) continue

    for (const node of canvas.nodes) {
      const model = node.data?.selectedModel
      if (model && typeof model === "string" && model.trim() !== "") {
        details.push({
          workflowId: row.id,
          workflowName: row.name,
          nodeId: node.id,
          pluginId: node.data?.pluginId ?? node.type ?? "unknown",
          selectedModel: model,
        })
      }
    }
  }

  // --- Detailed table ---
  console.log("\n=== Node-level detail ===\n")

  if (details.length === 0) {
    console.log("No nodes with a persisted selectedModel found.")
  } else {
    const wfW = 36
    const nameW = 30
    const nodeW = 20
    const plugW = 30

    console.log(
      "workflowId".padEnd(wfW) + " | " +
      "workflowName".padEnd(nameW) + " | " +
      "nodeId".padEnd(nodeW) + " | " +
      "pluginId".padEnd(plugW) + " | " +
      "selectedModel"
    )
    console.log(
      "-".repeat(wfW) + "-+-" +
      "-".repeat(nameW) + "-+-" +
      "-".repeat(nodeW) + "-+-" +
      "-".repeat(plugW) + "-+-" +
      "-".repeat(50)
    )

    for (const d of details) {
      console.log(
        d.workflowId.padEnd(wfW) + " | " +
        d.workflowName.slice(0, nameW).padEnd(nameW) + " | " +
        d.nodeId.slice(0, nodeW).padEnd(nodeW) + " | " +
        d.pluginId.slice(0, plugW).padEnd(plugW) + " | " +
        d.selectedModel
      )
    }
  }

  // --- Aggregated counts ---
  console.log("\n=== Model usage counts ===\n")

  const counts = new Map<string, number>()
  for (const d of details) {
    counts.set(d.selectedModel, (counts.get(d.selectedModel) ?? 0) + 1)
  }

  if (counts.size === 0) {
    console.log("No models found.")
  } else {
    const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1])
    const modelW = 55
    console.log("selectedModel".padEnd(modelW) + " | count")
    console.log("-".repeat(modelW) + "-+-" + "-".repeat(6))
    for (const [model, count] of sorted) {
      console.log(model.padEnd(modelW) + " | " + String(count))
    }
  }

  console.log(`\n${details.length} node(s) total across ${rows.length} workflow(s).`)
  await client.end()
}

main().catch((err) => {
  console.error("Audit failed:", err)
  process.exit(1)
})
