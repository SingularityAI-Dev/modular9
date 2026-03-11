'use client'

import { useState, useMemo, useEffect } from 'react'
import { Input } from '@/components/ui/input'
import type { PluginManifest } from '@/types/plugin'
import { CATEGORY_LABELS, PLUGIN_CATEGORIES, type PluginCategory } from '@/types/plugin'

// --- Lucide icon map for plugin icons ---
import {
  // Knowledge Work
  Megaphone, TrendingUp, Handshake, BarChart2, BarChart3, CheckSquare,
  Headphones, Palette, Wrench, Search, Calculator, Users, Scale,
  Settings2, LayoutGrid,
  // Financial Services
  Landmark, LineChart, Briefcase, Wallet, Database, Globe,
  // Frontend & Design
  Paintbrush, Blocks, SwatchBook, Frame, Monitor, Layout,
  // Code & Quality
  GitCommit, GitPullRequest, SearchCheck, FileDiff, Rocket, ScanEye,
  FlaskConical, Bug, BugOff,
  // Backend & DevOps
  Server, Plug, Bot, Gauge, ShieldCheck, BookOpen, ShieldAlert,
  // Integrations
  Cable, GraduationCap, Workflow,
  type LucideProps,
} from 'lucide-react'
import type { FC } from 'react'

const ICON_MAP: Record<string, FC<LucideProps>> = {
  // Knowledge Work
  megaphone: Megaphone,
  'trending-up': TrendingUp,
  handshake: Handshake,
  'bar-chart-2': BarChart2,
  'bar-chart-3': BarChart3,
  'check-square': CheckSquare,
  headphones: Headphones,
  palette: Palette,
  wrench: Wrench,
  search: Search,
  calculator: Calculator,
  users: Users,
  scale: Scale,
  'settings-2': Settings2,
  'layout-grid': LayoutGrid,
  // Financial Services
  landmark: Landmark,
  'line-chart': LineChart,
  briefcase: Briefcase,
  wallet: Wallet,
  database: Database,
  globe: Globe,
  // Frontend & Design
  paintbrush: Paintbrush,
  blocks: Blocks,
  swatches: SwatchBook,
  frame: Frame,
  monitor: Monitor,
  layout: Layout,
  // Code & Quality
  'git-commit': GitCommit,
  'git-pull-request': GitPullRequest,
  'search-check': SearchCheck,
  'file-diff': FileDiff,
  rocket: Rocket,
  'scan-eye': ScanEye,
  'flask-conical': FlaskConical,
  bug: Bug,
  'bug-off': BugOff,
  // Backend & DevOps
  server: Server,
  plug: Plug,
  bot: Bot,
  gauge: Gauge,
  'shield-check': ShieldCheck,
  'book-open': BookOpen,
  'shield-alert': ShieldAlert,
  // Integrations
  cable: Cable,
  'graduation-cap': GraduationCap,
  workflow: Workflow,
}

// Module-level cache shared with specialist-node.tsx to avoid redundant fetches
let pluginLibraryCache: PluginManifest[] | null = null

function usePlugins() {
  const [plugins, setPlugins] = useState<PluginManifest[]>(pluginLibraryCache ?? [])
  const [loading, setLoading] = useState(!pluginLibraryCache)

  useEffect(() => {
    if (pluginLibraryCache) {
      setPlugins(pluginLibraryCache)
      setLoading(false)
      return
    }
    fetch('/api/plugins')
      .then((r) => r.json())
      .then((data: PluginManifest[]) => {
        pluginLibraryCache = data
        setPlugins(data)
        setLoading(false)
      })
      .catch((err) => {
        console.error('[PluginLibrary] Failed to load plugins:', err)
        setLoading(false)
      })
  }, [])

  return { plugins, loading }
}

function PluginCard({ plugin }: { plugin: PluginManifest }) {
  const IconComponent = ICON_MAP[plugin.icon]

  function handleDragStart(e: React.DragEvent<HTMLDivElement>) {
    e.dataTransfer.setData('application/vulpin-plugin', JSON.stringify(plugin))
    e.dataTransfer.effectAllowed = 'copy'
  }

  return (
    <div
      draggable
      onDragStart={handleDragStart}
      className="flex items-center gap-3 rounded-md border border-border bg-card px-3 py-2.5 cursor-grab active:cursor-grabbing hover:bg-accent/50 transition-colors select-none"
    >
      {/* Colored icon area */}
      <div
        className="size-9 shrink-0 rounded-md flex items-center justify-center"
        style={{ backgroundColor: plugin.color }}
      >
        {IconComponent ? (
          <IconComponent className="size-4 text-white" />
        ) : (
          <span className="text-xs font-bold text-white">
            {plugin.name.charAt(0).toUpperCase()}
          </span>
        )}
      </div>

      {/* Plugin info */}
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-foreground leading-tight truncate">
          {plugin.name}
        </p>
        <p className="text-xs text-muted-foreground leading-snug line-clamp-1">
          {plugin.description}
        </p>
      </div>
    </div>
  )
}

/** Groups plugins by category, preserving the canonical category order */
function groupByCategory(plugins: PluginManifest[]): Map<PluginCategory, PluginManifest[]> {
  const groups = new Map<PluginCategory, PluginManifest[]>()

  // Initialize in canonical order
  for (const cat of PLUGIN_CATEGORIES) {
    groups.set(cat, [])
  }

  for (const plugin of plugins) {
    const cat = plugin.category ?? 'knowledge-work'
    const list = groups.get(cat)
    if (list) {
      list.push(plugin)
    } else {
      groups.set(cat, [plugin])
    }
  }

  // Remove empty categories
  for (const [cat, list] of groups) {
    if (list.length === 0) groups.delete(cat)
  }

  return groups
}

function CategoryDivider({ label, count }: { label: string; count: number }) {
  return (
    <div className="flex items-center gap-2 pt-3 pb-1 first:pt-0">
      <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70">
        {label}
      </span>
      <span className="text-[10px] tabular-nums text-muted-foreground/50">
        {count}
      </span>
      <div className="flex-1 h-px bg-border/50" />
    </div>
  )
}

export function PluginLibrary() {
  const { plugins, loading } = usePlugins()
  const [search, setSearch] = useState('')

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return plugins
    return plugins.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
    )
  }, [plugins, search])

  const grouped = useMemo(() => groupByCategory(filtered), [filtered])
  const isSearching = search.trim().length > 0

  return (
    <div className="flex h-full flex-col gap-3 p-3">
      <Input
        placeholder="Search plugins..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="h-8 text-sm"
      />

      {loading && (
        <p className="text-xs text-muted-foreground px-1">Loading plugins…</p>
      )}

      {!loading && filtered.length === 0 && (
        <p className="text-xs text-muted-foreground px-1">
          No plugins match &ldquo;{search}&rdquo;
        </p>
      )}

      <div className="flex flex-col gap-1.5 overflow-y-auto">
        {Array.from(grouped.entries()).map(([category, categoryPlugins]) => (
          <div key={category}>
            {/* Show category headers when not searching (or when results span multiple categories) */}
            {(!isSearching || grouped.size > 1) && (
              <CategoryDivider
                label={CATEGORY_LABELS[category] ?? category}
                count={categoryPlugins.length}
              />
            )}
            <div className="flex flex-col gap-1.5">
              {categoryPlugins.map((plugin) => (
                <PluginCard key={plugin.id} plugin={plugin} />
              ))}
            </div>
          </div>
        ))}
      </div>

      {!loading && plugins.length > 0 && (
        <p className="mt-auto pt-2 text-xs text-muted-foreground text-center">
          {plugins.length} plugins · Drag onto canvas to add
        </p>
      )}
    </div>
  )
}
