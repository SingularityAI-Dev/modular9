"use client"
import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { saveApiKey } from "@/actions/credentials"

interface ApiKeyFormProps {
  provider: string
  hasExisting: boolean
}

export function ApiKeyForm({ provider, hasExisting }: ApiKeyFormProps) {
  const router = useRouter()
  const [value, setValue] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!value.trim()) {
      setError("API key cannot be empty.")
      return
    }
    setError(null)
    startTransition(async () => {
      try {
        await saveApiKey(provider, value.trim())
        setValue("")
        router.refresh()
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to save key.")
      }
    })
  }

  return (
    <form onSubmit={handleSubmit} className="flex items-center gap-2">
      <Input
        type="password"
        placeholder={hasExisting ? "Replace existing key..." : "Paste API key..."}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        className="h-8 text-sm font-mono flex-1"
        autoComplete="off"
        spellCheck={false}
      />
      <Button
        type="submit"
        size="sm"
        variant="secondary"
        className="h-8 text-xs shrink-0"
        disabled={isPending || !value.trim()}
      >
        {isPending ? "Saving..." : hasExisting ? "Update" : "Save"}
      </Button>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </form>
  )
}
