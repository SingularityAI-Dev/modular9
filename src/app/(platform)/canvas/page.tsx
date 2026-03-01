import { Suspense } from 'react'
import { CanvasShell } from '@/components/canvas/canvas-shell'

export default function CanvasPage() {
  return (
    <div className="h-full w-full">
      <Suspense>
        <CanvasShell />
      </Suspense>
    </div>
  )
}
