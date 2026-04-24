/**
 * Server-only prompt composition for custom skills.
 *
 * This module resolves `modifierPrompt` content for Phase-32 design-md/Stitch skills
 * server-side so the ~534 KB of DESIGN_MD strings never ship to the client bundle.
 * See Phase 32.1 (DSP-BUN-01..03) for the bundle-size motivation.
 *
 * Import boundary: this module MUST NOT be imported by any 'use client' component.
 * The `.server.ts` filename suffix and this comment document that contract.
 * The `server-only` package import was removed because it throws at runtime in the
 * BullMQ worker (tsx, plain Node — no Next.js bundler shim). See commit 2454980
 * for the same class of fix across knowledge-base worker files.
 */

import { DESIGN_MD } from './plugins/skills/design-md/generated'
import { SKILL_BY_ID } from './custom-skills'

// Inlined Stitch prompt — previously lived in custom-skills.ts. Kept here verbatim
// so the full 6-rule prompt ships to the worker but not to the client.
// Attribution: distilled from Google Stitch documentation (https://stitch.withgoogle.com/docs/sdk/ai-sdk/).
const STITCH_AI_SDK_PROMPT = `Structure your output as Stitch-compatible UI specifications. Follow these rules:

1. SCREEN-BY-SCREEN: Decompose the UI into individual screens or components — describe each separately. Never combine multiple screens in a single spec.

2. COMPONENT REFERENCES: Name each element precisely: "primary CTA button", "hero section heading", "navigation top bar". Avoid vague labels like "the button" or "the header".

3. DESIGN TOKENS: For any colors, typography, or spacing, use the token schema pattern: primary color (#hexvalue, "semantic purpose"), type scale (h1: font/size/weight, body: font/size), and component tokens (button-primary: background, text, border-radius).

4. REACT PROPS: When generating component specs, include: component name (PascalCase), key props (type, onClick, className hints), and variant names for states (default, hover, active, disabled).

5. ONE-TWO CHANGES: Limit each spec to 1-2 visual changes. If the upstream prompt requires many changes, split them into sequential specs labeled Step 1, Step 2, etc.

6. AVOID VERBOSITY: Keep each component spec under 500 words. Stitch ignores excess text and may omit components from very long prompts.

Attribution: guidance derived from Google Stitch documentation (https://stitch.withgoogle.com/docs/sdk/ai-sdk/).`

/**
 * Resolves a skill ID to its modifier-prompt content (server-side only).
 * - `design-md-*` IDs read from DESIGN_MD[slug]
 * - `stitch-ai-sdk-prompt-authoring` returns STITCH_AI_SDK_PROMPT
 * - All other IDs fall back to SKILL_BY_ID[skillId].modifierPrompt (legacy inline skills)
 * - Returns null when no content is found.
 */
export function getModifierPrompt(skillId: string): string | null {
  if (skillId.startsWith('design-md-')) {
    const slug = skillId.slice('design-md-'.length)
    return DESIGN_MD[slug] ?? null
  }
  if (skillId === 'stitch-ai-sdk-prompt-authoring') {
    return STITCH_AI_SDK_PROMPT
  }
  const legacy = SKILL_BY_ID[skillId]?.modifierPrompt
  return legacy && legacy.length > 0 ? legacy : null
}

/**
 * Composes the modifier-prompt stack for a list of active skill IDs.
 * Iteration order is preserved (user-defined stack order).
 * Missing skills and empty prompts are skipped silently.
 *
 * Output format (identical to pre-refactor assembleSkillModifiers):
 *   \n\n---SKILL: {label}---
 *   {modifierPrompt}
 *   ---END SKILL---
 */
export function assembleSkillModifiers(activeSkillIds: string[]): string {
  if (activeSkillIds.length === 0) return ''

  const blocks: string[] = []
  for (const skillId of activeSkillIds) {
    const skill = SKILL_BY_ID[skillId]
    if (!skill) continue
    const prompt = getModifierPrompt(skillId)
    if (!prompt) continue
    blocks.push(`---SKILL: ${skill.label}---\n${prompt}\n---END SKILL---`)
  }

  return blocks.length > 0 ? '\n\n' + blocks.join('\n\n') : ''
}
