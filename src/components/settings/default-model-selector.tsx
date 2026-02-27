"use client"
import { useTransition } from "react"
import { useRouter } from "next/navigation"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { saveDefaultModel } from "@/actions/credentials"

const MODELS = [
  { value: "gpt-4o-mini", label: "GPT-4o Mini" },
  { value: "gpt-4o", label: "GPT-4o" },
  { value: "claude-3-5-haiku-20241022", label: "Claude 3.5 Haiku" },
  { value: "claude-3-5-sonnet-20241022", label: "Claude 3.5 Sonnet" },
  { value: "gemini-2.0-flash", label: "Gemini 2.0 Flash" },
  { value: "gemini-1.5-pro", label: "Gemini 1.5 Pro" },
  { value: "openrouter/auto", label: "OpenRouter Auto" },
  { value: "nvidia/llama-3.1-nemotron-70b-instruct", label: "Nvidia Nemotron 70B" },
]

interface DefaultModelSelectorProps {
  currentModel: string
}

export function DefaultModelSelector({ currentModel }: DefaultModelSelectorProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  function handleChange(model: string) {
    startTransition(async () => {
      await saveDefaultModel(model)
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
    </div>
  )
}
