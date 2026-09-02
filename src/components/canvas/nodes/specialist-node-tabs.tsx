'use client'

// Specialist node inline tabs: Plugin / Skill / Model selection.
//
// The model list is the tenant's LIVE catalog (useModelCatalog -> /api/models),
// not a hardcoded array. The array that used to live here showed every tenant
// the same ~50 NIM/OpenAI/Anthropic entries regardless of which API keys they
// held, and rotted every time a provider retired a model.

import { Layers } from 'lucide-react'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { PLUGIN_PACKS } from '@/lib/plugins/packs'
import { useModelCatalog } from '@/lib/models/use-model-catalog'
import type { PluginManifest } from '@/types/plugin'

interface SpecialistNodeTabsProps {
  plugins: PluginManifest[]
  pluginId: string | null
  selectedModel: string | null
  activeSkillCount: number
  onPluginChange: (pluginId: string) => void
  onModelChange: (model: string) => void
  onOpenSkills: () => void
}

export function SpecialistNodeTabs({
  plugins,
  pluginId,
  selectedModel,
  activeSkillCount,
  onPluginChange,
  onModelChange,
  onOpenSkills,
}: SpecialistNodeTabsProps) {
  const catalog = useModelCatalog()
  const modelGroups = catalog.status === 'ready'
    ? catalog.groups.filter((g) => g.models.length > 0)
    : []

  return (
            <Tabs defaultValue="plugin" className="nodrag">
              <TabsList className="w-full h-7 text-xs">
                <TabsTrigger value="plugin" className="flex-1 text-xs py-0.5">
                  Plugin
                </TabsTrigger>
                <TabsTrigger value="skill" className="flex-1 text-xs py-0.5">
                  Skill
                </TabsTrigger>
                <TabsTrigger value="model" className="flex-1 text-xs py-0.5">
                  Model
                </TabsTrigger>
              </TabsList>

              {/* Plugin tab (NODE-01) */}
              <TabsContent value="plugin" className="mt-1.5">
                <Select
                  value={pluginId ?? undefined}
                  onValueChange={onPluginChange}
                >
                  <SelectTrigger
                    size="sm"
                    className="nodrag nowheel w-full text-xs h-7"
                  >
                    <SelectValue placeholder="Select plugin…" />
                  </SelectTrigger>
                  <SelectContent className="max-h-72">
                    {plugins.length === 0 && (
                      <SelectItem value="_loading" disabled className="text-xs text-muted-foreground">
                        Loading…
                      </SelectItem>
                    )}
                    {PLUGIN_PACKS.map((pack, packIdx) => {
                      const packPlugins = plugins.filter((p) =>
                        pack.pluginIds.includes(p.id)
                      )
                      if (packPlugins.length === 0) return null
                      return (
                        <SelectGroup key={pack.id}>
                          {packIdx > 0 && <SelectSeparator />}
                          <SelectLabel className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70">
                            {pack.label}
                          </SelectLabel>
                          {packPlugins.map((plugin) => (
                            <SelectItem key={plugin.id} value={plugin.id} className="text-xs">
                              {plugin.name}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      )
                    })}
                  </SelectContent>
                </Select>
              </TabsContent>

              {/* Custom skill tab — shows active skill count + opens settings for full management */}
              <TabsContent value="skill" className="mt-1.5">
                <button
                  type="button"
                  className="nodrag flex items-center gap-1.5 rounded-md border border-border hover:border-muted-foreground/50 px-2 h-7 w-full text-left transition-colors"
                  onClick={onOpenSkills}
                >
                  <Layers className="size-3 text-muted-foreground shrink-0" />
                  {activeSkillCount > 0 ? (
                    <>
                      <span className="text-[10px] text-foreground truncate flex-1">
                        {activeSkillCount} skill{activeSkillCount !== 1 ? 's' : ''} active
                      </span>
                      <span className="rounded-full bg-primary/20 text-primary px-1.5 py-px text-[9px] font-bold shrink-0">
                        {activeSkillCount}
                      </span>
                    </>
                  ) : (
                    <span className="text-[10px] text-muted-foreground truncate">
                      Add custom skills…
                    </span>
                  )}
                </button>
              </TabsContent>

              {/* Model tab (NODE-03) */}
              <TabsContent value="model" className="mt-1.5">
                <Select
                  value={selectedModel ?? undefined}
                  onValueChange={onModelChange}
                >
                  <SelectTrigger
                    size="sm"
                    className="nodrag nowheel w-full text-xs h-7"
                  >
                    <SelectValue placeholder="Select model…" />
                  </SelectTrigger>
                  <SelectContent className="max-h-[min(20rem,60vh)]">
                    <SelectGroup>
                      <SelectItem value="__default__" className="text-xs text-muted-foreground italic">
                        Use default model
                      </SelectItem>
                    </SelectGroup>
                    <SelectSeparator />
                    {catalog.status === 'loading' && (
                      <SelectItem value="__loading__" disabled className="text-xs text-muted-foreground">
                        Loading models…
                      </SelectItem>
                    )}
                    {catalog.status === 'error' && (
                      <SelectItem value="__error__" disabled className="text-xs text-muted-foreground">
                        {catalog.message}
                      </SelectItem>
                    )}
                    {catalog.status === 'ready' && modelGroups.length === 0 && (
                      <SelectItem value="__empty__" disabled className="text-xs text-muted-foreground">
                        No models. Add an API key in Settings
                      </SelectItem>
                    )}
                    {modelGroups.map((group, idx) => (
                      <SelectGroup key={group.provider}>
                        {idx > 0 && <SelectSeparator />}
                        <SelectLabel className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70">
                          {group.label}
                        </SelectLabel>
                        {group.models.map((m) => (
                          <SelectItem key={m.value} value={m.value} className="text-xs">
                            {m.label}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    ))}
                  </SelectContent>
                </Select>
              </TabsContent>
            </Tabs>
  )
}
