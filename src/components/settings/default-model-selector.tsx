"use client"
import { useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Check, RefreshCw } from "lucide-react"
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
import { parseModelRef, PROVIDER_LABELS } from "@/lib/models/providers"
import {
  invalidateClientModelCatalog,
  useModelCatalog,
  type CatalogGroup,
  type CatalogModel,
} from "@/lib/models/use-model-catalog"

// ---------------------------------------------------------------------------
// The model list is fetched live from /api/models: one group per provider the
// tenant holds a key for, populated from that provider's own model-list
// endpoint. There is deliberately no hardcoded model array in this file, the
// previous one showed every tenant the same options regardless of their keys,
// and went stale whenever a provider retired a model.
// ---------------------------------------------------------------------------

interface DefaultModelSelectorProps {
  currentModel: string
}

/**
 * A saved default that predates the catalog (a bare model string) or whose
 * provider key has since been removed is still offered, labelled as such, so
 * the trigger never renders blank and the user can see what they are replacing.
 */
function buildGhostOption(currentModel: string, allModels: CatalogModel[]): CatalogModel | null {
  if (!currentModel) return null
  if (allModels.some((m) => m.value === currentModel)) return null
  const { provider, model } = parseModelRef(currentModel)
  const label = PROVIDER_LABELS[provider] ?? provider
  return { value: currentModel, label: `${model} (${label}, no active key)` }
}

function CatalogNotices({
  showEmpty,
  loadError,
  saveError,
  failed,
}: {
  showEmpty: boolean
  loadError: string | null
  saveError: string | null
  failed: CatalogGroup[]
}) {
  return (
    <>
      {showEmpty && (
        <p className="text-xs text-muted-foreground">
          No models available. Add an API key above and the models that key unlocks will appear here.
        </p>
      )}
      {loadError && <p className="text-xs text-red-400">{loadError}</p>}
      {saveError && <p className="text-xs text-red-400">{saveError}</p>}
      {failed.map((group) => (
        <p key={group.provider} className="text-xs text-amber-400">
          {group.label}: {group.error}
        </p>
      ))}
    </>
  )
}

export function DefaultModelSelector({ currentModel }: DefaultModelSelectorProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [saved, setSaved] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  // Shared with the canvas node pickers: one fetch per page, refetched by
  // invalidateClientModelCatalog() whenever a key is saved or deleted above.
  const catalog = useModelCatalog()
  const groups: CatalogGroup[] | null = catalog.status === "ready" ? catalog.groups : null
  const loadError = catalog.status === "error" ? catalog.message : null

  const populated = useMemo(() => (groups ?? []).filter((g) => g.models.length > 0), [groups])
  const allModels = useMemo(() => populated.flatMap((g) => g.models), [populated])
  const failed = useMemo(() => (groups ?? []).filter((g) => g.error), [groups])

  const ghost = useMemo(
    () => buildGhostOption(currentModel, allModels),
    [allModels, currentModel]
  )

  function handleChange(model: string) {
    setSaved(false)
    setSaveError(null)
    startTransition(async () => {
      try {
        await saveDefaultModel(model)
        setSaved(true)
        setTimeout(() => setSaved(false), 3000)
        router.refresh()
      } catch (error) {
        setSaveError(error instanceof Error ? error.message : "Could not save the model.")
      }
    })
  }

  const loading = catalog.status === "loading"
  const empty = !loading && allModels.length === 0

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-3">
        <Select
          value={currentModel || undefined}
          onValueChange={handleChange}
          disabled={isPending || loading || empty}
        >
          <SelectTrigger className="w-72 h-8 text-sm">
            <SelectValue placeholder={loading ? "Loading models..." : "Select default model"} />
          </SelectTrigger>
          <SelectContent>
            {ghost && (
              <SelectGroup>
                <SelectLabel className="text-xs text-muted-foreground">Current</SelectLabel>
                <SelectItem value={ghost.value}>{ghost.label}</SelectItem>
              </SelectGroup>
            )}
            {populated.map((group) => (
              <SelectGroup key={group.provider}>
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

        <button
          type="button"
          onClick={() => invalidateClientModelCatalog()}
          disabled={loading || isPending}
          className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground disabled:opacity-50"
          aria-label="Refresh model list"
        >
          <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>

        {isPending && <span className="text-xs text-muted-foreground">Saving...</span>}
        {saved && !isPending && (
          <span className="flex items-center gap-1 text-xs text-green-400">
            <Check className="h-3 w-3" />
            Saved
          </span>
        )}
      </div>

      <CatalogNotices
        showEmpty={empty && !loadError}
        loadError={loadError}
        saveError={saveError}
        failed={failed}
      />
    </div>
  )
}
