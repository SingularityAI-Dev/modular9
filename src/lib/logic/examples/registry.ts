import type { LogicSpec } from '@logic-md/core'
import { parse } from '@logic-md/core'
import fs from 'node:fs'
import path from 'node:path'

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
   * Async loader returning the parsed LogicSpec. Reads from the bundled
   * .logic.md files at runtime using fs (Node.js server context only —
   * never called on the Edge runtime or in the browser).
   */
  load: () => Promise<LogicSpec>
}

function loadFromMarkdown(filename: string): () => Promise<LogicSpec> {
  return async () => {
    const filePath = path.join(__dirname, filename)
    const source = fs.readFileSync(filePath, 'utf-8')
    const result = parse(source)
    if (!result.ok) {
      const msg = result.errors.map((e) => e.message).join('; ')
      throw new Error(`Failed to parse ${filename}: ${msg}`)
    }
    return result.data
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
    load: loadFromMarkdown('classifier.logic.md'),
  },
  {
    id: 'code-review',
    name: 'Code Review',
    description: 'Iteratively review code, request more context when needed, produce findings list.',
    strategy: 'react',
    complexity: 'intermediate',
    tags: ['code-review', 'iterative'],
    version: '1.0',
    source: 'core',
    load: loadFromMarkdown('code-review.logic.md'),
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
    load: loadFromMarkdown('tree-of-thoughts-planner.logic.md'),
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
    load: loadFromMarkdown('dependency-graph-resolver.logic.md'),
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
    load: loadFromMarkdown('summarizer-with-retry.logic.md'),
  },
] as const

export function getExampleById(id: string): LogicExample | undefined {
  return EXAMPLES.find((e) => e.id === id)
}
