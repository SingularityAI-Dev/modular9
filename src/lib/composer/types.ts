/**
 * Client/server contract for the Composer chat action.
 *
 * Types only — safe to import from either side of the boundary. The client
 * compresses canvas nodes/edges to these shapes before calling chatWithAgent;
 * the server returns an AgentResponse the client applies to the canvas.
 */

import type { Node, Edge } from "@xyflow/react"

export interface AgentResponse {
  message: string
  summary: string
  changes?: {
    nodes?: Node[]
    edges?: Edge[]
  }
}

/** Compressed node shape sent from client — stripped of advancedSettings, skills, status, etc. */
export interface CompressedNode {
  id: string
  type?: string
  position: { x: number; y: number }
  data: {
    pluginId: string | null
    pluginName: string | null
    pluginColor?: string
    pluginIcon?: string
    selectedSkill?: string | null
    activeCustomSkills?: string[]
    connectorConfig?: { action?: string }
    [key: string]: unknown
  }
}

export interface CompressedEdge {
  id: string
  source: string
  target: string
  data?: { filterInstruction?: string | null }
}
