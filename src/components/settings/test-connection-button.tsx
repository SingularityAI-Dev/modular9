"use client"
import { useState, useTransition } from "react"
import { CheckCircle, XCircle, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { testConnection } from "@/actions/credentials"

interface TestConnectionButtonProps {
  provider: string
}

export function TestConnectionButton({ provider }: TestConnectionButtonProps) {
  const [result, setResult] = useState<{ success: boolean; message: string } | null>(null)
  const [isPending, startTransition] = useTransition()

  function handleTest() {
    setResult(null)
    startTransition(async () => {
      const res = await testConnection(provider)
      setResult(res)
    })
  }

  return (
    <div className="flex items-center gap-1.5">
      <Button
        variant="ghost"
        size="sm"
        className="h-7 text-xs"
        onClick={handleTest}
        disabled={isPending}
      >
        {isPending ? (
          <Loader2 className="h-3 w-3 animate-spin mr-1" />
        ) : null}
        Test
      </Button>
      {result && (
        <span className={`flex items-center gap-1 text-xs ${result.success ? "text-green-500" : "text-destructive"}`}>
          {result.success ? (
            <CheckCircle className="h-3 w-3" />
          ) : (
            <XCircle className="h-3 w-3" />
          )}
          {result.message}
        </span>
      )}
    </div>
  )
}
