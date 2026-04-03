import type { LogicSpec, ReasoningStrategy } from '@logic-md/core'

export const STRATEGIES: ReadonlyArray<{
  value: ReasoningStrategy
  label: string
  description: string
}> = [
  {
    value: 'cot',
    label: 'Chain of Thought',
    description: 'Step-by-step linear reasoning — the agent thinks through each step before answering',
  },
  {
    value: 'react',
    label: 'ReAct',
    description: 'Reason + Act loop — the agent alternates between reasoning and tool use',
  },
  {
    value: 'tot',
    label: 'Tree of Thoughts',
    description: 'Explores multiple reasoning branches in parallel, picks the best path',
  },
  {
    value: 'got',
    label: 'Graph of Thoughts',
    description: 'Connects reasoning nodes in a graph structure for complex multi-step analysis',
  },
  {
    value: 'plan-execute',
    label: 'Plan & Execute',
    description: 'Creates a plan first, then executes each step — good for multi-tool workflows',
  },
  {
    value: 'custom',
    label: 'Custom',
    description: 'User-defined reasoning strategy with custom instructions',
  },
] as const

export type LogicEditorProps = {
  nodeId: string
  logicConfig?: LogicSpec
  onConfigChange: (config: LogicSpec) => void
}
