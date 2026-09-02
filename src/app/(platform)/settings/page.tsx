import { getApiKeys, getDefaultModel, getJurisdiction } from "@/actions/credentials"
import { auth } from "@/lib/auth"
import { redirect } from "next/navigation"
import { ApiKeyRow } from "@/components/settings/api-key-row"
import { ApiKeyForm } from "@/components/settings/api-key-form"
import { DefaultModelSelector } from "@/components/settings/default-model-selector"
import { JurisdictionSelector } from "@/components/settings/jurisdiction-selector"
import { UsageCard } from "@/components/settings/usage-card"
import { Separator } from "@/components/ui/separator"
import Link from "next/link"
import { ArrowLeft } from "lucide-react"

const PROVIDERS = [
  { id: "anthropic", label: "Anthropic" },
  { id: "openai", label: "OpenAI" },
  { id: "gemini", label: "Google Gemini" },
  { id: "openrouter", label: "OpenRouter" },
  { id: "huggingface", label: "Hugging Face" },
  { id: "groq", label: "Groq" },
  { id: "mistral", label: "Mistral AI" },
  { id: "cerebras", label: "Cerebras" },
  { id: "together", label: "Together AI" },
  { id: "deepinfra", label: "DeepInfra" },
  { id: "nvidia", label: "Nvidia NIM (models may not run on your account)" },
  { id: "firecrawl", label: "Firecrawl" },
]

export default async function SettingsPage() {
  const session = await auth()
  if (!session?.user?.id) redirect("/login")

  const [savedKeys, defaultModel, jurisdiction] = await Promise.all([
    getApiKeys(),
    getDefaultModel(),
    getJurisdiction().catch(() => null), // graceful fallback if jurisdiction column doesn't exist yet
  ])

  const savedMap = new Map(savedKeys.map((k) => [k.provider, k]))

  return (
    <div className="max-w-2xl mx-auto py-8 px-4 space-y-8">
      <div className="flex items-center gap-3">
        <Link
          href="/canvas"
          className="rounded-md p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          aria-label="Back to canvas"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <div>
          <h1 className="text-lg font-semibold text-foreground">Settings</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Manage your API keys and preferences.
          </p>
        </div>
      </div>

      <Separator />

      <section className="space-y-4">
        <div>
          <h2 className="text-sm font-medium text-foreground">Usage</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Tokens and runs recorded for the current period.
          </p>
        </div>
        <UsageCard userId={session.user.id} />
      </section>

      <Separator />

      <section className="space-y-4">
        <div>
          <h2 className="text-sm font-medium text-foreground">API Keys</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Keys are encrypted at rest. Only the last 4 characters are shown.
          </p>
        </div>
        <div className="space-y-3">
          {PROVIDERS.map((provider) => {
            const saved = savedMap.get(provider.id)
            return (
              <div key={provider.id} className="rounded-lg border border-border p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-foreground">{provider.label}</span>
                  {saved && (
                    <ApiKeyRow
                      provider={provider.id}
                      maskedKey={saved.maskedKey}
                      keyId={saved.id}
                    />
                  )}
                </div>
                <ApiKeyForm provider={provider.id} hasExisting={!!saved} />
              </div>
            )
          })}
        </div>
      </section>

      <Separator />

      <section className="space-y-4">
        <div>
          <h2 className="text-sm font-medium text-foreground">Default Model</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Used as the default for new nodes. Override per-node on the canvas.
          </p>
        </div>
        <DefaultModelSelector currentModel={defaultModel} />
      </section>

      <Separator />

      <section className="space-y-4">
        <div>
          <h2 className="text-sm font-medium text-foreground">Your Jurisdiction</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Filters custom skills and applies local regulatory context to workflow executions.
          </p>
        </div>
        <JurisdictionSelector currentJurisdiction={jurisdiction} />
      </section>

      <Separator />

      <section className="space-y-4">
        <div>
          <h2 className="text-sm font-medium text-foreground">Knowledge Bases</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Create document collections and ground specialist outputs in your own content.
          </p>
        </div>
        <Link
          href="/settings/knowledge-bases"
          className="inline-flex items-center gap-2 text-sm text-primary hover:underline"
        >
          Manage Knowledge Bases →
        </Link>
      </section>

      <Separator />

      <section className="space-y-4">
        <div>
          <h2 className="text-sm font-medium text-foreground">API Keys</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Generate keys for headless API access via MCP tools or HTTP.
          </p>
        </div>
        <Link
          href="/settings/api-keys"
          className="inline-flex items-center gap-2 text-sm text-primary hover:underline"
        >
          Manage API Keys →
        </Link>
      </section>
    </div>
  )
}
