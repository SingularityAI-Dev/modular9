/**
 * Node construction from a plugin manifest — the single source for the node
 * shape whether the plugin arrives by drag-drop or by click-to-add (the two
 * paths in canvas-shell previously duplicated ~45 lines of this).
 */

import type { Node } from '@xyflow/react'
import type { PluginManifest } from '@/types/plugin'
import type { SpecialistNodeData } from '@/components/canvas/nodes/specialist-node'
import type { KnowledgeBaseNodeData } from '@/components/canvas/nodes/knowledge-base-node'
import { DEFAULT_ADVANCED_SETTINGS } from '@/lib/canvas/advanced-settings-defaults'

export function snapTo16(pos: { x: number; y: number }): { x: number; y: number } {
  return { x: Math.round(pos.x / 16) * 16, y: Math.round(pos.y / 16) * 16 }
}

export function createNodeFromPlugin(plugin: PluginManifest, position: { x: number; y: number }): Node {
  const snapped = snapTo16(position)

  // D-01: KB plugin gets its own node type (not specialist) — isolates UX
  // from specialist-node bloat.
  if (plugin.id === 'knowledge-base') {
    const kbData: KnowledgeBaseNodeData = {
      pluginId: 'knowledge-base',
      pluginName: plugin.name,
      pluginColor: plugin.color,
      pluginIcon: plugin.icon,
      status: 'idle',
    }
    return {
      id: crypto.randomUUID(),
      type: 'knowledgeBase',
      position: snapped,
      data: kbData as unknown as Record<string, unknown>,
    }
  }

  const nodeData: SpecialistNodeData = {
    pluginId: plugin.id,
    pluginName: plugin.name,
    pluginColor: plugin.color,
    pluginIcon: plugin.icon,
    skills: plugin.skills,
    selectedSkill: null,
    selectedModel: null,
    status: 'idle',
    customPayload: null,
    advancedSettings: { ...DEFAULT_ADVANCED_SETTINGS },
  }
  return {
    id: crypto.randomUUID(),
    type: 'specialist',
    position: snapped,
    data: nodeData as unknown as Record<string, unknown>,
  }
}
