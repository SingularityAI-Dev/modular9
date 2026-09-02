"use client"
import { useTransition } from "react"
import { Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { TestConnectionButton } from "./test-connection-button"
import { deleteApiKey } from "@/actions/credentials"
import { invalidateClientModelCatalog } from "@/lib/models/use-model-catalog"
import { useRouter } from "next/navigation"

interface ApiKeyRowProps {
  provider: string
  maskedKey: string
  keyId: string
}

export function ApiKeyRow({ provider, maskedKey, keyId: _keyId }: ApiKeyRowProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  function handleDelete() {
    startTransition(async () => {
      await deleteApiKey(provider)
      // The model pickers read a shared client-side catalog; a key change alters
      // which providers (and models) this tenant can reach, so refetch it.
      invalidateClientModelCatalog()
      router.refresh()
    })
  }

  return (
    <div className="flex items-center gap-2">
      <code className="text-xs font-mono text-muted-foreground bg-muted px-2 py-0.5 rounded">
        {maskedKey}
      </code>
      <TestConnectionButton provider={provider} />
      <Button
        variant="ghost"
        size="icon"
        className="h-7 w-7 text-muted-foreground hover:text-destructive"
        onClick={handleDelete}
        disabled={isPending}
        aria-label={`Delete ${provider} API key`}
      >
        <Trash2 className="h-3.5 w-3.5" />
      </Button>
    </div>
  )
}
