import type { LogicSpec } from '@logic-md/core'
import { SPECS } from './specs.generated'

export type Strategy = 'cot' | 'react' | 'tot' | 'got' | 'plan-execute'

export type ExampleSource = 'core' | `plugin:${string}`

export interface LogicExample {
  id: string
  name: string
  description: string
  strategy: Strategy
  complexity: 'starter' | 'intermediate' | 'advanced'
  tags: readonly string[]
  version: string
  source: ExampleSource
  /**
   * Async loader returning the pre-parsed LogicSpec. Specs are inlined as JS
   * objects in specs.generated.ts (built by scripts/build-logic-examples.ts),
   * so this is isomorphic -- safe to call from both server and client components.
   */
  load: () => Promise<LogicSpec>
}

/**
 * Returns an async loader that resolves the pre-parsed LogicSpec for a bundled
 * example from specs.generated.ts. Safe to call from server and client.
 *
 * @example
 * const load = fromGenerated('classifier')
 * const spec = await load()
 * // spec.reasoning.strategy === 'cot'
 */
function fromGenerated(id: string): () => Promise<LogicSpec> {
  return () => {
    const spec = SPECS[id]
    if (!spec) throw new Error(`No pre-parsed spec found for example id: ${id}`)
    return Promise.resolve(spec)
  }
}

export const EXAMPLES: readonly LogicExample[] = [
  {
    id: 'classifier',
    name: 'Classifier',
    description: 'Classify input into one of N user-defined categories with a confidence score.',
    strategy: 'cot',
    complexity: 'starter',
    tags: ['classification', 'confidence'],
    version: '1.0',
    source: 'core',
    load: fromGenerated('classifier'),
  },
  {
    id: 'code-review',
    name: 'Code Review',
    description: 'Iteratively review code, request more context when needed, produce a findings list.',
    strategy: 'react',
    complexity: 'intermediate',
    tags: ['code-review', 'iterative'],
    version: '1.0',
    source: 'core',
    load: fromGenerated('code-review'),
  },
  {
    id: 'tree-of-thoughts-planner',
    name: 'Tree-of-Thoughts Planner',
    description: 'Explore multiple plan branches, score each, select the best.',
    strategy: 'tot',
    complexity: 'advanced',
    tags: ['planning', 'branching'],
    version: '1.0',
    source: 'core',
    load: fromGenerated('tree-of-thoughts-planner'),
  },
  {
    id: 'dependency-graph-resolver',
    name: 'Dependency Graph Resolver',
    description: 'Build and resolve a dependency graph from inputs; detect cycles.',
    strategy: 'got',
    complexity: 'advanced',
    tags: ['graphs', 'topo-sort'],
    version: '1.0',
    source: 'core',
    load: fromGenerated('dependency-graph-resolver'),
  },
  {
    id: 'summarizer-with-retry',
    name: 'Summarizer with Retry',
    description: 'Plan summary structure, execute, validate length bounds, retry on failure.',
    strategy: 'plan-execute',
    complexity: 'starter',
    tags: ['summarization', 'retry'],
    version: '1.0',
    source: 'core',
    load: fromGenerated('summarizer-with-retry'),
  },
]

export function getExampleById(id: string): LogicExample | undefined {
  return EXAMPLES.find((e) => e.id === id)
}
