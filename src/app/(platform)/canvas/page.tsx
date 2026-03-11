import { Suspense } from 'react'
import { CanvasShell } from '@/components/canvas/canvas-shell'
import { getUserWorkflows } from '@/actions/workflows'

export default async function CanvasPage() {
  let hasWorkflows = false
  try {
    const workflows = await getUserWorkflows()
    hasWorkflows = workflows.length > 0
  } catch {
    // Unauthenticated or DB error — default to showing Composer
  }

  return (
    <div className="h-full w-full">
      <Suspense>
        <CanvasShell initialShowComposer={!hasWorkflows} />
      </Suspense>
    </div>
  )
}
