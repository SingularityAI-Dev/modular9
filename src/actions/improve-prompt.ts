'use server'

/**
 * improvePrompt — Server action that uses the LLM to enhance a user's prompt.
 *
 * Takes a raw user prompt and returns an improved, more detailed and structured
 * version using the user's default LLM model.
 *
 * Phase 32: Improve Prompt feature for Chat Trigger input.
 *
 * Localhost mode: when NEXT_PUBLIC_LOCAL_CLAUDE_IMPROVE=true (typically set in
 * .env.local), the action shells out to the local `claude` CLI instead of
 * hitting the NVIDIA-served default model. Cloud Vercel never sets the flag,
 * so the production path stays bit-identical.
 */

import { auth } from '@/lib/auth'
import { callUtilityLLMWithFallback } from '@/lib/execution/utility-llm'
import { resolveUtilityModelChain } from '@/lib/execution/model-resolver'
import { getErrorMessage } from '@/lib/error-message'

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

function isLocalClaudeImproveEnabled(): boolean {
  return process.env.NEXT_PUBLIC_LOCAL_CLAUDE_IMPROVE === 'true'
}

async function improveViaClaudeCli(prompt: string): Promise<string> {
  const { execFile } = await import('child_process')
  const { execSync } = await import('child_process')
  const { promisify } = await import('util')
  const execFileAsync = promisify(execFile)

  let claudeBin = process.env.CLAUDE_CLI_PATH?.trim() || ''
  if (!claudeBin) {
    try {
      claudeBin = execSync('/bin/zsh -l -c "which claude"', { encoding: 'utf8' }).trim()
    } catch {
      try {
        claudeBin = execSync('which claude', { shell: '/bin/sh', encoding: 'utf8' }).trim()
      } catch {
        claudeBin = ''
      }
    }
  }
  if (!claudeBin) claudeBin = 'claude'

  const composed = `${IMPROVE_SYSTEM_PROMPT}\n\nImprove this prompt:\n\n${prompt}`
  const { stdout } = await execFileAsync(
    claudeBin,
    ['-p', composed, '--output-format', 'json'],
    { timeout: 120_000, maxBuffer: 10 * 1024 * 1024, env: { ...process.env } },
  )

  const raw = stdout || ''
  let text = raw
  try {
    const parsed = JSON.parse(raw)
    if (parsed && typeof parsed === 'object' && 'result' in parsed) {
      text = String((parsed as Record<string, unknown>).result)
    }
  } catch {
    // not JSON — use raw stdout
  }
  return text.trim()
}

export async function improvePrompt(prompt: string): Promise<{ improved: string; error?: string }> {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return { improved: prompt, error: 'Not authenticated' }
    }

    if (isLocalClaudeImproveEnabled()) {
      const improved = await improveViaClaudeCli(prompt)
      if (!improved) {
        return { improved: prompt, error: 'Claude CLI returned no output' }
      }
      return { improved }
    }

    const userId = session.user.id
    // Credential-aware, free-first with provider fallback: a free NVIDIA key
    // wins when present, but if it fails transiently (NIM 503) the chain
    // advances to whichever other BYOK provider the user holds.
    const result = await callUtilityLLMWithFallback({
      userId,
      models: await resolveUtilityModelChain(userId),
      system: IMPROVE_SYSTEM_PROMPT,
      prompt: `Improve this prompt:\n\n${prompt}`,
      maxOutputTokens: 2048,
    })

    return { improved: result.text.trim() }
  } catch (err) {
    console.error('[improvePrompt] Failed:', getErrorMessage(err) || err)
    return { improved: prompt, error: getErrorMessage(err) || 'Failed to improve prompt' }
  }
}
