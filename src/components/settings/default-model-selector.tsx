"use client"
import { useState, useTransition, useMemo } from "react"
import { useRouter } from "next/navigation"
import { Check } from "lucide-react"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { saveDefaultModel } from "@/actions/credentials"
import { ANTHROPIC_MODELS } from "@/lib/execution/default-model"

// ---------------------------------------------------------------------------
// All models, grouped by provider. Each group only appears when the user has
// a saved API key for that provider. NVIDIA/NIM is always available (free tier).
// ---------------------------------------------------------------------------

const NVIDIA_MODELS = [
  { value: "nvidia/llama-3.3-nemotron-super-49b-v1", label: "Nemotron Super 49B" },
  { value: "nvidia/llama-3.1-nemotron-ultra-253b-v1", label: "Nemotron Ultra 253B" },
  { value: "meta/llama-4-maverick-17b-128e-instruct", label: "Llama 4 Maverick" },
  { value: "meta/llama-4-scout-17b-16e-instruct", label: "Llama 4 Scout" },
  { value: "meta/llama-3.3-70b-instruct", label: "Llama 3.3 70B" },
  { value: "deepseek-ai/deepseek-v3.2", label: "DeepSeek V3.2" },
  { value: "mistralai/mistral-large-2-instruct", label: "Mistral Large 2" },
  { value: "qwen/qwen3.5-122b-a10b", label: "Qwen 3.5 122B" },
  { value: "qwen/qwq-32b", label: "QwQ 32B" },
]

const OPENAI_MODELS = [
  { value: "gpt-4o-mini", label: "GPT-4o Mini" },
  { value: "gpt-4o", label: "GPT-4o" },
]

// Anthropic SSOT — see default-model.ts
const ANTHROPIC_MODEL_LIST = ANTHROPIC_MODELS

const GEMINI_MODELS = [
  { value: "gemini-2.5-pro", label: "Gemini 2.5 Pro" },
  { value: "gemini-2.5-flash", label: "Gemini 2.5 Flash" },
  { value: "gemini-2.0-flash", label: "Gemini 2.0 Flash" },
  { value: "gemini-1.5-pro", label: "Gemini 1.5 Pro" },
]

const OPENROUTER_MODELS = [
  { value: "openrouter/auto", label: "OpenRouter Auto" },
]

interface DefaultModelSelectorProps {
  currentModel: string
  /** Providers the user has a saved API key for. Used to gate model groups. */
  savedProviders: string[]
}

export function DefaultModelSelector({ currentModel, savedProviders }: DefaultModelSelectorProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [saved, setSaved] = useState(false)

  const providerSet = useMemo(() => new Set(savedProviders), [savedProviders])

  // Build the filtered model groups
  const groups = useMemo(() => {
    const result: Array<{ label: string; models: { value: string; label: string }[] }> = []

    // NVIDIA/NIM always available (free tier)
    result.push({ label: "NVIDIA NIM (Free)", models: NVIDIA_MODELS })

    if (providerSet.has("openai")) {
      result.push({ label: "OpenAI", models: OPENAI_MODELS })
    }
    if (providerSet.has("anthropic")) {
      result.push({ label: "Anthropic", models: ANTHROPIC_MODEL_LIST as { value: string; label: string }[] })
    }
    if (providerSet.has("gemini")) {
      result.push({ label: "Google Gemini", models: GEMINI_MODELS })
    }
    if (providerSet.has("openrouter")) {
      result.push({ label: "OpenRouter", models: OPENROUTER_MODELS })
    }

    return result
  }, [providerSet])

  // Flatten for validation
  const allModels = useMemo(() => groups.flatMap((g) => g.models), [groups])

  // If the saved default is no longer in the available list (key was removed),
  // fall back to the first available model so the select isn't stuck on a ghost value.
  const effectiveModel = useMemo(
    () =>
      allModels.some((m) => m.value === currentModel)
        ? currentModel
        : (allModels[0]?.value ?? currentModel),
    [allModels, currentModel]
  )

  function handleChange(model: string) {
    setSaved(false)
    startTransition(async () => {
      await saveDefaultModel(model)
      setSaved(true)
      setTimeout(() => setSaved(false), 3000)
      router.refresh()
    })
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-3">
        <Select value={effectiveModel} onValueChange={handleChange} disabled={isPending}>
          <SelectTrigger className="w-64 h-8 text-sm">
            <SelectValue placeholder="Select default model" />
          </SelectTrigger>
          <SelectContent>
            {groups.map((group) => (
              <SelectGroup key={group.label}>
                <SelectLabel className="text-xs text-muted-foreground">{group.label}</SelectLabel>
                {group.models.map((m) => (
                  <SelectItem key={m.value} value={m.value}>
                    {m.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            ))}
          </SelectContent>
        </Select>
        {isPending && (
          <span className="text-xs text-muted-foreground">Saving...</span>
        )}
        {saved && !isPending && (
          <span className="flex items-center gap-1 text-xs text-green-400">
            <Check className="h-3 w-3" />
            Saved
          </span>
        )}
      </div>
      {savedProviders.length === 0 && (
        <p className="text-xs text-muted-foreground">
          Add API keys above to unlock more model choices.
        </p>
      )}
    </div>
  )
}
