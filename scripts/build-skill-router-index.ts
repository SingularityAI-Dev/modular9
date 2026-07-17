/**
 * Offline build for the Smart Skill Router index (Brief 002).
 *
 * Embeds every CUSTOM_SKILLS entry once and writes the committed index at
 * src/lib/execution/skill-router-index.json. The committed JSON is the artifact;
 * re-run this whenever CUSTOM_SKILLS changes so the index-drift test stays green.
 *
 * Run: pnpm tsx --env-file=.env.local scripts/build-skill-router-index.ts
 * Reads NVIDIA_API_KEY from .env.local (the dev's existing key, no new cred).
 *
 * Each embedding input is label + description + getModifierPrompt(id). The 31
 * design-md-* skills and the stitch skill carry NO inline modifierPrompt; their
 * real bodies resolve server-side through getModifierPrompt (backed by DESIGN_MD),
 * so building the input from getModifierPrompt embeds the actual skill content
 * rather than a thin 15-word placeholder. Importing custom-skills.server under tsx
 * is allowed; its boundary rule is client-bundle-only.
 */
import { writeFileSync } from "node:fs"
import { resolve } from "node:path"
import { CUSTOM_SKILLS } from "@/lib/custom-skills"
import { getModifierPrompt } from "@/lib/custom-skills.server"
import { embedTexts } from "@/lib/knowledge-base/embeddings"

// Embedding-model provenance recorded in the committed index. This is the
// embedding axis (nv-embedqa), already hardcoded inside embeddings.ts. It is NOT
// the selection LLM model; that is resolved at runtime via resolveFilterModel and
// never appears as a literal in the router.
const EMBED_MODEL_ID = "nvidia/nv-embedqa-e5-v5"
const EMBED_DIM = 1024
const OUTPUT_PATH = resolve(process.cwd(), "src/lib/execution/skill-router-index.json")

function buildEmbeddingInput(label: string, description: string, body: string): string {
  return `${label}\n${description}\n${body}`
}

async function main(): Promise<void> {
  const apiKey = process.env.NVIDIA_API_KEY?.trim()
  if (!apiKey) {
    throw new Error(
      "NVIDIA_API_KEY is required. Run with: pnpm tsx --env-file=.env.local scripts/build-skill-router-index.ts",
    )
  }

  const inputs: string[] = []
  let designProofId = ""
  let designProofLen = 0
  for (const skill of CUSTOM_SKILLS) {
    const body = getModifierPrompt(skill.id) ?? ""
    const input = buildEmbeddingInput(skill.label, skill.description, body)
    inputs.push(input)
    if (skill.id.startsWith("design-md-") && designProofLen === 0) {
      designProofId = skill.id
      designProofLen = input.length
    }
  }

  console.log(`[build-skill-router-index] embedding ${inputs.length} skills via ${EMBED_MODEL_ID}`)
  const vectors = await embedTexts(inputs, apiKey)
  if (vectors.length !== CUSTOM_SKILLS.length) {
    throw new Error(
      `embedTexts returned ${vectors.length} vectors for ${CUSTOM_SKILLS.length} skills`,
    )
  }

  const skills = CUSTOM_SKILLS.map((skill, i) => {
    const vector = vectors[i]
    if (!vector || vector.length !== EMBED_DIM) {
      throw new Error(
        `skill ${skill.id} produced a ${vector?.length ?? 0}-dim vector, expected ${EMBED_DIM}`,
      )
    }
    return { id: skill.id, vector }
  })

  const index = { model: EMBED_MODEL_ID, dim: EMBED_DIM, skills }
  writeFileSync(OUTPUT_PATH, `${JSON.stringify(index)}\n`, "utf8")

  console.log(`[build-skill-router-index] wrote ${skills.length} vectors to ${OUTPUT_PATH}`)
  console.log(
    `[build-skill-router-index] design-md proof: ${designProofId} input length = ${designProofLen} chars`,
  )
}

main().catch((err) => {
  console.error("[build-skill-router-index] failed:", err)
  process.exit(1)
})
