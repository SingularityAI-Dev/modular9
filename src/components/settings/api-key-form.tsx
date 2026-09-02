"use client"
import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Check } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { saveApiKey } from "@/actions/credentials"
import { invalidateClientModelCatalog } from "@/lib/models/use-model-catalog"

interface ApiKeyFormProps {
  provider: string
  hasExisting: boolean
}

export function ApiKeyForm({ provider, hasExisting }: ApiKeyFormProps) {
  const router = useRouter()
  const [value, setValue] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [isPending, startTransition] = useTransition()

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!value.trim()) {
      setError("API key cannot be empty.")
      return
    }
    setError(null)
    setSaved(false)
    startTransition(async () => {
      try {
        await saveApiKey(provider, value.trim())
        // The model pickers read a shared client-side catalog; a key change alters
        // which providers (and models) this tenant can reach, so refetch it.
        invalidateClientModelCatalog()
        setValue("")
        setSaved(true)
        setTimeout(() => setSaved(false), 3000)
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
      {saved && (
        <span className="flex items-center gap-1 text-xs text-green-400">
          <Check className="h-3 w-3" />
          Saved
        </span>
      )}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </form>
  )
}
