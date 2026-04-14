import { Separator } from "@/components/ui/separator"
import { ApiKeyManager } from "@/components/settings/api-key-manager"
import Link from "next/link"
import { ArrowLeft } from "lucide-react"

/**
 * API Keys settings page.
 *
 * Lives inside the (platform) route group so it inherits the platform layout.
 * CRUD operations happen client-side in <ApiKeyManager> via fetch to
 * /api/api-keys (which is session-auth only — see Plan 21-01).
 */
export default function ApiKeysPage() {
  return (
    <div className="max-w-2xl mx-auto py-8 px-4 space-y-8">
      <div className="flex items-center gap-3">
        <Link
          href="/settings"
          className="rounded-md p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          aria-label="Back to settings"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <div>
          <h1 className="text-lg font-semibold text-foreground">API Keys</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Generate API keys for headless access via MCP or HTTP. Keys are shown once on creation.
          </p>
        </div>
      </div>

      <Separator />

      <ApiKeyManager />
    </div>
  )
}
