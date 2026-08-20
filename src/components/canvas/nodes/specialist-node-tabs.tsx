'use client'

// Specialist node inline tabs: Plugin / Skill / Model selection. The model
// catalog (SUPPORTED_MODEL_GROUPS) and its derived VALID_MODEL_VALUES set
// live here — VALID_MODEL_VALUES is the self-healing allowlist the node uses
// to clear orphaned selectedModel values on mount.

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
import { ANTHROPIC_MODELS } from '@/lib/execution/default-model'
import type { PluginManifest } from '@/types/plugin'

export const SUPPORTED_MODEL_GROUPS = [
  {
    group: 'NVIDIA Nemotron',
    models: [
      { value: 'nvidia/llama-3.3-nemotron-super-49b-v1', label: 'Nemotron Super 49B' },
      { value: 'nvidia/llama-3.3-nemotron-super-49b-v1.5', label: 'Nemotron Super 49B v1.5' },
      { value: 'nvidia/llama-3.1-nemotron-ultra-253b-v1', label: 'Nemotron Ultra 253B' },
      { value: 'nvidia/nemotron-4-340b-instruct', label: 'Nemotron 4 340B' },
      { value: 'nvidia/llama-3.1-nemotron-51b-instruct', label: 'Nemotron 51B' },
      { value: 'nvidia/nemotron-nano-3-30b-a3b', label: 'Nemotron Nano 30B' },
      { value: 'nvidia/llama-3.1-nemotron-nano-8b-v1', label: 'Nemotron Nano 8B' },
      { value: 'nvidia/nemotron-mini-4b-instruct', label: 'Nemotron Mini 4B' },
      { value: 'nvidia/mistral-nemo-minitron-8b-8k-instruct', label: 'Mistral Nemo Minitron 8B' },
    ],
  },
  {
    group: 'Meta Llama',
    models: [
      { value: 'meta/llama-4-maverick-17b-128e-instruct', label: 'Llama 4 Maverick' },
      { value: 'meta/llama-4-scout-17b-16e-instruct', label: 'Llama 4 Scout' },
      { value: 'meta/llama-3.3-70b-instruct', label: 'Llama 3.3 70B' },
      { value: 'meta/llama-3.1-405b-instruct', label: 'Llama 3.1 405B' },
      { value: 'meta/llama-3.1-70b-instruct', label: 'Llama 3.1 70B' },
      { value: 'meta/llama-3.1-8b-instruct', label: 'Llama 3.1 8B' },
    ],
  },
  {
    group: 'DeepSeek',
    models: [
      { value: 'deepseek-ai/deepseek-v3.2', label: 'DeepSeek V3.2' },
      { value: 'deepseek-ai/deepseek-v3.1', label: 'DeepSeek V3.1' },
      { value: 'deepseek-ai/deepseek-r1-distill-qwen-32b', label: 'R1 Distill Qwen 32B' },
      { value: 'deepseek-ai/deepseek-r1-distill-llama-8b', label: 'R1 Distill Llama 8B' },
    ],
  },
  {
    group: 'Mistral',
    models: [
      { value: 'mistralai/mistral-large-3-675b-instruct-2512', label: 'Mistral Large 3 675B' },
      { value: 'mistralai/mistral-large-2-instruct', label: 'Mistral Large 2' },
      { value: 'mistralai/mistral-medium-3-instruct', label: 'Mistral Medium 3' },
      { value: 'mistralai/mistral-small-3.1-24b-instruct-2503', label: 'Mistral Small 3.1 24B' },
      { value: 'mistralai/ministral-14b-instruct-2512', label: 'Ministral 14B' },
      { value: 'mistralai/codestral-22b-instruct-v0.1', label: 'Codestral 22B' },
      { value: 'mistralai/mixtral-8x22b-instruct-v0.1', label: 'Mixtral 8x22B' },
      { value: 'nv-mistralai/mistral-nemo-12b-instruct', label: 'Mistral Nemo 12B' },
    ],
  },
  {
    group: 'Qwen',
    models: [
      { value: 'qwen/qwen3.5-397b-a17b', label: 'Qwen 3.5 397B' },
      { value: 'qwen/qwen3.5-122b-a10b', label: 'Qwen 3.5 122B' },
      { value: 'qwen/qwq-32b', label: 'QwQ 32B' },
      { value: 'qwen/qwen3-coder-480b-a35b-instruct', label: 'Qwen3 Coder 480B' },
      { value: 'qwen/qwen3-next-80b-a3b-instruct', label: 'Qwen3 Next 80B' },
      { value: 'qwen/qwen2.5-72b-instruct', label: 'Qwen 2.5 72B' },
      { value: 'qwen/qwen2.5-coder-32b-instruct', label: 'Qwen 2.5 Coder 32B' },
    ],
  },
  {
    group: 'Google Gemma',
    models: [
      { value: 'google/gemma-4-31b-it', label: 'Gemma 4 31B' },
      { value: 'google/gemma-3-27b-it', label: 'Gemma 3 27B' },
      { value: 'google/gemma-3-12b-it', label: 'Gemma 3 12B' },
      { value: 'google/gemma-3-4b-it', label: 'Gemma 3 4B' },
    ],
  },
  {
    group: 'Microsoft Phi',
    models: [
      { value: 'microsoft/phi-4-mini-instruct', label: 'Phi-4 Mini' },
      { value: 'microsoft/phi-3.5-moe-instruct', label: 'Phi-3.5 MoE' },
      { value: 'microsoft/phi-3.5-mini-instruct', label: 'Phi-3.5 Mini' },
    ],
  },
  {
    group: 'Other NIM',
    models: [
      { value: 'moonshotai/kimi-k2-instruct', label: 'Kimi K2' },
      { value: 'openai/gpt-oss-120b', label: 'GPT OSS 120B' },
      { value: 'ibm/granite-3.3-8b-instruct', label: 'Granite 3.3 8B' },
      { value: 'mistralai/mistral-nemotron', label: 'Mistral Nemotron' },
    ],
  },
  {
    group: 'OpenAI',
    models: [
      { value: 'gpt-4o-mini', label: 'GPT-4o mini' },
      { value: 'gpt-4o', label: 'GPT-4o' },
    ],
  },
  {
    group: 'Anthropic',
    models: [...ANTHROPIC_MODELS],
  },
]

/** Flat set of all valid model values derived from the dropdown options. */
export const VALID_MODEL_VALUES = new Set(
  SUPPORTED_MODEL_GROUPS.flatMap((g) => g.models.map((m) => m.value))
)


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
                    {SUPPORTED_MODEL_GROUPS.map((group, idx) => (
                      <SelectGroup key={group.group}>
                        {idx > 0 && <SelectSeparator />}
                        <SelectLabel className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70">
                          {group.group}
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
