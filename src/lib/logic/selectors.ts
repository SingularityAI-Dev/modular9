import type { LogicSpec } from '@logic-md/core'

export function hasLogic(spec: LogicSpec | null | undefined): spec is LogicSpec {
  return spec != null
}

export function getStrategy(spec: LogicSpec | null | undefined): string | null {
  return spec?.reasoning?.strategy ?? null
}

export function contractCount(spec: LogicSpec | null | undefined): number {
  if (!spec?.contracts) return 0
  const inputs = spec.contracts.inputs?.length ?? 0
  const outputs = spec.contracts.outputs?.length ?? 0
  return inputs + outputs
}

export function gateCount(spec: LogicSpec | null | undefined): number {
  return spec?.quality_gates?.pre_output?.length ?? 0
}
