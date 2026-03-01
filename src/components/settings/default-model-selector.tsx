"use client"
import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Check } from "lucide-react"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { saveDefaultModel } from "@/actions/credentials"

const MODELS = [
  // NVIDIA NIM (free tier)
  { value: "deepseek-ai/deepseek-r1", label: "DeepSeek R1" },
  { value: "nvidia/llama-3.1-nemotron-ultra-253b-v1", label: "Nemotron Ultra 253B" },
  { value: "meta/llama-3.3-70b-instruct", label: "Llama 3.3 70B" },
  { value: "mistralai/mistral-large-2-instruct", label: "Mistral Large 2" },
  { value: "qwen/qwen2.5-72b-instruct", label: "Qwen 2.5 72B" },
  { value: "nvidia/llama-3.1-nemotron-70b-instruct", label: "Nemotron 70B" },
  // OpenAI
  { value: "gpt-4o-mini", label: "GPT-4o Mini" },
  { value: "gpt-4o", label: "GPT-4o" },
  // Anthropic
  { value: "claude-3-5-haiku-20241022", label: "Claude 3.5 Haiku" },
  { value: "claude-3-5-sonnet-20241022", label: "Claude 3.5 Sonnet" },
  // Google Gemini
  { value: "gemini-2.0-flash", label: "Gemini 2.0 Flash" },
  { value: "gemini-1.5-pro", label: "Gemini 1.5 Pro" },
  // OpenRouter
  { value: "openrouter/auto", label: "OpenRouter Auto" },
]

interface DefaultModelSelectorProps {
  currentModel: string
}

export function DefaultModelSelector({ currentModel }: DefaultModelSelectorProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [saved, setSaved] = useState(false)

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
    <div className="flex items-center gap-3">
      <Select defaultValue={currentModel} onValueChange={handleChange} disabled={isPending}>
        <SelectTrigger className="w-64 h-8 text-sm">
          <SelectValue placeholder="Select default model" />
        </SelectTrigger>
        <SelectContent>
          {MODELS.map((m) => (
            <SelectItem key={m.value} value={m.value}>
              {m.label}
            </SelectItem>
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
  )
}
