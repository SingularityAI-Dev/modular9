'use client'

import { ReactFlowProvider } from '@xyflow/react'

export default function CanvasLayout({
  children,
}: {
  children: React.ReactNode
}) {
  // ReactFlowProvider MUST wrap the entire canvas route (including future sidebar)
  // so that useReactFlow() works in child components like the plugin library sidebar
  // for drag-to-canvas coordinate conversion (see RESEARCH.md Pitfall 1).
  return <ReactFlowProvider>{children}</ReactFlowProvider>
}
