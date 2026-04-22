'use client'

import { useState, useMemo, useEffect } from 'react'
import { Input } from '@/components/ui/input'
import { CONNECTOR_IDS } from '@/lib/plugins/packs'
import type { PluginManifest } from '@/types/plugin'
import {
  MessageSquare, Github, FileText, Users, Headphones,
  Folder, Database, Search, Plus, Mail, Send, Webhook,
  ChevronDown, ChevronRight, Share2, Twitter, Linkedin,
  Instagram, Youtube, Facebook, Video,
  Flame, Scissors, Terminal, Monitor, Triangle,
  Hash, CheckSquare, Radio, Zap, Cloud, AudioLines,
  BookOpen, Brain, SearchCode, Shield, Globe,
  type LucideProps,
} from 'lucide-react'
import type { FC } from 'react'

// Connector-specific icon map (subset of icons used by connector plugins)
const ICON_MAP: Record<string, FC<LucideProps>> = {
  'message-square': MessageSquare,
  'message-circle': MessageSquare,
  github: Github,
  'file-text': FileText,
  users: Users,
  headphones: Headphones,
  folder: Folder,
  database: Database,
  mail: Mail,
  send: Send,
  webhook: Webhook,
  twitter: Twitter,
  linkedin: Linkedin,
  instagram: Instagram,
  video: Video,
  youtube: Youtube,
  facebook: Facebook,
  'share-2': Share2,
  flame: Flame,
  scissors: Scissors,
  terminal: Terminal,
  monitor: Monitor,
  triangle: Triangle,
  hash: Hash,
  'check-square': CheckSquare,
  radio: Radio,
  zap: Zap,
  cloud: Cloud,
  'audio-lines': AudioLines,
  'book-open': BookOpen,
  brain: Brain,
  'search-code': SearchCode,
  shield: Shield,
  globe: Globe,
}

// Category groupings for connectors
const CONNECTOR_CATEGORIES = [
  { id: 'communication', label: 'Communication', icon: MessageSquare, ids: ['slack', 'whatsapp', 'telegram', 'discord'] },
  { id: 'project-management', label: 'Project Management', icon: FileText, ids: ['github', 'notion', 'clickup'] },
  { id: 'crm-support', label: 'CRM & Support', icon: Users, ids: ['hubspot', 'zendesk'] },
  { id: 'storage', label: 'Storage', icon: Folder, ids: ['google-drive'] },
  { id: 'email', label: 'Email', icon: Mail, ids: ['gmail', 'outlook', 'mailchimp', 'sendgrid', 'mailerlite', 'klaviyo'] },
  { id: 'social', label: 'Social Media', icon: Share2, ids: ['twitter', 'linkedin-connector', 'instagram', 'youtube-connector', 'facebook-pages', 'noyz-machine'] },
  { id: 'webhooks', label: 'Webhooks', icon: Webhook, ids: ['webhook'] },
  { id: 'knowledge', label: 'Knowledge', icon: Database, ids: ['knowledge-base'] },
  { id: 'database', label: 'Database', icon: Database, ids: ['supabase', 'neon', 'upstash'] },
  { id: 'media', label: 'Media & Video', icon: Headphones, ids: ['storyforge-renderer', 'elevenlabs'] },
  { id: 'ai-ml', label: 'AI & ML', icon: Brain, ids: ['vertex-ai', 'notebooklm'] },
  { id: 'web-dev', label: 'Web Development', icon: Monitor, ids: ['firecrawl', 'stitch', 'claude-code', 'browserbase', 'vercel-connector'] },
  { id: 'devops', label: 'DevOps & Infra', icon: Cloud, ids: ['trigger-dev', 'render'] },
  { id: 'seo', label: 'SEO & Analytics', icon: SearchCode, ids: ['google-search-console', 'google-pagespeed', 'google-indexing', 'google-knowledge-graph', 'google-safe-browsing', 'google-site-verification', 'ahrefs-connector', 'semrush-connector'] },
  { id: 'other', label: 'Other', icon: Zap, ids: ['openclaw'] },
] as const

interface ConnectorsPanelProps {
  onAddPlugin?: (plugin: PluginManifest) => void
}

export function ConnectorsPanel({ onAddPlugin }: ConnectorsPanelProps) {
  const [connectors, setConnectors] = useState<PluginManifest[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})

  useEffect(() => {
    fetch('/api/plugins')
      .then((r) => r.json())
      .then((data: PluginManifest[]) => {
        const connectorSet = new Set(CONNECTOR_IDS)
        setConnectors(data.filter((p) => connectorSet.has(p.id)))
        setLoading(false)
      })
      .catch((err) => {
        console.error('[ConnectorsPanel] Failed to load connectors:', err)
        setLoading(false)
      })
  }, [])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return connectors
    return connectors.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
    )
  }, [connectors, search])

  const grouped = useMemo(() => {
    const byId = new Map(filtered.map((c) => [c.id, c]))
    return CONNECTOR_CATEGORIES.map((cat) => ({
      ...cat,
      connectors: cat.ids.map((id) => byId.get(id)).filter(Boolean) as PluginManifest[],
    })).filter((g) => g.connectors.length > 0)
  }, [filtered])

  const isSearching = search.trim().length > 0

  return (
    <div className="flex h-full flex-col gap-3 p-4">
      <div className="relative">
        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
        <Input
          placeholder="Search connectors..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="h-8 text-sm pl-8"
        />
      </div>

      {loading && (
        <p className="text-xs text-muted-foreground px-1">Loading connectors…</p>
      )}

      {!loading && filtered.length === 0 && (
        <p className="text-xs text-muted-foreground px-1">
          No connectors match &ldquo;{search}&rdquo;
        </p>
      )}

      <div className="flex flex-col gap-1 overflow-y-auto">
        {grouped.map((group) => {
          const isExpanded = isSearching || !collapsed[group.id]
          const CatIcon = group.icon

          return (
            <div key={group.id}>
              {/* Category header */}
              {(!isSearching || grouped.length > 1) && (
                <button
                  type="button"
                  onClick={() =>
                    setCollapsed((prev) => ({ ...prev, [group.id]: !prev[group.id] }))
                  }
                  className="flex items-center gap-2 w-full pt-3 pb-1.5 first:pt-0 group cursor-pointer"
                >
                  <CatIcon className="size-3.5 text-muted-foreground" />
                  <span className="text-[11px] font-semibold text-foreground/80 group-hover:text-foreground transition-colors">
                    {group.label}
                  </span>
                  <span className="text-[10px] tabular-nums font-medium text-muted-foreground px-1.5 py-px rounded-full bg-muted">
                    {group.connectors.length}
                  </span>
                  <div className="flex-1 h-px bg-border/50" />
                  {isExpanded ? (
                    <ChevronDown className="size-3 text-muted-foreground/50 group-hover:text-muted-foreground transition-colors" />
                  ) : (
                    <ChevronRight className="size-3 text-muted-foreground/50 group-hover:text-muted-foreground transition-colors" />
                  )}
                </button>
              )}

              {/* Connector cards */}
              {isExpanded && (
                <div className="flex flex-col gap-1.5">
                  {group.connectors.map((connector) => (
                    <ConnectorCard
                      key={connector.id}
                      connector={connector}
                      onAdd={onAddPlugin}
                    />
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>

      {!loading && connectors.length > 0 && (
        <p className="mt-auto pt-2 text-[10px] text-muted-foreground text-center">
          {connectors.length} connectors · Drag or click + to add
        </p>
      )}
    </div>
  )
}

function ConnectorCard({
  connector,
  onAdd,
}: {
  connector: PluginManifest
  onAdd?: (plugin: PluginManifest) => void
}) {
  const IconComponent = ICON_MAP[connector.icon]

  function handleDragStart(e: React.DragEvent<HTMLDivElement>) {
    e.dataTransfer.setData('application/modular9-plugin', JSON.stringify(connector))
    e.dataTransfer.effectAllowed = 'copy'
  }

  return (
    <div
      draggable
      onDragStart={handleDragStart}
      className="flex items-center gap-3 rounded-md border border-border bg-card px-3 py-2.5 cursor-grab active:cursor-grabbing hover:bg-accent/50 transition-colors select-none group"
    >
      {/* Colored icon */}
      <div
        className="size-9 shrink-0 rounded-md flex items-center justify-center"
        style={{ backgroundColor: connector.color }}
      >
        {IconComponent ? (
          <IconComponent className="size-4 text-white" />
        ) : (
          <span className="text-xs font-bold text-white">
            {connector.name.charAt(0).toUpperCase()}
          </span>
        )}
      </div>

      {/* Info */}
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-foreground leading-tight truncate">
          {connector.name}
        </p>
        <p className="text-xs text-muted-foreground leading-snug line-clamp-1">
          {connector.description}
        </p>
      </div>

      {/* Add button */}
      {onAdd && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onAdd(connector)
          }}
          className="size-7 shrink-0 rounded-md flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-primary/10 hover:bg-primary/20 text-primary"
          title="Add to canvas"
        >
          <Plus className="size-3.5" />
        </button>
      )}
    </div>
  )
}
