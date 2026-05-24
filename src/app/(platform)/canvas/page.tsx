import { Suspense } from 'react'
import { CanvasShell } from '@/components/canvas/canvas-shell'
import { getUserWorkflows } from '@/actions/workflows'
import { getSessionUserId, GUEST_USER_ID } from '@/lib/auth'

export default async function CanvasPage() {
  let hasWorkflows = false
  let userId: string = GUEST_USER_ID
  try {
    userId = await getSessionUserId()
  } catch {
    // Unauthenticated — fall back to guest sentinel so telemetry still tags events
  }
  try {
    const workflows = await getUserWorkflows()
    hasWorkflows = workflows.length > 0
  } catch {
    // Unauthenticated or DB error — default to showing Composer
  }

  return (
    <div className="h-full w-full">
      <Suspense>
        <CanvasShell initialShowComposer={!hasWorkflows} userId={userId} />
      </Suspense>
    </div>
  )
}
