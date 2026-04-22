'use server'

/**
 * improvePrompt — Server action that uses the LLM to enhance a user's prompt.
 *
 * Takes a raw user prompt and returns an improved, more detailed and structured
 * version using the user's default LLM model.
 *
 * Phase 32: Improve Prompt feature for Chat Trigger input.
 */

import { auth } from '@/lib/auth'
import { callLLM } from '@/lib/execution/llm-gateway'
import { DEFAULT_MODEL } from '@/lib/execution/default-model'
import { db } from '@/lib/db'
import { users } from '@/lib/db/schema'
import { eq } from 'drizzle-orm'

const IMPROVE_SYSTEM_PROMPT = `You are an expert prompt engineer. Your task is to take a user's rough, brief prompt and transform it into a detailed, well-structured, and effective prompt that will produce the best possible output from an AI workflow.

Rules:
1. Preserve the user's intent — do NOT change what they're asking for
2. Add specificity: who is the target audience, what format should the output be in, what constraints matter
3. Add structure: break complex requests into numbered steps or sections
4. Add quality signals: specify the tone, depth, length, and style expected
5. Add context signals: suggest what background knowledge to apply
6. Keep it concise — don't pad with fluff. Every sentence should add value
7. Output ONLY the improved prompt text — no meta-commentary, no "Here's your improved prompt", no markdown wrappers
8. If the original prompt is already detailed and well-structured, make only minor refinements`

export async function improvePrompt(prompt: string): Promise<{ improved: string; error?: string }> {
  try {
    // Authenticate
    const session = await auth()
    if (!session?.user?.id) {
      return { improved: prompt, error: 'Not authenticated' }
    }

    const userId = session.user.id

    // Get user's default model
    const user = await db.query.users.findFirst({
      where: eq(users.id, userId),
      columns: { defaultModel: true },
    })

    const model = user?.defaultModel ?? DEFAULT_MODEL

    const result = await callLLM({
      userId,
      model,
      system: IMPROVE_SYSTEM_PROMPT,
      prompt: `Improve this prompt:\n\n${prompt}`,
      maxOutputTokens: 2048,
    })

    return { improved: result.text.trim() }
  } catch (err: any) {
    console.error('[improvePrompt] Failed:', err?.message ?? err)
    return { improved: prompt, error: err?.message ?? 'Failed to improve prompt' }
  }
}
