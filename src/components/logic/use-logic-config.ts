'use client'

import { useMemo } from 'react'
import type { LogicSpec } from '@logic-md/core'
import { contractCount, gateCount, getStrategy, hasLogic } from '@/lib/logic/selectors'

export interface LogicConfigSummary {
  hasLogic: boolean
  strategy: string | null
  contractCount: number
  gateCount: number
}

export function useLogicConfig(spec: LogicSpec | null | undefined): LogicConfigSummary {
  return useMemo(
    () => ({
      hasLogic: hasLogic(spec),
      strategy: getStrategy(spec),
      contractCount: contractCount(spec),
      gateCount: gateCount(spec),
    }),
    [spec],
  )
}
