/**
 * Smart Skill Router: selection engine (Brief 002, Phase 3 part 1).
 *
 * Given a slab of edge context text and the downstream node's plugin id, pick the
 * single most relevant custom skill to inject downstream, or null. Pure apart from
 * one embed call and at most one LLM selection call. This unit is deliberately
 * NOT wired into the execution path; wiring lives in a later brief. Nothing under
 * src/workers or the executors/runner/filter imports this module.
 *
 * Contract:
 *   selectSkillForContext(contextText, userId, opts) -> { skillId, candidates }
 *   - Gate candidates via getSkillsForPlugin FIRST (SSOT for plugin/jurisdiction
 *     legality). Empty gated set returns null with no embed and no LLM call.
 *   - Embed the context, cosine top-K over the gated candidates' committed vectors.
 *   - Relevance floor short-circuits to null with NO LLM call.
 *   - One selection LLM call (model via resolveFilterModel) returns a single
 *     candidate id or the literal "none".
 *   - Degrade to null on ANY internal failure (including embedQuery throwing for a
 *     user without an NVIDIA key). Passthrough is a first-class result; the router
 *     never throws into its caller. Provider errors are classified by HTTP status
 *     upstream (embeddings/gateway read both status and statusCode); this engine
 *     never inspects response text.
 */
import { embedQuery } from "@/lib/knowledge-base/embeddings"
import { callLLM } from "@/lib/execution/llm-gateway"
import { resolveFilterModel } from "@/lib/execution/look-ahead-filter"
import { getSkillsForPlugin, type CustomSkill } from "@/lib/custom-skills"
import rawIndex from "./skill-router-index.json"

export interface SkillRouterIndexEntry {
  id: string
  vector: number[]
}

export interface SkillRouterIndex {
  model: string
  dim: number
  skills: SkillRouterIndexEntry[]
}

export interface SkillCandidate {
  id: string
  score: number
}

export interface SkillRouterOptions {
  downstreamPluginId: string | null
  jurisdiction?: string | null
  k?: number
}

export interface SkillSelection {
  skillId: string | null
  candidates: SkillCandidate[]
}

/**
 * Cosine similarity below which the top candidate is treated as irrelevant and the
 * router short-circuits to null WITHOUT an LLM call. Tunable; kept conservative so
 * clearly off-topic context degrades to passthrough rather than a forced pick.
 */
export const RELEVANCE_FLOOR = 0.35
export const DEFAULT_TOP_K = 5

const DEFAULT_INDEX = rawIndex as SkillRouterIndex

const SELECTION_SYSTEM_PROMPT =
  "You choose at most one skill to apply to a downstream step. " +
  "You are given a context excerpt and a short list of candidate skills, each with an id, a label, and a description. " +
  "Pick the single candidate whose skill is most clearly relevant to the context. " +
  "If none of the candidates clearly apply, answer with the literal word none. " +
  "Respond with only the chosen candidate id, or the word none. No prose, no punctuation, no explanation."

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0
  let dot = 0
  let normA = 0
  let normB = 0
  for (let i = 0; i < a.length; i++) {
    const av = a[i]!
    const bv = b[i]!
    dot += av * bv
    normA += av * av
    normB += bv * bv
  }
  if (normA === 0 || normB === 0) return 0
  return dot / (Math.sqrt(normA) * Math.sqrt(normB))
}

export function cosineTopK(
  queryVec: number[],
  entries: SkillRouterIndexEntry[],
  k: number,
): SkillCandidate[] {
  const scored = entries.map((entry) => ({
    id: entry.id,
    score: cosineSimilarity(queryVec, entry.vector),
  }))
  scored.sort((a, b) => b.score - a.score)
  return scored.slice(0, Math.max(0, k))
}

function buildSelectionPrompt(
  contextText: string,
  candidates: SkillCandidate[],
  skillsById: Map<string, CustomSkill>,
): string {
  const lines = candidates.map((c) => {
    const skill = skillsById.get(c.id)
    const label = skill?.label ?? c.id
    const description = skill?.description ?? ""
    return `- ${c.id}: ${label}. ${description}`
  })
  return `Context:\n${contextText}\n\nCandidates:\n${lines.join("\n")}\n\nAnswer with one id from the list above, or none.`
}

/**
 * Parse the selection model's answer deterministically. Returns a candidate id when
 * exactly one candidate id appears as a token in the response; otherwise null (the
 * literal "none" and any unrecognised answer both degrade to null). Hyphens are kept
 * so ids like design-md-stripe stay a single token and cannot collide with a bare
 * substring such as stripe.
 */
export function parseSelection(text: string, candidates: SkillCandidate[]): string | null {
  const tokens = (text ?? "").toLowerCase().split(/[^a-z0-9-]+/).filter(Boolean)
  if (tokens.length === 0) return null
  const match = candidates.find((c) => tokens.includes(c.id.toLowerCase()))
  return match ? match.id : null
}

/**
 * Selection engine over an explicit index. selectSkillForContext delegates to this
 * with the committed index; tests inject a fixture index to control cosine scores.
 */
export async function selectSkillForContextWithIndex(
  contextText: string,
  userId: string,
  opts: SkillRouterOptions,
  index: SkillRouterIndex,
): Promise<SkillSelection> {
  const k = opts.k ?? DEFAULT_TOP_K
  const jurisdiction = opts.jurisdiction ?? null

  let gated: CustomSkill[]
  let candidates: SkillCandidate[]
  try {
    // a. Gate FIRST via the SSOT. Only gated-in skills participate in ranking.
    gated = getSkillsForPlugin(opts.downstreamPluginId, jurisdiction)
    if (gated.length === 0) return { skillId: null, candidates: [] }
    const gatedIds = new Set(gated.map((s) => s.id))
    const entries = index.skills.filter((e) => gatedIds.has(e.id))
    if (entries.length === 0) return { skillId: null, candidates: [] }

    // b. Embed the context and rank the gated candidates.
    const queryVec = await embedQuery(contextText, userId)
    if (!queryVec || queryVec.length === 0) return { skillId: null, candidates: [] }
    candidates = cosineTopK(queryVec, entries, k)
  } catch {
    // Gating is pure, so this is an embed failure (e.g. no NVIDIA key). Passthrough.
    return { skillId: null, candidates: [] }
  }

  if (candidates.length === 0) return { skillId: null, candidates }

  // c. Relevance floor: short-circuit to null with no LLM call.
  if (candidates[0]!.score < RELEVANCE_FLOOR) return { skillId: null, candidates }

  // d. One selection LLM call. Any failure here degrades to null but keeps the
  //    ranked candidates for observability.
  try {
    const model = await resolveFilterModel(userId)
    const skillsById = new Map(gated.map((s) => [s.id, s]))
    const prompt = buildSelectionPrompt(contextText, candidates, skillsById)
    const { text } = await callLLM({
      userId,
      model,
      system: SELECTION_SYSTEM_PROMPT,
      prompt,
      maxOutputTokens: 24,
    })
    const skillId = parseSelection(text, candidates)
    return { skillId, candidates }
  } catch {
    return { skillId: null, candidates }
  }
}

/**
 * Pick the single most relevant custom skill for the given context and downstream
 * plugin, or null. See the module header for the full contract.
 */
export async function selectSkillForContext(
  contextText: string,
  userId: string,
  opts: SkillRouterOptions,
): Promise<SkillSelection> {
  return selectSkillForContextWithIndex(contextText, userId, opts, DEFAULT_INDEX)
}
