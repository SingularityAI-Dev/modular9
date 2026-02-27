'use client'

import { useState, useMemo, useEffect } from 'react'
import { Input } from '@/components/ui/input'
import type { PluginManifest } from '@/types/plugin'

// --- Lucide icon map for plugin icons ---
// We import a subset of icons used by the 4 MVP plugins.
// Dynamic lucide rendering without a bundler import map would pull in the full library,
// so we use a lookup object of known plugin icons.
import {
  Megaphone,       // marketing
  TrendingUp,      // sales
  BarChart2,       // data-analyst
  CheckSquare,     // productivity
  LucideProps,
} from 'lucide-react'
import type { FC } from 'react'

const ICON_MAP: Record<string, FC<LucideProps>> = {
  megaphone: Megaphone,
  'trending-up': TrendingUp,
  'bar-chart-2': BarChart2,
  'check-square': CheckSquare,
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

      <div className="flex flex-col gap-2">
        {filtered.map((plugin) => (
          <PluginCard key={plugin.id} plugin={plugin} />
        ))}
      </div>

      {!loading && plugins.length > 0 && (
        <p className="mt-auto pt-2 text-xs text-muted-foreground text-center">
          Drag a plugin onto the canvas to add it
        </p>
      )}
    </div>
  )
}
