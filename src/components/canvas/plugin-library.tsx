'use client'

import { useState, useMemo, useEffect } from 'react'
import { Input } from '@/components/ui/input'
import type { PluginManifest } from '@/types/plugin'
import { PLUGIN_PACKS, PLUGIN_TO_PACK, CONNECTOR_IDS, type PluginPack } from '@/lib/plugins/packs'
import { ChevronDown, ChevronRight } from 'lucide-react'

// --- Lucide icon map for plugin icons ---
import {
  // Pack icons
  Code,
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
  // Content & Social
  PenLine, FileText, Mail, Newspaper, Clapperboard, FileBadge,
  ClipboardList, Calendar, Hash, Video, Share2,
  // Agency & Media & Creator
  FileSearch, CalendarRange, Target, Presentation, Tv, CalendarDays,
  Type, Image, SpellCheck, Mic, Zap, Shirt,
  // Social platform icons (fallback — platform icons use letter fallback)
  Instagram, Linkedin, Twitter, Youtube,
  // WebDevPack icons
  PenTool, Flame, Scissors, Terminal, Triangle, Eye,
  type LucideProps,
} from 'lucide-react'
import type { FC } from 'react'

const ICON_MAP: Record<string, FC<LucideProps>> = {
  // Pack-level icons
  code: Code,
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
  // Content
  'pen-line': PenLine,
  'file-text': FileText,
  mail: Mail,
  newspaper: Newspaper,
  clapperboard: Clapperboard,
  'file-badge': FileBadge,
  'clipboard-list': ClipboardList,
  calendar: Calendar,
  hash: Hash,
  video: Video,
  'share-2': Share2,
  // Agency & Media & Creator
  'file-search': FileSearch,
  'calendar-range': CalendarRange,
  target: Target,
  presentation: Presentation,
  tv: Tv,
  'calendar-days': CalendarDays,
  type: Type,
  image: Image,
  'spell-check': SpellCheck,
  mic: Mic,
  zap: Zap,
  shirt: Shirt,
  // Social platform icons
  instagram: Instagram,
  linkedin: Linkedin,
  twitter: Twitter,
  youtube: Youtube,
  // WebDevPack
  'pen-tool': PenTool,
  flame: Flame,
  scissors: Scissors,
  terminal: Terminal,
  triangle: Triangle,
  eye: Eye,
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
    e.dataTransfer.setData('application/modular9-plugin', JSON.stringify(plugin))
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

/** Groups plugins by pack, preserving pack order from config */
function groupByPack(
  plugins: PluginManifest[]
): { pack: PluginPack; plugins: PluginManifest[] }[] {
  const pluginMap = new Map<string, PluginManifest>()
  for (const p of plugins) pluginMap.set(p.id, p)

  const result: { pack: PluginPack; plugins: PluginManifest[] }[] = []

  for (const pack of PLUGIN_PACKS) {
    const matched: PluginManifest[] = []
    for (const pid of pack.pluginIds) {
      const p = pluginMap.get(pid)
      if (p) matched.push(p)
    }
    if (matched.length > 0) {
      result.push({ pack, plugins: matched })
    }
  }

  return result
}

function PackHeader({
  pack,
  count,
  expanded,
  onToggle,
}: {
  pack: PluginPack
  count: number
  expanded: boolean
  onToggle: () => void
}) {
  const PackIcon = ICON_MAP[pack.icon]
  const Chevron = expanded ? ChevronDown : ChevronRight

  return (
    <button
      type="button"
      onClick={onToggle}
      className="flex items-center gap-2 w-full pt-3 pb-1.5 first:pt-0 group cursor-pointer"
    >
      {/* Pack icon with accent color */}
      <div
        className="size-5 shrink-0 rounded flex items-center justify-center"
        style={{ backgroundColor: pack.color }}
      >
        {PackIcon ? (
          <PackIcon className="size-3 text-white" />
        ) : (
          <span className="text-[8px] font-bold text-white">
            {pack.label.charAt(0)}
          </span>
        )}
      </div>

      {/* Pack label */}
      <span className="text-[11px] font-semibold text-foreground/80 group-hover:text-foreground transition-colors">
        {pack.label}
      </span>

      {/* Plugin count badge */}
      <span
        className="text-[10px] tabular-nums font-medium px-1.5 py-px rounded-full"
        style={{
          backgroundColor: `${pack.color}20`,
          color: pack.color,
        }}
      >
        {count}
      </span>

      {/* Divider line + chevron */}
      <div className="flex-1 h-px bg-border/50" />
      <Chevron className="size-3 text-muted-foreground/50 group-hover:text-muted-foreground transition-colors" />
    </button>
  )
}

export function PluginLibrary() {
  const { plugins, loading } = usePlugins()
  const [search, setSearch] = useState('')
  // All packs collapsed by default
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {}
    for (const pack of PLUGIN_PACKS) initial[pack.id] = true
    return initial
  })

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return plugins
    return plugins.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
    )
  }, [plugins, search])

  const grouped = useMemo(() => groupByPack(filtered), [filtered])
  const isSearching = search.trim().length > 0

  function togglePack(packId: string) {
    setCollapsed((prev) => ({ ...prev, [packId]: !prev[packId] }))
  }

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
        {grouped.map(({ pack, plugins: packPlugins }) => {
          // When searching, always expand all packs so results are visible
          const isExpanded = isSearching || !collapsed[pack.id]

          return (
            <div key={pack.id}>
              {/* Show pack headers when not searching, or when results span multiple packs */}
              {(!isSearching || grouped.length > 1) && (
                <PackHeader
                  pack={pack}
                  count={packPlugins.length}
                  expanded={isExpanded}
                  onToggle={() => togglePack(pack.id)}
                />
              )}
              {isExpanded && (
                <div className="flex flex-col gap-1.5">
                  {packPlugins.map((plugin) => (
                    <PluginCard key={plugin.id} plugin={plugin} />
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>

      {!loading && plugins.length > 0 && (
        <p className="mt-auto pt-2 text-xs text-muted-foreground text-center">
          {plugins.length} plugins · {PLUGIN_PACKS.length} packs · {CONNECTOR_IDS.length} connectors
        </p>
      )}
    </div>
  )
}
