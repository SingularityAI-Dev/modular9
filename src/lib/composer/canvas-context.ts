/**
 * Canvas context for the Composer system prompt: summarises the existing
 * graph (refinement mode) so the model can preserve ids and topology.
 *
 * Pure function of the compressed nodes/edges — no I/O, no LLM calls.
 */

import type { CompressedNode, CompressedEdge } from "./types"

export interface CanvasContextResult {
  isRefinement: boolean
  canvasContext: string
  refinementInstructions: string
}

export function buildCanvasContext(
  currentNodes: CompressedNode[],
  currentEdges: CompressedEdge[],
): CanvasContextResult {
  const isRefinement = currentNodes.length > 0

  let canvasContext = ''
  if (isRefinement) {
    const nodesSummary = currentNodes.map((n) => {
      const d = n.data
      const action = d.connectorConfig?.action ? ` (action: ${d.connectorConfig.action})` : ''
      const skills = Array.isArray(d.activeCustomSkills) && d.activeCustomSkills.length > 0
        ? ` + ${(d.activeCustomSkills as string[]).join(' + ')}`
        : ''
      return `  - ${n.id}: ${d.pluginName ?? n.type}${skills}${action} at (${n.position.x}, ${n.position.y})`
    }).join('\n')
    const edgesSummary = currentEdges.map((e) => {
      const filter = e.data?.filterInstruction ? ` [filter: "${e.data.filterInstruction}"]` : ''
      return `  - ${e.source} → ${e.target}${filter}`
    }).join('\n')
    canvasContext = `\n\nCURRENT CANVAS (${currentNodes.length} nodes, ${currentEdges.length} edges):
Nodes:
${nodesSummary}
Edges:
${edgesSummary}`
  }

  const refinementInstructions = isRefinement
    ? `\n\nREFINEMENT MODE: The user has an existing workflow on the canvas.
- Return the COMPLETE set of nodes and edges for the updated workflow.
- PRESERVE all existing node IDs that should remain unchanged.
- Only ADD new nodes with new IDs when the user asks for additions.
- Only REMOVE nodes when the user explicitly asks to remove them.
- Keep existing edges unless the topology changes.
- Focus on what the user asked to change — do not redesign the entire workflow.`
    : ''

  return { isRefinement, canvasContext, refinementInstructions }
}
