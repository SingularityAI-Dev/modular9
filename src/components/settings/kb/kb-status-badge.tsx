'use client'
import { Badge } from '@/components/ui/badge'
import { Clock, Loader2, CheckCircle2, AlertCircle } from 'lucide-react'

export type KbDocStatus = 'queued' | 'processing' | 'indexed' | 'failed'

export function KbStatusBadge({ status }: { status: KbDocStatus }) {
  switch (status) {
    case 'queued':
      return (
        <Badge variant="secondary" className="gap-1">
          <Clock className="h-3 w-3" /> queued
        </Badge>
      )
    case 'processing':
      return (
        <Badge variant="default" className="gap-1">
          <Loader2 className="h-3 w-3 animate-spin" /> processing
        </Badge>
      )
    case 'indexed':
      // D-16: success/green-themed — shadcn doesn't ship a success variant,
      // so use green-600 (confirmed available in this project via canvas-toolbar.tsx usage)
      return (
        <Badge className="gap-1 bg-green-600 hover:bg-green-600 text-white border-transparent">
          <CheckCircle2 className="h-3 w-3" /> indexed
        </Badge>
      )
    case 'failed':
      return (
        <Badge variant="destructive" className="gap-1">
          <AlertCircle className="h-3 w-3" /> failed
        </Badge>
      )
  }
}
