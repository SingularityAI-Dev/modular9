/**
 * Chat trigger fuzzy matcher — matches a natural-language query to a workflow.
 *
 * Uses Fuse.js with weighted name/description search and a 0.4 similarity threshold.
 * Name gets weight 2 (primary identifier), description weight 1 (supplementary context).
 *
 * Returns the best-matching workflow ID and its Fuse.js score, or null if no match
 * exceeds the threshold.
 *
 * Pitfall: Build index on name (always non-null) + description (nullable).
 * Fuse.js handles null description gracefully by ignoring that field for the item.
 *
 * SERVER-SIDE ONLY — never import from client components.
 */

import Fuse from "fuse.js"

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface WorkflowSearchItem {
  id: string
  name: string
  description: string | null
}

export interface MatchResult {
  workflowId: string
  /** Fuse.js score: 0 = perfect match, 1 = no match. Lower is better. */
  score: number
}

// ---------------------------------------------------------------------------
// Matcher
// ---------------------------------------------------------------------------

/**
 * Fuzzy-match a chat query to the most relevant workflow.
 *
 * @param query - Natural language input from the user (e.g. "run my weekly report")
 * @param workflows - User's workflows with id, name, and optional description
 * @returns Best match with workflowId + score, or null if no match within threshold
 */
export function matchWorkflow(
  query: string,
  workflows: WorkflowSearchItem[]
): MatchResult | null {
  if (!query || workflows.length === 0) return null

  const fuse = new Fuse(workflows, {
    keys: [
      { name: "name", weight: 2 },
      { name: "description", weight: 1 },
    ],
    threshold: 0.4, // 0 = exact match only, 1 = match anything
    includeScore: true,
  })

  const results = fuse.search(query)

  if (results.length === 0) return null

  const best = results[0]
  const score = best.score ?? 1

  // Reject if score exceeds threshold (Fuse.js may still return results above it
  // if we don't guard here — double-check against our threshold)
  if (score > 0.4) return null

  return {
    workflowId: best.item.id,
    score,
  }
}
