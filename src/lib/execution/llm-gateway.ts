/**
 * Unified LLM gateway for Modular9 workflows.
 * 
 * Uses direct fetch for NVIDIA to ensure maximum precision and endpoint compatibility.
 */

import { streamText, generateText } from "ai"
import { createOpenAI } from "@ai-sdk/openai"
import { createAnthropic } from "@ai-sdk/anthropic"
import { eq, and } from "drizzle-orm"
import { decryptApiKey } from "@/lib/crypto"
import { db } from "@/lib/db"
import { encryptedCredentials } from "@/lib/db/schema"
import { MissingCredentialError, CredentialDecryptionError } from "./errors"

// ---------------------------------------------------------------------------
// Provider inference
// ---------------------------------------------------------------------------

export function inferProvider(model: string): "openai" | "anthropic" | "nvidia" {
  if (model.startsWith("claude")) return "anthropic"
  if (
    model.startsWith("gpt") ||
    model.startsWith("o1") ||
    model.startsWith("o3")
  )
    return "openai"
  if (
    model.startsWith("nvidia/") ||
    model.startsWith("deepseek") ||
    model.startsWith("meta/") ||
    model.startsWith("mistralai/") ||
    model.startsWith("qwen/") ||
    model.includes("nemotron")
  )
    return "nvidia"
  return "openai"
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface LLMCallParams {
  userId: string
  model: string
  system: string
  prompt: string
  maxOutputTokens?: number
  signal?: AbortSignal
  onChunk?: (textDelta: string) => void
  onFinish?: (usage: { promptTokens: number; completionTokens: number }) => void
}

export interface LLMCallResult {
  text: string
  usage: { promptTokens: number; completionTokens: number }
}

// ---------------------------------------------------------------------------
// Main gateway function
// ---------------------------------------------------------------------------

export async function callLLM({
  userId,
  model,
  system,
  prompt,
  maxOutputTokens = 4096,
  signal,
  onChunk,
  onFinish,
}: LLMCallParams): Promise<LLMCallResult> {
  const provider = inferProvider(model)

  const credential = await db.query.encryptedCredentials.findFirst({
    where: and(
      eq(encryptedCredentials.userId, userId),
      eq(encryptedCredentials.provider, provider)
    ),
  })

  if (!credential) {
    throw new MissingCredentialError(provider, userId)
  }

  let apiKey: string
  try {
    apiKey = decryptApiKey(credential.encryptedKey)
  } catch {
    throw new CredentialDecryptionError(provider)
  }
  if (!apiKey || typeof apiKey !== "string") {
    throw new CredentialDecryptionError(provider)
  }

  // --- NVIDIA SPECIAL HANDLING (Direct Fetch for Precision) ---
  if (provider === "nvidia") {
    console.log(`[LLMGateway] Direct call to NVIDIA NIM for ${model}`)
    
    try {
      const response = await fetch("https://integrate.api.nvidia.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: model,
          messages: [
            { role: "system", content: system },
            { role: "user", content: prompt },
          ],
          max_tokens: maxOutputTokens,
          temperature: 0.1,
          stream: false, // Agent logic prefers non-streaming for JSON stability
        }),
        signal,
      })

      if (!response.ok) {
        const errorText = await response.text()
        console.error("[LLMGateway] NVIDIA API Error:", errorText)
        const err = new Error(`NVIDIA API Error (${response.status}): ${errorText}`) as Error & { status: number; provider: string; model: string }
        err.status = response.status
        err.provider = "nvidia"
        err.model = model
        throw err
      }

      const data = await response.json()
      const text = data.choices?.[0]?.message?.content || ""
      const usage = {
        promptTokens: data.usage?.prompt_tokens || 0,
        completionTokens: data.usage?.completion_tokens || 0,
      }

      onFinish?.(usage)
      return { text, usage }
    } catch (error: any) {
      console.error("[LLMGateway] NVIDIA Fetch Error:", error)
      throw error
    }
  }

  // --- STANDARD PROVIDERS (AI SDK) ---
  let modelInstance
  if (provider === "anthropic") {
    modelInstance = createAnthropic({ apiKey })(model)
  } else {
    modelInstance = createOpenAI({ apiKey })(model)
  }

  if (onChunk) {
    const result = streamText({
      model: modelInstance,
      system,
      prompt,
      maxOutputTokens,
      abortSignal: signal,
      onChunk: ({ chunk }) => {
        if (chunk.type === "text-delta") {
          const delta = (chunk as any).text || (chunk as any).textDelta
          if (delta) onChunk?.(delta)
        }
      },
      onFinish: ({ totalUsage }) => {
        onFinish?.({
          promptTokens: totalUsage.inputTokens ?? 0,
          completionTokens: totalUsage.outputTokens ?? 0,
        })
      },
    })

    const [text, usage] = await Promise.all([result.text, result.usage])
    return {
      text,
      usage: {
        promptTokens: usage.inputTokens ?? 0,
        completionTokens: usage.outputTokens ?? 0,
      },
    }
  } else {
    const result = await generateText({
      model: modelInstance,
      system,
      prompt,
      maxOutputTokens,
      abortSignal: signal,
    })

    const usage = {
      promptTokens: result.usage.inputTokens ?? 0,
      completionTokens: result.usage.outputTokens ?? 0,
    }
    onFinish?.(usage)

    return {
      text: result.text,
      usage,
    }
  }
}
