'use client'

import { useCallback, useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { Button } from '@/components/ui/button'
import { PluginLibrary } from './plugin-library'
import { WorkflowList } from './workflow-list'
import dynamic from 'next/dynamic'
// TemplateList statically imports the full 26-template catalog (~60KB of
// declarative data); load it when the templates tab first renders instead of
// shipping it in the canvas route's eager bundle.
const TemplateList = dynamic(() => import('./template-list').then((m) => m.TemplateList), {
  ssr: false,
})
import { getUserWorkflows } from '@/actions/workflows'
import { cn } from '@/lib/utils'
import type { WorkflowTemplate } from '@/lib/templates'

interface WorkflowItem {
  id: string
  name: string
  updatedAt: Date
}

interface CanvasSidebarProps {
  isOpen: boolean
  onClose: () => void
  /** Active tab — controlled from parent (e.g. "plugins", "workflows", or "templates") */
  initialTab?: string | null
  /** Called when user clicks "Load Template" on a template card */
  onLoadTemplate?: (template: WorkflowTemplate) => void
}

export function CanvasSidebar({ isOpen, onClose, initialTab, onLoadTemplate }: CanvasSidebarProps) {
  const [workflows, setWorkflows] = useState<WorkflowItem[]>([])
  const [activeTab, setActiveTab] = useState(
    initialTab === 'workflows' ? 'workflows' : initialTab === 'templates' ? 'templates' : 'plugins'
  )

  // Sync tab when parent changes it (e.g. from platform sidebar event)
  useEffect(() => {
    if (initialTab === 'plugins' || initialTab === 'workflows' || initialTab === 'templates') {
      setActiveTab(initialTab)
    }
  }, [initialTab])

  const fetchWorkflows = useCallback(async () => {
    try {
      const data = await getUserWorkflows()
      setWorkflows(data)
    } catch (err) {
      console.error('[CanvasSidebar] Failed to fetch workflows:', err)
    }
  }, [])

  // Fetch workflows on mount and whenever sidebar opens to the Workflows tab
  useEffect(() => {
    fetchWorkflows()
  }, [fetchWorkflows])

  // Refetch workflows when switching to the workflows tab
  function handleTabChange(value: string) {
    setActiveTab(value)
    if (value === 'workflows') {
      fetchWorkflows()
    }
  }

  return (
    <>
      {/* Backdrop (subtle, only on mobile; on desktop sidebar overlaps canvas) */}
      {isOpen && (
        <div
          className="absolute inset-0 z-10 bg-background/20 md:hidden"
          onClick={onClose}
        />
      )}

      {/* Slide-out panel */}
      <div
        className={cn(
          'absolute left-0 top-0 z-20 flex h-full w-[256px] flex-col border-r border-border bg-background shadow-xl',
          'transition-transform duration-200 ease-in-out',
          isOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        {/* Header */}
        <div className="flex h-10 shrink-0 items-center justify-between border-b border-border px-3">
          <span className="text-xs font-semibold text-foreground uppercase tracking-wide">
            Sidebar
          </span>
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6"
            onClick={onClose}
          >
            <X className="size-3.5" />
            <span className="sr-only">Close sidebar</span>
          </Button>
        </div>

        {/* Tabs */}
        <Tabs value={activeTab} onValueChange={handleTabChange} className="flex flex-1 flex-col overflow-hidden">
          <TabsList className="mx-3 mt-2 shrink-0">
            <TabsTrigger value="plugins" className="flex-1 text-xs">
              Plugins
            </TabsTrigger>
            <TabsTrigger value="workflows" className="flex-1 text-xs">
              Workflows
            </TabsTrigger>
            <TabsTrigger value="templates" className="flex-1 text-xs">
              Templates
            </TabsTrigger>
          </TabsList>

          <TabsContent value="plugins" className="flex-1 overflow-y-auto mt-0">
            <PluginLibrary />
          </TabsContent>

          <TabsContent value="workflows" className="flex-1 overflow-y-auto mt-0">
            <WorkflowList workflows={workflows} onRefresh={fetchWorkflows} />
          </TabsContent>

          <TabsContent value="templates" className="flex-1 overflow-y-auto mt-0">
            <TemplateList onLoad={(tpl) => onLoadTemplate?.(tpl)} />
          </TabsContent>
        </Tabs>
      </div>
    </>
  )
}
