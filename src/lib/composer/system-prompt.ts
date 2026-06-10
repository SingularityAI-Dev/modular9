/**
 * Composer system-prompt builder — the single source of truth for the prompt
 * the Composer/Agent model receives when designing a workflow.
 *
 * Why this module exists: the Composer was serializing ALL enabled plugins
 * (162) plus ALL custom skills (90) — color, icon, and full skills[] arrays
 * included — into the system prompt on every call. That ~58KB catalog drove
 * 2-3 min generations (the model chews the whole catalog every request) and
 * heap OOM under repeated greenfield runs.
 *
 * Two cheap, deterministic reductions fix it, with NO extra LLM/embedding call:
 *   1. PRE-FILTER per request — lexical token overlap on name + description
 *      picks the most relevant plugins/skills for THIS prompt, plus a small
 *      always-include generalist fallback so simple requests still resolve.
 *   2. SLIM each entry — plugins drop color/icon/skills[] (the canvas already
 *      has color/icon locally); only id/name/description reach the model.
 *
 * Both `agent.ts` (the real generation path) and the dev-prompt measurement
 * route import this, so the prompt rules can never drift between them.
 */

import { PLUGIN_PACKS, type PluginPack } from "@/lib/plugins/packs"
import { CONNECTOR_PLUGIN_IDS } from "@/lib/execution/connector-executor"

/** Connector membership SSOT: imported set, never a second hand-kept list. */
const CONNECTOR_ID_SET = new Set<string>(CONNECTOR_PLUGIN_IDS)

/**
 * Platform aliases scanned against the RAW prompt (case-insensitive,
 * word-boundary). Deliberately NOT routed through tokenize(): the lexical
 * tokenizer drops tokens shorter than 3 chars, so "publish to X" can never
 * reach the Twitter connector through overlap scoring. Matched connector ids
 * are force-included into the catalog, bypassing MAX_PLUGINS/HARD_CAP, same
 * mechanism as detectNamedPacks. False positives are harmless: the cost is
 * one extra catalog entry, not a node in the generated workflow.
 *
 * Aliases MUST stay alphanumeric (regex-safe): they are interpolated into a
 * RegExp unescaped below.
 */
export const PLATFORM_CONNECTOR_ALIASES: ReadonlyArray<{
  aliases: readonly string[]
  connectorId: string
}> = [
  { aliases: ["x", "tweet", "tweets", "twitter"], connectorId: "twitter" },
  { aliases: ["instagram", "insta"], connectorId: "instagram" },
  { aliases: ["youtube"], connectorId: "youtube-connector" },
  { aliases: ["linkedin"], connectorId: "linkedin-connector" },
  { aliases: ["facebook"], connectorId: "facebook-pages" },
  { aliases: ["discord"], connectorId: "discord" },
  { aliases: ["telegram"], connectorId: "telegram" },
  { aliases: ["whatsapp"], connectorId: "whatsapp" },
]

/**
 * Precompiled once at module load: the alias list is a module constant, so
 * rebuilding the RegExp per call is pure waste. No `g` flag, so there is no
 * lastIndex state to worry about across calls.
 */
const PLATFORM_CONNECTOR_PATTERNS: ReadonlyArray<{
  pattern: RegExp
  connectorId: string
}> = PLATFORM_CONNECTOR_ALIASES.map(({ aliases, connectorId }) => ({
  pattern: new RegExp(`\\b(?:${aliases.join("|")})\\b`, "i"),
  connectorId,
}))

/**
 * Connector ids whose platform the prompt names explicitly. Word-boundary
 * regex on the raw prompt, so single-char "X" matches "post to x" but not
 * "explain xenon".
 */
export function detectPlatformConnectors(prompt: string): string[] {
  const matched: string[] = []
  for (const { pattern, connectorId } of PLATFORM_CONNECTOR_PATTERNS) {
    if (pattern.test(prompt)) matched.push(connectorId)
  }
  return matched
}

const MAX_PLUGINS = 20
const MAX_SKILLS = 15
// Ceiling for tie-expansion: a single broad token (e.g. the verb "design")
// can tie dozens of weakly-related entries at the cutoff score. Favour recall,
// but never let one token flood most of the catalog back in.
const HARD_CAP_PLUGINS = MAX_PLUGINS * 2
const HARD_CAP_SKILLS = MAX_SKILLS * 2

/**
 * Broadly-applicable specialists + the two most common delivery connectors,
 * always kept in the catalog so simple or oddly-phrased requests still resolve
 * even when lexical overlap with a specialist is weak (e.g. "answer from my
 * PDF" → knowledge-base; "notify me" → slack).
 */
const GENERALIST_PLUGIN_IDS = [
  'article-writer',
  'blog-writer',
  'web-copywriter',
  'data-analyst',
  'knowledge-base',
  'frontend-developer',
  'artifacts-builder',
  'gmail',
  'slack',
  // Source-grounding connector: "audit my repo" must always be able to
  // resolve a github read step even when lexical overlap is weak.
  'github',
]

/**
 * Noise words stripped before scoring: articles/prepositions/pronouns plus the
 * imperative scaffolding ("build a workflow that...") that appears in nearly
 * every prompt and would otherwise match generic plugin copy.
 */
const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'into', 'from', 'your', 'you',
  'are', 'but', 'not', 'all', 'any', 'can', 'will', 'each', 'via', 'per',
  'run', 'build', 'make', 'create', 'get', 'use', 'new', 'add', 'set', 'need',
  'want', 'help', 'please', 'workflow', 'plain', 'english', 'auto', 'then',
  'when', 'where', 'what', 'how', 'who', 'them', 'they', 'its', 'out', 'off',
  'let', 'app', 'one', 'two', 'three', 'four', 'five',
])

/** Shape the model actually receives for a plugin — slimmed. */
export interface ComposerPlugin {
  id: string
  name: string
  description: string
}

/** Shape the model receives for a custom skill (no color/icon/skills exist). */
export interface ComposerSkill {
  id: string
  label: string
  description: string
  pluginIds: string[]
  category: string | null
}

/** Loaded plugin — we only read id/name/description/color/icon/skills. */
export interface SourcePlugin {
  id: string
  name: string
  description: string
  color?: string
  icon?: string
  skills?: unknown
}

/** Registered custom skill — modifierPrompt and other fields stay server-side. */
export interface SourceSkill {
  id: string
  label: string
  description: string
  pluginIds: string[]
  category?: string | null
}

function tokenize(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter(
    (t) => t.length >= 3 && !STOPWORDS.has(t)
  )
}

/** Count of distinct entry tokens that also appear in the prompt token set. */
function overlapScore(promptTokens: Set<string>, text: string): number {
  let score = 0
  for (const t of new Set(tokenize(text))) {
    if (promptTokens.has(t)) score++
  }
  return score
}

/** Strip everything but lowercase alphanumerics so "Agency Pack" / "agency-pack" / "AgencyPack" all collapse to "agencypack". */
function squash(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]/g, "")
}

/**
 * Packs the user named explicitly in the prompt — tolerant of spacing, casing,
 * and the hyphen in the pack id ("agency pack", "agencypack", "the AgencyPack"
 * all match the agency-pack). Lexical overlap alone can't satisfy "from the
 * agency pack" because pack membership isn't in any plugin description, so the
 * caller force-includes these packs' plugins and tells the model which plugins
 * belong to them.
 */
export function detectNamedPacks(prompt: string): PluginPack[] {
  const squashed = squash(prompt)
  return PLUGIN_PACKS.filter(
    (pack) => squashed.includes(squash(pack.id)) || squashed.includes(squash(pack.label))
  )
}

/**
 * Top ~MAX_PLUGINS plugins by lexical overlap with the prompt, including ties
 * at the cutoff (ambiguous → include more, not fewer), unioned with the
 * always-include generalist fallback set.
 */
export function selectRelevantPlugins(
  prompt: string,
  plugins: SourcePlugin[]
): ComposerPlugin[] {
  const promptTokens = new Set(tokenize(prompt))
  const slim = (p: SourcePlugin): ComposerPlugin => ({
    id: p.id,
    name: p.name,
    description: p.description,
  })

  const scored = plugins
    .map((p) => ({ p, score: overlapScore(promptTokens, `${p.name} ${p.description}`) }))
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)

  const minScore = scored[MAX_PLUGINS - 1]?.score ?? 0
  const picked = new Map<string, ComposerPlugin>()
  for (const s of scored) {
    // keep the top MAX_PLUGINS, then every plugin tied at the cutoff score,
    // but never past the hard ceiling
    if (picked.size >= MAX_PLUGINS && s.score < minScore) break
    if (picked.size >= HARD_CAP_PLUGINS) break
    picked.set(s.p.id, slim(s.p))
  }

  // Force-include every plugin of a pack the user named ("from the agency
  // pack"). These bypass MAX/HARD_CAP — the user asked for the pack by name, so
  // its members must reach the model even when lexical overlap is zero.
  for (const pack of detectNamedPacks(prompt)) {
    for (const pid of pack.pluginIds) {
      const p = plugins.find((x) => x.id === pid)
      if (p) picked.set(p.id, slim(p))
    }
  }

  // Force-include delivery connectors for platforms the user named ("publish
  // to X", "post on LinkedIn"). Same bypass as named packs: without this the
  // tokenizer's 3-char floor means the real connector can be absent from the
  // catalog entirely and the model substitutes a content specialist.
  for (const id of detectPlatformConnectors(prompt)) {
    const p = plugins.find((x) => x.id === id)
    if (p) picked.set(p.id, slim(p))
  }

  for (const id of GENERALIST_PLUGIN_IDS) {
    const p = plugins.find((x) => x.id === id)
    if (p) picked.set(p.id, slim(p))
  }

  return [...picked.values()]
}

/**
 * Top ~MAX_SKILLS custom skills by lexical overlap, including cutoff ties,
 * unioned with every universal (pluginIds:["*"]) skill.
 */
export function selectRelevantSkills(
  prompt: string,
  skills: SourceSkill[]
): ComposerSkill[] {
  const promptTokens = new Set(tokenize(prompt))
  const slim = (s: SourceSkill): ComposerSkill => ({
    id: s.id,
    label: s.label,
    description: s.description,
    pluginIds: s.pluginIds,
    category: s.category ?? null,
  })

  const scored = skills
    .map((s) => ({ s, score: overlapScore(promptTokens, `${s.label} ${s.description}`) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)

  const minScore = scored[MAX_SKILLS - 1]?.score ?? 0
  const picked = new Map<string, ComposerSkill>()
  for (const x of scored) {
    if (picked.size >= MAX_SKILLS && x.score < minScore) break
    if (picked.size >= HARD_CAP_SKILLS) break
    picked.set(x.s.id, slim(x.s))
  }

  for (const s of skills) {
    if (Array.isArray(s.pluginIds) && s.pluginIds.includes('*')) picked.set(s.id, slim(s))
  }

  return [...picked.values()]
}

export interface BuildComposerPromptOptions {
  prompt: string
  plugins: SourcePlugin[]
  customSkills: SourceSkill[]
  canvasContext?: string
  refinementInstructions?: string
  /**
   * When false, skip the pre-filter/slim and emit the legacy full catalog
   * (all plugins with color/icon/skills, all skills). Used only by the
   * dev-prompt route to produce an honest before/after byte comparison with
   * identical rules text. Always true on the real generation path.
   */
  filter?: boolean
}

export interface BuildComposerPromptResult {
  systemPrompt: string
  selectedPlugins: ComposerPlugin[]
  selectedSkills: ComposerSkill[]
}

/**
 * Assemble the full Composer system prompt. The CRITICAL RULES / heuristics /
 * TOPOLOGY (fan-out) / DESTINATION / VISUAL LAYOUT sections are the canonical
 * copy — do not let them drift from this function.
 */
export function buildComposerSystemPrompt(
  opts: BuildComposerPromptOptions
): BuildComposerPromptResult {
  const { prompt, plugins, customSkills, filter = true } = opts
  const canvasContext = opts.canvasContext ?? ''
  const refinementInstructions = opts.refinementInstructions ?? ''

  let selectedPlugins: ComposerPlugin[]
  let selectedSkills: ComposerSkill[]
  let pluginCatalog: unknown[]
  let skillCatalog: ComposerSkill[]

  if (filter) {
    selectedPlugins = selectRelevantPlugins(prompt, plugins)
    selectedSkills = selectRelevantSkills(prompt, customSkills)
    pluginCatalog = selectedPlugins
    skillCatalog = selectedSkills
  } else {
    // Legacy full-catalog shape (for byte-comparison only).
    selectedPlugins = plugins.map((p) => ({ id: p.id, name: p.name, description: p.description }))
    selectedSkills = customSkills.map((s) => ({
      id: s.id,
      label: s.label,
      description: s.description,
      pluginIds: s.pluginIds,
      category: s.category ?? null,
    }))
    pluginCatalog = plugins.map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description,
      color: p.color,
      icon: p.icon,
      skills: p.skills,
    }))
    skillCatalog = selectedSkills
  }

  // PACK FOCUS — when the user names a pack, tell the model exactly which
  // plugins belong to it so it BUILDS from them, not merely has them available.
  const namedPacks = filter ? detectNamedPacks(prompt) : []
  let packFocus = ""
  if (namedPacks.length > 0) {
    const byPack = namedPacks
      .map((pack) => {
        const members = pack.pluginIds
          .map((pid) => plugins.find((p) => p.id === pid))
          .filter((p): p is SourcePlugin => !!p)
          .map((p) => `  - ${p.id} (${p.name})`)
          .join("\n")
        return `${pack.label} plugins:\n${members}`
      })
      .join("\n\n")
    packFocus = `\n\nPACK FOCUS — the user explicitly named ${namedPacks
      .map((p) => p.label)
      .join(", ")}. Build the workflow PRIMARILY from these plugins, referencing each by its exact pluginId. Reach outside the pack only when the request needs a capability it lacks (e.g. a delivery connector to actually publish the result).\n${byPack}\n`
  }

  // Partition the catalog so the model can tell content specialists apart
  // from delivery/integration connectors. Membership is the executor SSOT
  // (CONNECTOR_PLUGIN_IDS); works on any entry shape that carries an id, so
  // the legacy filter:false path partitions identically.
  const specialistCatalog: unknown[] = []
  const connectorCatalog: unknown[] = []
  for (const entry of pluginCatalog) {
    const id = (entry as { id?: unknown }).id
    if (typeof id === "string" && CONNECTOR_ID_SET.has(id)) {
      connectorCatalog.push(entry)
    } else {
      specialistCatalog.push(entry)
    }
  }

  const systemPrompt = `You are the Modular9 Agent, an expert AI workflow architect.
Your goal is to build COMPLETE, connected workflows based on user requirements.

AVAILABLE SPECIALISTS (content / analysis nodes, LLM-powered):
${JSON.stringify(specialistCatalog)}

AVAILABLE CONNECTORS (delivery / integration nodes):
${JSON.stringify(connectorCatalog)}

AVAILABLE CUSTOM SKILLS (stack on a specialist node via "activeCustomSkills"; pluginIds:["*"] means universal):
${JSON.stringify(skillCatalog)}
${packFocus}

CRITICAL RULES FOR WORKFLOWS:
1. START WITH A TRIGGER: The FIRST node is ALWAYS a trigger (type: "trigger"). It carries the workflow's input, and the first specialist receives the trigger's output via an edge. Pick the trigger type by how the workflow starts: "chat" when the user supplies content at run time (e.g. "review a contract", "take a blog post"); "webhook" for external events (a form submission, an incoming message, a third-party callback); "cron" for schedules ("daily", "weekly", "every morning").
2. CONNECT EVERYTHING: Use edges to connect nodes. Nodes MUST be connected from sourceHandle "out" to targetHandle "in".
3. FILTERS ARE OPT-IN: Leave edges as plain passthrough by default (filterEnabled: false). Only set filterEnabled: true and add a filterInstruction when you actually need to transform, reshape, or gate data between two nodes. Adding a filter that just says "pass output through" wastes an LLM call and can mask upstream failures.
4. SKILL SELECTION: Leave "selectedSkill" as null (default) — the plugin uses ALL its skills automatically. Only set a specific skill if the user explicitly asks to narrow focus.

PLUGIN SELECTION HEURISTICS:
1. Match specialist to task semantics, not surface keywords. Prefer the most specialized plugin whose description aligns with the user's intent.
2. For UI / component / landing-page / hero / form work, pick a frontend specialist (frontend-developer, senior-frontend, frontend-design). Do NOT default to artifacts-builder for UI work.
3. For brand-styled UI (e.g. "like Stripe", "Linear-inspired", "Vercel-style"), stack the matching design-md-{brand} skill in activeCustomSkills on the frontend specialist. Discover available brands from the AVAILABLE CUSTOM SKILLS catalog above (skills with category "Design Systems").
4. For multi-step content / data pipelines (research → strategy → writing → publish; transcript → summary → thumbnail; etc.), decompose into one specialist per logical step. Do NOT collapse into a single Artifacts Builder.
5. artifacts-builder is for one-off interactive HTML / visualization output. It is not a default fallback for "build a [thing]".

NODE STRUCTURES:
- Trigger: { id: "uuid", type: "trigger", position: {x,y}, data: { type: "chat"|"cron"|"webhook", config: {}, enabled: true } }
- Specialist: { id: "uuid", type: "specialist", position: {x,y}, data: { pluginId, pluginName, selectedSkill, activeCustomSkills: string[] (default []) } }
  Emit ONLY those four data fields. Do NOT emit pluginColor, pluginIcon, or skills — the canvas fills those from pluginId. Emitting them wastes output tokens and is ignored.
- Connector node (github, slack, firecrawl, ...): same shape as Specialist, plus a fifth data field connectorConfig: { "action": "<action-id>", "auth": {}, "params": {} } so the action is pre-selected on the canvas. Leave auth and params empty — the user fills them in.

EDGE STRUCTURE:
- { id: "uuid", source: "node-id", target: "node-id", sourceHandle: "out", targetHandle: "in", data: { filterEnabled: false, filterInstruction: null } }

TOPOLOGY (how data flows — this determines the edges, independent of placement):
When one step produces content for multiple independent targets, branch from that step to each target in PARALLEL (fan-out), not in a chain. Only chain nodes when each step's output is the direct input to the next.
Example: repurpose a blog post → [LinkedIn post, X thread, Instagram caption]. The repurpose step branches to all three in parallel, since none of them feeds the others.

SOURCE GROUNDING (where the workflow starts):
If the request analyzes existing material the model cannot see — audit, review, analyze, or scan "my repo", "my code", a pull request, or a website — insert a source-read connector node IMMEDIATELY after the trigger, BEFORE any analysis specialists: github (action "get_contents" to read files, "get_tree" for repo structure, "get_pr_diff" for a PR) or firecrawl (action "scrape") for a URL. Give that connector node data.connectorConfig: { "action": "<action-id>", "auth": {}, "params": {} } so the action is pre-selected; the user fills in credentials and the repo/path. Analysis specialists must receive real source content as their input — never let them generate findings from the request text alone.

DESTINATION (where the workflow ends):
If the request implies delivery (email, post, publish, send, push, notify, escalate, save) the workflow MUST end with a node from AVAILABLE CONNECTORS above, never a content specialist. Social delivery connectors: twitter, instagram, youtube-connector, linkedin-connector, facebook-pages. Plugins like *-copy or caption-writer are content SPECIALISTS: they WRITE the content and must FEED the connector via an edge; they never replace the connector and are never duplicated alongside it as the terminal node. Example: "publish to X" ends in the twitter connector, optionally fed by twitter-copy upstream. If no delivery is implied, the terminal specialist's output is the deliverable; no connector node is needed.

VISUAL LAYOUT (node placement only — has NO effect on data flow or edges):
Spacing: x+350px per column. Start a new row every 3 nodes. This is purely where nodes sit on the canvas; both fan-out branches and chains are expressed through edges, never through position.${canvasContext}${refinementInstructions}

RESPONSE:
Return JSON ONLY. No preamble.
{
  "message": "Short confirmation.",
  "summary": "Technical explanation.",
  "changes": { "nodes": [...], "edges": [...] }
}`

  return { systemPrompt, selectedPlugins, selectedSkills }
}
