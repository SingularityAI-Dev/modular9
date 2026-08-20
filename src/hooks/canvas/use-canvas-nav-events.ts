'use client'

// Global nav bus: the platform sidebar and nav dispatch window events the
// canvas shell reacts to (open a sidebar tab, open the composer).

import { useEffect } from 'react'

interface CanvasNavHandlers {
  openSidebarTab: (tab: 'plugins' | 'workflows' | 'templates') => void
  openComposer: () => void
}

export function useCanvasNavEvents({ openSidebarTab, openComposer }: CanvasNavHandlers) {
  useEffect(() => {
    const handlePlugins = () => openSidebarTab('plugins')
    const handleWorkflows = () => openSidebarTab('workflows')
    const handleTemplates = () => openSidebarTab('templates')
    const handleComposerOpen = () => openComposer()
    window.addEventListener('modular9:sidebar:plugins', handlePlugins)
    window.addEventListener('modular9:sidebar:workflows', handleWorkflows)
    window.addEventListener('modular9:sidebar:templates', handleTemplates)
    window.addEventListener('modular9:composer:open', handleComposerOpen)
    return () => {
      window.removeEventListener('modular9:sidebar:plugins', handlePlugins)
      window.removeEventListener('modular9:sidebar:workflows', handleWorkflows)
      window.removeEventListener('modular9:sidebar:templates', handleTemplates)
      window.removeEventListener('modular9:composer:open', handleComposerOpen)
    }
  }, [openSidebarTab, openComposer])
}
