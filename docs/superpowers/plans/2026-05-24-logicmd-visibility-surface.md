# LogicMD Visibility Surface Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the two user-facing LogicMD surfaces (a 4-state `LogicBadge` on Specialist nodes, and a `LoadExampleDropdown` of 5 bundled `.logic.md` scaffolds in the Logic tab) so users can see, discover, and remix the LogicMD pipeline that already runs invisibly on every templated workflow.

**Architecture:** Pure UX layer over existing infrastructure. Zero changes to `logic-middleware.ts`, `contract-validator.ts`, `quality-gate-runner.ts`, `agent-runner.ts`, `execution.worker.ts`, `inline-executor.ts`. New code lives in `src/lib/logic/` and `src/components/logic/`. The badge subscribes to `nodeData.status` (existing field) for `running` and a new Zustand slice (`canvasStore.lastGateFailures`) for `failed`, written by `canvas-shell` from the same `useExecutionStream` traceData that already powers `TraceInspector`. Examples ship as `.logic.md` files loaded via dynamic `import()` on dropdown open (zero main-bundle cost).

**Tech Stack:** Next.js 15 App Router · TypeScript · React 19 · Zustand · React Flow · Tailwind v4 (OKLCH dark) · shadcn/ui (Tabs, Tooltip, Badge, new Sonner) · Vitest + jsdom + @testing-library/react · vitest-axe · `@logic-md/core@^1.5.0`

**Source spec:** `docs/superpowers/specs/2026-05-24-logicmd-visibility-surface-design.md`

**Surface 3 (TraceInspector deep-link from badge): CUT.** Rationale appendix at end. Badge + dropdown still ship.

**Project hard rules (read before any commit):**
- Commit + push after every code change (no waiting to be asked).
- Never use `git add -A` — stage paths explicitly.
- Run `pnpm build` before `git push` for Next.js changes (RSC boundary check).
- All LLM model strings come from `src/lib/execution/default-model.ts` — never hardcode.
- No `/gsd:*` commands. This is Superpowers work.

---

## Task 0: Setup — dependencies, test infra, plan directory

**Files:**
- Modify: `package.json`
- Modify: `vitest.config.ts`
- Modify: `pnpm-lock.yaml` (generated)
- Create: `src/__tests__/_setup/dom-setup.ts`

### - [ ] Step 1: Install runtime + test dependencies

Run:
```bash
pnpm add sonner
pnpm add -D @testing-library/react @testing-library/user-event @testing-library/jest-dom vitest-axe axe-core
```

Expected: package.json gains `sonner` in `dependencies` and the four `-D` packages in `devDependencies`. Lockfile updates. No peer-dep warnings; if any, stop and report.

### - [ ] Step 2: Extend vitest test glob to include .tsx files

Edit `vitest.config.ts`. Change the `include` line from:
```ts
    include: ["src/__tests__/**/*.test.ts"],
```
to:
```ts
    include: ["src/__tests__/**/*.test.ts", "src/**/*.test.tsx"],
```

Leave `environment: "node"` as the default. DOM test files will opt into jsdom via a file-level directive (see Step 4 / Task 4 onward).

### - [ ] Step 3: Add a shared DOM-test setup file

Create `src/__tests__/_setup/dom-setup.ts`:

```ts
import '@testing-library/jest-dom/vitest'
import { afterEach } from 'vitest'
import { cleanup } from '@testing-library/react'

afterEach(() => {
  cleanup()
})
```

### - [ ] Step 4: Wire the setup file as a conditional setupFile for DOM tests

Edit `vitest.config.ts`. Inside the `test:` block, after the `env:` entry, add:

```ts
    setupFiles: ['src/__tests__/_setup/dom-setup.ts'],
```

The setup file is harmless under the node environment (it imports cleanup which no-ops without a DOM); jsdom-flagged test files will benefit from automatic cleanup + jest-dom matchers.

### - [ ] Step 5: Sanity-check the existing test suite still passes

Run:
```bash
pnpm test
```

Expected: all existing tests pass. Zero new failures, zero new errors. If anything breaks, stop and diagnose before continuing.

### - [ ] Step 6: Commit

```bash
git add package.json pnpm-lock.yaml vitest.config.ts src/__tests__/_setup/dom-setup.ts
git commit -m "chore(logic): add DOM test infra + sonner for logicmd visibility surface

Adds @testing-library/react + @testing-library/user-event + @testing-library/jest-dom + vitest-axe + axe-core (dev) and sonner (runtime) for the upcoming LogicMD UX surfaces. Extends vitest include glob to pick up src/**/*.test.tsx files; DOM tests opt into jsdom via per-file directive. Shared setup file mounts jest-dom matchers and registers afterEach cleanup."
git push
```

---

## Task 1: Examples folder + registry + parse/compile snapshot tests

**Files:**
- Create: `src/lib/logic/examples/classifier.logic.md`
- Create: `src/lib/logic/examples/code-review.logic.md`
- Create: `src/lib/logic/examples/tree-of-thoughts-planner.logic.md`
- Create: `src/lib/logic/examples/dependency-graph-resolver.logic.md`
- Create: `src/lib/logic/examples/summarizer-with-retry.logic.md`
- Create: `src/lib/logic/examples/registry.ts`
- Create: `src/lib/logic/examples/index.ts`
- Test: `src/__tests__/logic/examples.test.ts`

### - [ ] Step 1: Inspect the @logic-md/core parser surface to lock the .logic.md syntax

Read `node_modules/@logic-md/core/dist/index.d.ts` and any sibling `parse.d.ts`. Confirm:
- The exported `parse(source: string)` function signature and its return shape (`{ ok: true, data: LogicSpec } | { ok: false, errors: ... }`).
- Whether `.logic.md` uses YAML frontmatter only, full markdown body, or a hybrid.
- The `LogicSpec` interface fields the parser populates (cross-check against `src/lib/execution/logic-middleware.ts:15` import list — strategy, contracts, quality_gates, steps).

If the package ships fixture `.logic.md` files under `node_modules/@logic-md/core/`, copy one as a syntactic baseline. There is no need to invent syntax — use what the package documents.

### - [ ] Step 2: Author `classifier.logic.md` (cot strategy)

Create `src/lib/logic/examples/classifier.logic.md` using the syntax confirmed in Step 1. Content requirements:

- Strategy: `cot`
- One step (e.g. `classify`) with description + instructions covering: "read input, identify signals, map to one of N categories, output JSON with `category` and `confidence`".
- Contract: output schema with `category: string` (required) and `confidence: number` (required).
- One pre-output quality gate `confidence-threshold` with `check: output.confidence >= 0.6`, `on_fail: retry`, `severity: warning`.
- `max_iterations: 3`.

### - [ ] Step 3: Author the other four `.logic.md` examples

Create the remaining four files. Each must `parse()` cleanly and `compileStep()` to a non-empty `systemPromptSegment`. Strategy + outline per file:

| File | Strategy | Step gist | Output contract | Gate |
|------|----------|-----------|-----------------|------|
| `code-review.logic.md` | `react` | Iteratively review code, request more context via tool calls, produce findings array | `findings: array` | `has-findings`: `output.findings.length > 0`, `on_fail: escalate` |
| `tree-of-thoughts-planner.logic.md` | `tot` | Branch into 3 candidate plans, score, pick best | `selected_plan: string`, `score: number` | `branch-quality`: `output.score >= 0.7`, `on_fail: retry` |
| `dependency-graph-resolver.logic.md` | `got` | Build dep graph from input nodes/edges, topo-sort, detect cycles | `order: array`, `cycles_detected: boolean` | `cycles-detected`: `output.cycles_detected === false`, `on_fail: escalate` |
| `summarizer-with-retry.logic.md` | `plan-execute` | Plan summary structure, execute, check length bounds | `summary: string` | `length-bounded`: `output.summary.length >= 100 && output.summary.length <= 800`, `on_fail: retry` |

Add input contracts where the strategy genuinely needs them (`dependency-graph-resolver` should declare `nodes: array` + `edges: array` inputs); all five must declare at least one output.

### - [ ] Step 4: Create the typed registry

Create `src/lib/logic/examples/registry.ts`:

```ts
import type { LogicSpec } from '@logic-md/core'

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
  /** Async loader returning the parsed LogicSpec. Dynamic import keeps these out of the main bundle. */
  load: () => Promise<LogicSpec>
}

import { parse } from '@logic-md/core'

async function loadFromMarkdown(specPath: string): Promise<LogicSpec> {
  const mod = await import(/* webpackChunkName: "logic-example" */ `./${specPath}?raw`)
  const source: string = mod.default
  const result = parse(source)
  if (!result.ok) {
    const msg = result.errors.map((e) => e.message).join('; ')
    throw new Error(`Failed to parse ${specPath}: ${msg}`)
  }
  return result.data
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
    load: () => loadFromMarkdown('classifier.logic.md'),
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
    load: () => loadFromMarkdown('code-review.logic.md'),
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
    load: () => loadFromMarkdown('tree-of-thoughts-planner.logic.md'),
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
    load: () => loadFromMarkdown('dependency-graph-resolver.logic.md'),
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
    load: () => loadFromMarkdown('summarizer-with-retry.logic.md'),
  },
] as const

export function getExampleById(id: string): LogicExample | undefined {
  return EXAMPLES.find((e) => e.id === id)
}
```

Note on `?raw` imports: Next.js supports Webpack's `?raw` query for inline string imports. If `parse()` requires a different ingestion path (e.g. it accepts a JS object rather than markdown), adjust this loader after Step 1's inspection — keep the public `load()` contract identical.

### - [ ] Step 5: Add the barrel index

Create `src/lib/logic/examples/index.ts`:

```ts
export {
  EXAMPLES,
  getExampleById,
  type LogicExample,
  type Strategy,
  type ExampleSource,
} from './registry'
```

### - [ ] Step 6: Write the failing snapshot test for all five examples

Create `src/__tests__/logic/examples.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { compileStep, type ExecutionContext } from '@logic-md/core'
import { EXAMPLES } from '@/lib/logic/examples'

describe('bundled logic examples', () => {
  for (const example of EXAMPLES) {
    describe(`${example.id} (${example.strategy})`, () => {
      it('parses without error via registry load()', async () => {
        const spec = await example.load()
        expect(spec).toBeTruthy()
        expect(spec.reasoning?.strategy).toBe(example.strategy)
      })

      it('compileStep() produces a non-empty systemPromptSegment', async () => {
        const spec = await example.load()
        const stepName = spec.steps ? Object.keys(spec.steps)[0]! : '__synthetic__'
        if (!spec.steps) {
          spec.steps = {
            [stepName]: {
              description: spec.description ?? spec.name,
              instructions: `Apply ${spec.reasoning!.strategy} reasoning strategy.`,
            },
          }
        }
        const ctx: ExecutionContext = {
          currentStep: stepName,
          previousOutputs: {},
          input: null,
          attemptNumber: 1,
          branchReason: null,
          previousFailureReason: null,
        }
        const compiled = compileStep(spec, stepName, ctx)
        expect(compiled.systemPromptSegment.length).toBeGreaterThan(50)
      })

      it('declares at least one output contract', async () => {
        const spec = await example.load()
        const outputs = spec.contracts?.outputs ?? []
        expect(outputs.length).toBeGreaterThan(0)
      })

      it('snapshot of compiled systemPromptSegment', async () => {
        const spec = await example.load()
        const stepName = spec.steps ? Object.keys(spec.steps)[0]! : '__synthetic__'
        const ctx: ExecutionContext = {
          currentStep: stepName,
          previousOutputs: {},
          input: null,
          attemptNumber: 1,
          branchReason: null,
          previousFailureReason: null,
        }
        const compiled = compileStep(spec, stepName, ctx)
        expect(compiled.systemPromptSegment).toMatchSnapshot()
      })
    })
  }
})
```

### - [ ] Step 7: Run the test, iterate on `.logic.md` syntax until green

Run:
```bash
pnpm vitest run src/__tests__/logic/examples.test.ts
```

Expected first pass: failures because the `.logic.md` syntax may not be exactly right, or `?raw` import may not resolve. Iterate:
- If `?raw` doesn't resolve in vitest, switch the loader to `import.meta.glob('./*.logic.md', { query: '?raw', import: 'default' })` or read via `fs.readFileSync` server-side (since `.logic.md` files ship in the repo, not the bundle, this is fine for tests).
- Fix `.logic.md` syntax errors surfaced by `parse()` until all five files parse cleanly.
- Snapshot files will be written on first green run.

Stop when all 20 assertions (4 × 5 examples) pass.

### - [ ] Step 8: Commit

```bash
git add src/lib/logic/examples src/__tests__/logic/examples.test.ts
git commit -m "feat(logic): bundle 5 .logic.md scaffolds + typed registry

Adds classifier (cot), code-review (react), tree-of-thoughts-planner (tot), dependency-graph-resolver (got), and summarizer-with-retry (plan-execute) as ready-to-remix scaffolds for the LogicMD visibility surface. Registry exposes id/name/description/strategy/complexity/tags/version/source metadata with a dynamic-import load() returning a parsed LogicSpec. Snapshot tests pin each example's compiled systemPromptSegment so future @logic-md/core upgrades surface a diff."
git push
```

---

## Task 2: Core library primitives — `selectors.ts`, `preview.ts`, `telemetry.ts`

**Files:**
- Create: `src/lib/logic/selectors.ts`
- Create: `src/lib/logic/preview.ts`
- Create: `src/lib/logic/telemetry.ts`
- Test: `src/__tests__/logic/selectors.test.ts`
- Test: `src/__tests__/logic/preview.test.ts`
- Test: `src/__tests__/logic/telemetry.test.ts`

### - [ ] Step 1: Write failing tests for `selectors.ts`

Create `src/__tests__/logic/selectors.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import type { LogicSpec } from '@logic-md/core'
import {
  hasLogic,
  getStrategy,
  contractCount,
  gateCount,
} from '@/lib/logic/selectors'

const empty: LogicSpec | null = null

const minimal: LogicSpec = {
  spec_version: '1.0',
  name: 'minimal',
  reasoning: { strategy: 'cot', max_iterations: 3 },
}

const full: LogicSpec = {
  spec_version: '1.0',
  name: 'full',
  reasoning: { strategy: 'react', max_iterations: 5 },
  contracts: {
    inputs: [{ name: 'query', type: 'string', required: true }],
    outputs: [
      { name: 'a', type: 'string', required: true },
      { name: 'b', type: 'number', required: false },
    ],
  },
  quality_gates: {
    pre_output: [
      { name: 'g1', check: 'true', on_fail: 'retry' },
      { name: 'g2', check: 'true', on_fail: 'escalate' },
      { name: 'g3', check: 'true', on_fail: 'abort' },
    ],
  },
}

describe('logic selectors', () => {
  it('hasLogic returns false for null', () => {
    expect(hasLogic(empty)).toBe(false)
  })
  it('hasLogic returns true for any non-null LogicSpec', () => {
    expect(hasLogic(minimal)).toBe(true)
    expect(hasLogic(full)).toBe(true)
  })
  it('getStrategy returns the reasoning strategy or null', () => {
    expect(getStrategy(empty)).toBeNull()
    expect(getStrategy(minimal)).toBe('cot')
    expect(getStrategy(full)).toBe('react')
  })
  it('contractCount sums input + output entries', () => {
    expect(contractCount(empty)).toBe(0)
    expect(contractCount(minimal)).toBe(0)
    expect(contractCount(full)).toBe(3) // 1 input + 2 outputs
  })
  it('gateCount counts pre_output gates', () => {
    expect(gateCount(empty)).toBe(0)
    expect(gateCount(minimal)).toBe(0)
    expect(gateCount(full)).toBe(3)
  })
})
```

Run:
```bash
pnpm vitest run src/__tests__/logic/selectors.test.ts
```
Expected: FAIL (`Cannot find module '@/lib/logic/selectors'`).

### - [ ] Step 2: Implement `selectors.ts`

Create `src/lib/logic/selectors.ts`:

```ts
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
```

Run tests again; expect PASS.

### - [ ] Step 3: Write failing tests for `preview.ts`

Create `src/__tests__/logic/preview.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import type { LogicSpec } from '@logic-md/core'
import { diff, type LogicDiff } from '@/lib/logic/preview'

const a: LogicSpec = {
  spec_version: '1.0',
  name: 'a',
  reasoning: { strategy: 'react', max_iterations: 5 },
  contracts: { outputs: [{ name: 'x', type: 'string', required: true }, { name: 'y', type: 'string', required: true }] },
  quality_gates: { pre_output: [{ name: 'g1', check: 'true', on_fail: 'retry' }] },
}

const aStrategyChanged: LogicSpec = { ...a, reasoning: { strategy: 'cot', max_iterations: 5 } }

const aStructural: LogicSpec = {
  ...a,
  contracts: { outputs: [{ name: 'z', type: 'number', required: true }] },
  quality_gates: { pre_output: [{ name: 'g1', check: 'true', on_fail: 'retry' }, { name: 'g2', check: 'true', on_fail: 'abort' }] },
}

describe('preview.diff', () => {
  it('identical inputs return an empty change list', () => {
    const d: LogicDiff = diff(a, a)
    expect(d.isNoOp).toBe(true)
    expect(d.changes).toEqual([])
  })
  it('strategy-only change is detected', () => {
    const d = diff(a, aStrategyChanged)
    expect(d.isNoOp).toBe(false)
    expect(d.changes).toContainEqual({ kind: 'strategy', from: 'react', to: 'cot' })
  })
  it('structural change reports contract + gate deltas', () => {
    const d = diff(a, aStructural)
    expect(d.isNoOp).toBe(false)
    expect(d.changes).toContainEqual({ kind: 'contracts', fromCount: 2, toCount: 1 })
    expect(d.changes).toContainEqual({ kind: 'gates', fromCount: 1, toCount: 2 })
  })
  it('null -> populated reports the addition', () => {
    const d = diff(null, a)
    expect(d.isNoOp).toBe(false)
    expect(d.changes).toContainEqual({ kind: 'introduce', strategy: 'react' })
  })
  it('populated -> null reports the removal', () => {
    const d = diff(a, null)
    expect(d.isNoOp).toBe(false)
    expect(d.changes).toContainEqual({ kind: 'remove', strategy: 'react' })
  })
})
```

Run: FAIL.

### - [ ] Step 4: Implement `preview.ts`

Create `src/lib/logic/preview.ts`:

```ts
import type { LogicSpec } from '@logic-md/core'
import { contractCount, gateCount, getStrategy } from './selectors'

export type LogicDiffChange =
  | { kind: 'strategy'; from: string; to: string }
  | { kind: 'contracts'; fromCount: number; toCount: number }
  | { kind: 'gates'; fromCount: number; toCount: number }
  | { kind: 'introduce'; strategy: string }
  | { kind: 'remove'; strategy: string }

export interface LogicDiff {
  isNoOp: boolean
  changes: LogicDiffChange[]
}

export function diff(
  current: LogicSpec | null | undefined,
  candidate: LogicSpec | null | undefined,
): LogicDiff {
  const changes: LogicDiffChange[] = []

  if (!current && !candidate) return { isNoOp: true, changes }
  if (!current && candidate) {
    changes.push({ kind: 'introduce', strategy: getStrategy(candidate) ?? 'unknown' })
    return { isNoOp: false, changes }
  }
  if (current && !candidate) {
    changes.push({ kind: 'remove', strategy: getStrategy(current) ?? 'unknown' })
    return { isNoOp: false, changes }
  }

  const fromStrategy = getStrategy(current)
  const toStrategy = getStrategy(candidate)
  if (fromStrategy !== toStrategy) {
    changes.push({ kind: 'strategy', from: fromStrategy ?? 'none', to: toStrategy ?? 'none' })
  }

  const fromContracts = contractCount(current)
  const toContracts = contractCount(candidate)
  if (fromContracts !== toContracts) {
    changes.push({ kind: 'contracts', fromCount: fromContracts, toCount: toContracts })
  }

  const fromGates = gateCount(current)
  const toGates = gateCount(candidate)
  if (fromGates !== toGates) {
    changes.push({ kind: 'gates', fromCount: fromGates, toCount: toGates })
  }

  return { isNoOp: changes.length === 0, changes }
}
```

Run tests; expect PASS.

### - [ ] Step 5: Write failing tests for `telemetry.ts`

Create `src/__tests__/logic/telemetry.test.ts`:

```ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  emitExampleLoaded,
  emitBadgeClicked,
  emitTabOpened,
  emitConfigCleared,
  emitExampleParseError,
} from '@/lib/logic/telemetry'

describe('logic telemetry emitters', () => {
  let logSpy: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    logSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
  })
  afterEach(() => {
    logSpy.mockRestore()
  })

  function parsed(call: number) {
    return JSON.parse(logSpy.mock.calls[call]![0] as string)
  }

  it('emitExampleLoaded writes a JSON-line with the expected shape', () => {
    emitExampleLoaded({ userId: 'u1', nodeId: 'n1', exampleId: 'classifier', strategy: 'cot', hadPriorConfig: false })
    const e = parsed(0)
    expect(e.event).toBe('logic.example.loaded')
    expect(e.userId).toBe('u1')
    expect(e.nodeId).toBe('n1')
    expect(e.exampleId).toBe('classifier')
    expect(e.strategy).toBe('cot')
    expect(e.hadPriorConfig).toBe(false)
    expect(typeof e.ts).toBe('string')
    expect(() => new Date(e.ts)).not.toThrow()
  })

  it('emitBadgeClicked records state', () => {
    emitBadgeClicked({ userId: 'u', nodeId: 'n', state: 'failed' })
    expect(parsed(0).event).toBe('logic.badge.clicked')
    expect(parsed(0).state).toBe('failed')
  })

  it('emitTabOpened records source', () => {
    emitTabOpened({ userId: 'u', nodeId: 'n', source: 'badge' })
    expect(parsed(0).event).toBe('logic.tab.opened')
    expect(parsed(0).source).toBe('badge')
  })

  it('emitConfigCleared records prior strategy', () => {
    emitConfigCleared({ userId: 'u', nodeId: 'n', priorStrategy: 'tot' })
    expect(parsed(0).event).toBe('logic.config.cleared')
    expect(parsed(0).priorStrategy).toBe('tot')
  })

  it('emitExampleParseError records error message', () => {
    emitExampleParseError({ userId: 'u', exampleId: 'bad', error: 'invalid yaml' })
    expect(parsed(0).event).toBe('logic.example.parse_error')
    expect(parsed(0).error).toBe('invalid yaml')
  })
})
```

Run: FAIL.

### - [ ] Step 6: Implement `telemetry.ts`

Create `src/lib/logic/telemetry.ts`. Mirror the exact JSON-line shape from `src/lib/knowledge-base/retriever.ts:115-119`:

```ts
/**
 * Structured telemetry for LogicMD UX surfaces.
 *
 * JSON-line shape mirrors src/lib/knowledge-base/retriever.ts kb.retrieve emission
 * so existing log aggregation can ingest both event families uniformly.
 */

interface BaseFields {
  userId: string
  nodeId?: string
}

export function emitExampleLoaded(p: BaseFields & { exampleId: string; strategy: string; hadPriorConfig: boolean }) {
  console.log(JSON.stringify({ event: 'logic.example.loaded', ts: new Date().toISOString(), ...p }))
}

export function emitBadgeClicked(p: BaseFields & { state: 'none' | 'enabled' | 'running' | 'failed' }) {
  console.log(JSON.stringify({ event: 'logic.badge.clicked', ts: new Date().toISOString(), ...p }))
}

export function emitTabOpened(p: BaseFields & { source: 'badge' | 'dialog' | 'deeplink' }) {
  console.log(JSON.stringify({ event: 'logic.tab.opened', ts: new Date().toISOString(), ...p }))
}

export function emitConfigCleared(p: BaseFields & { priorStrategy: string }) {
  console.log(JSON.stringify({ event: 'logic.config.cleared', ts: new Date().toISOString(), ...p }))
}

export function emitExampleParseError(p: { userId: string; exampleId: string; error: string }) {
  console.log(JSON.stringify({ event: 'logic.example.parse_error', ts: new Date().toISOString(), ...p }))
}
```

Run all three new test files:
```bash
pnpm vitest run src/__tests__/logic/
```
Expected: all PASS.

### - [ ] Step 7: Commit

```bash
git add src/lib/logic/selectors.ts src/lib/logic/preview.ts src/lib/logic/telemetry.ts src/__tests__/logic/selectors.test.ts src/__tests__/logic/preview.test.ts src/__tests__/logic/telemetry.test.ts
git commit -m "feat(logic): selectors, preview-diff, and telemetry primitives

selectors.ts derives hasLogic / strategy / contractCount / gateCount from a LogicSpec slice. preview.ts.diff() produces a typed change list for the load-example confirmation UI (4 cases: identical, strategy-only, structural, null<->populated). telemetry.ts emits 5 JSON-line events matching the existing kb.retrieve shape from src/lib/knowledge-base/retriever.ts so log aggregation stays uniform."
git push
```

---

## Task 3: Zustand `lastGateFailures` slice + canvas-shell wiring

**Goal:** Expose a per-node "last gate failure" signal that the badge subscribes to for its `failed` state. The signal updates when `useExecutionStream`'s `traceData` contains a step with `gateResults.some(g => !g.passed)`. Lives in the canvas store so any node can read it without prop drilling.

**Files:**
- Modify: `src/lib/canvas/store.ts`
- Modify: `src/components/canvas/canvas-shell.tsx`
- Test: `src/__tests__/logic/last-gate-failures-store.test.ts`

### - [ ] Step 1: Read the canvas store to confirm shape

Read `src/lib/canvas/store.ts` and locate:
- The `CanvasStore` interface (around line 23).
- The `set`/`get` patterns used in existing actions (e.g. `updateNodeData` around line 112).
- Whether there is an existing `clearExecutionState` / `setRunId` action — the new slice should clear when a new run starts.

### - [ ] Step 2: Write failing test for the new slice

Create `src/__tests__/logic/last-gate-failures-store.test.ts`:

```ts
import { describe, expect, it, beforeEach } from 'vitest'
import { useCanvasStore } from '@/lib/canvas/store'

describe('canvasStore.lastGateFailures', () => {
  beforeEach(() => {
    useCanvasStore.getState().clearLastGateFailures()
  })

  it('starts empty', () => {
    expect(useCanvasStore.getState().lastGateFailures.size).toBe(0)
  })

  it('records a failure for a node', () => {
    useCanvasStore.getState().recordGateFailure('node-a', 'confidence-threshold')
    expect(useCanvasStore.getState().lastGateFailures.get('node-a')).toBe('confidence-threshold')
  })

  it('overwrites prior failure for the same node', () => {
    useCanvasStore.getState().recordGateFailure('node-a', 'g1')
    useCanvasStore.getState().recordGateFailure('node-a', 'g2')
    expect(useCanvasStore.getState().lastGateFailures.get('node-a')).toBe('g2')
  })

  it('clearGateFailure removes one node', () => {
    useCanvasStore.getState().recordGateFailure('node-a', 'g1')
    useCanvasStore.getState().recordGateFailure('node-b', 'g2')
    useCanvasStore.getState().clearGateFailure('node-a')
    expect(useCanvasStore.getState().lastGateFailures.has('node-a')).toBe(false)
    expect(useCanvasStore.getState().lastGateFailures.get('node-b')).toBe('g2')
  })

  it('clearLastGateFailures resets the map', () => {
    useCanvasStore.getState().recordGateFailure('node-a', 'g1')
    useCanvasStore.getState().clearLastGateFailures()
    expect(useCanvasStore.getState().lastGateFailures.size).toBe(0)
  })
})
```

Run: FAIL.

### - [ ] Step 3: Add the slice to the store

Edit `src/lib/canvas/store.ts`. Inside the `CanvasStore` interface, add:

```ts
  /** Per-node last quality-gate failure name. Cleared on new run. Powers LogicBadge 'failed' state. */
  lastGateFailures: Map<string, string>
  recordGateFailure: (nodeId: string, gateName: string) => void
  clearGateFailure: (nodeId: string) => void
  clearLastGateFailures: () => void
```

In the store initializer, add the initial value alongside other state:

```ts
  lastGateFailures: new Map(),
```

And the three actions (place near `updateNodeData`):

```ts
  recordGateFailure: (nodeId, gateName) => {
    const next = new Map(get().lastGateFailures)
    next.set(nodeId, gateName)
    set({ lastGateFailures: next })
  },
  clearGateFailure: (nodeId) => {
    const next = new Map(get().lastGateFailures)
    next.delete(nodeId)
    set({ lastGateFailures: next })
  },
  clearLastGateFailures: () => {
    set({ lastGateFailures: new Map() })
  },
```

Run test; expect PASS.

### - [ ] Step 4: Wire `canvas-shell.tsx` to populate the slice from traceData

Read `src/components/canvas/canvas-shell.tsx` around line 540 where `useExecutionStream(activeRunId)` is called. Add a `useEffect` that watches `stream.traceData` and writes failures into the store:

```tsx
import { useEffect } from 'react'
// ...inside the component, after `const stream = useExecutionStream(activeRunId)`:

const recordGateFailure = useCanvasStore((s) => s.recordGateFailure)
const clearGateFailure = useCanvasStore((s) => s.clearGateFailure)
const clearLastGateFailures = useCanvasStore((s) => s.clearLastGateFailures)

useEffect(() => {
  // New run starting → reset all prior failures
  clearLastGateFailures()
}, [activeRunId, clearLastGateFailures])

useEffect(() => {
  for (const [nodeId, td] of stream.traceData) {
    const lastFailedGate = (() => {
      for (let i = td.steps.length - 1; i >= 0; i--) {
        const step = td.steps[i]!
        const failed = step.gateResults.find((g) => !g.passed)
        if (failed) return failed.gateName
      }
      return null
    })()
    if (lastFailedGate) {
      recordGateFailure(nodeId, lastFailedGate)
    } else {
      clearGateFailure(nodeId)
    }
  }
}, [stream.traceData, recordGateFailure, clearGateFailure])
```

Add the `useCanvasStore` import at top if not already present.

### - [ ] Step 5: Run the full test suite to confirm no regression

Run:
```bash
pnpm test
```

Expected: all tests pass. If the store test fails because of Zustand singleton state leaking between test files, add an explicit `useCanvasStore.setState({ lastGateFailures: new Map() })` in `beforeEach` instead of (or in addition to) `clearLastGateFailures()`.

### - [ ] Step 6: Commit

```bash
git add src/lib/canvas/store.ts src/components/canvas/canvas-shell.tsx src/__tests__/logic/last-gate-failures-store.test.ts
git commit -m "feat(logic): lastGateFailures Zustand slice + canvas-shell wiring

Adds Map<nodeId, gateName> slice with record/clear/clearAll actions. canvas-shell populates it inside an effect over useExecutionStream's traceData by scanning the latest step's gateResults for the most recent failure. Resets on every activeRunId change so the badge 'failed' state is session-local. Powers LogicBadge's failed-state derivation without prop drilling."
git push
```

---

## Task 4: `LogicBadge` component — 4 states, a11y, axe scan

**Files:**
- Create: `src/components/logic/logic-badge.tsx`
- Create: `src/components/logic/use-logic-config.ts`
- Create: `src/components/logic/use-logic-execution-state.ts`
- Test: `src/components/logic/logic-badge.test.tsx`

### - [ ] Step 1: Implement `useLogicConfig` hook

Create `src/components/logic/use-logic-config.ts`:

```ts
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
```

### - [ ] Step 2: Implement `useLogicExecutionState` hook

Create `src/components/logic/use-logic-execution-state.ts`:

```ts
'use client'

import { useCanvasStore } from '@/lib/canvas/store'
import type { SpecialistNodeData } from '@/types/canvas'

export type LogicExecutionState = 'idle' | 'running' | 'failed'

export interface LogicExecutionSummary {
  state: LogicExecutionState
  failedGateName: string | null
}

/**
 * Derives the badge runtime overlay state for a single node.
 * - 'running' when the node's status is currently 'running'
 * - 'failed' when a gate failed during the most recent trace and the node isn't currently running
 * - 'idle' otherwise
 */
export function useLogicExecutionState(
  nodeId: string,
  nodeStatus: SpecialistNodeData['status'] | undefined,
): LogicExecutionSummary {
  const failedGate = useCanvasStore((s) => s.lastGateFailures.get(nodeId) ?? null)
  if (nodeStatus === 'running') {
    return { state: 'running', failedGateName: null }
  }
  if (failedGate) {
    return { state: 'failed', failedGateName: failedGate }
  }
  return { state: 'idle', failedGateName: null }
}
```

If `@/types/canvas` doesn't expose `SpecialistNodeData`, locate the type in `src/components/canvas/nodes/specialist-node.tsx` (referenced at line 168 per grounding) and import from there instead.

### - [ ] Step 3: Write failing tests for `LogicBadge`

Create `src/components/logic/logic-badge.test.tsx`:

```tsx
// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import 'vitest-axe/extend-expect'
import { LogicBadge } from './logic-badge'

const summary = (over: Partial<Parameters<typeof LogicBadge>[0]> = {}) => ({
  hasLogic: false,
  strategy: null as string | null,
  contractCount: 0,
  gateCount: 0,
  executionState: 'idle' as const,
  failedGateName: null as string | null,
  onClick: vi.fn(),
  ...over,
})

describe('LogicBadge', () => {
  it('renders the "none" state when hasLogic is false', () => {
    render(<LogicBadge {...summary()} />)
    const btn = screen.getByRole('button', { name: /no logic configured/i })
    expect(btn).toBeInTheDocument()
    expect(btn).toHaveAttribute('aria-label', expect.stringMatching(/no logic/i))
  })

  it('renders the "enabled" state with strategy + counts', () => {
    render(<LogicBadge {...summary({ hasLogic: true, strategy: 'cot', contractCount: 2, gateCount: 1 })} />)
    const btn = screen.getByRole('button')
    expect(btn.getAttribute('aria-label')).toMatch(/cot/)
    expect(btn.getAttribute('aria-label')).toMatch(/2 contracts/)
    expect(btn.getAttribute('aria-label')).toMatch(/1 gate/)
  })

  it('renders the "running" state with aria-live=polite', () => {
    render(<LogicBadge {...summary({ hasLogic: true, strategy: 'react', executionState: 'running' })} />)
    const btn = screen.getByRole('button')
    expect(btn).toHaveAttribute('aria-live', 'polite')
    expect(btn.getAttribute('aria-label')).toMatch(/logic active/i)
  })

  it('renders the "failed" state with the failed gate name', () => {
    render(<LogicBadge {...summary({ hasLogic: true, strategy: 'react', executionState: 'failed', failedGateName: 'confidence-threshold' })} />)
    expect(screen.getByRole('button').getAttribute('aria-label')).toMatch(/confidence-threshold/)
  })

  it('Enter key activates the click handler', async () => {
    const onClick = vi.fn()
    render(<LogicBadge {...summary({ hasLogic: true, strategy: 'cot', onClick })} />)
    const btn = screen.getByRole('button')
    btn.focus()
    await userEvent.keyboard('{Enter}')
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('Space key activates the click handler', async () => {
    const onClick = vi.fn()
    render(<LogicBadge {...summary({ hasLogic: true, onClick })} />)
    const btn = screen.getByRole('button')
    btn.focus()
    await userEvent.keyboard(' ')
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('has no axe-detected a11y violations in any state', async () => {
    const states: Array<Partial<Parameters<typeof LogicBadge>[0]>> = [
      {},
      { hasLogic: true, strategy: 'cot' },
      { hasLogic: true, strategy: 'react', executionState: 'running' },
      { hasLogic: true, strategy: 'react', executionState: 'failed', failedGateName: 'g1' },
    ]
    for (const over of states) {
      const { container, unmount } = render(<LogicBadge {...summary(over)} />)
      expect(await axe(container)).toHaveNoViolations()
      unmount()
    }
  })
})
```

Run:
```bash
pnpm vitest run src/components/logic/logic-badge.test.tsx
```
Expected: FAIL (module not found).

### - [ ] Step 4: Implement `LogicBadge`

Create `src/components/logic/logic-badge.tsx`:

```tsx
'use client'

import { Brain } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { LogicExecutionState } from './use-logic-execution-state'

export interface LogicBadgeProps {
  hasLogic: boolean
  strategy: string | null
  contractCount: number
  gateCount: number
  executionState: LogicExecutionState
  failedGateName: string | null
  onClick: () => void
}

function ariaLabelFor(p: LogicBadgeProps): string {
  if (p.executionState === 'running') return 'Logic active'
  if (p.executionState === 'failed' && p.failedGateName) {
    return `Last run: gate "${p.failedGateName}" failed`
  }
  if (!p.hasLogic) return 'No logic configured'
  const strat = p.strategy ?? 'logic'
  const cc = `${p.contractCount} contract${p.contractCount === 1 ? '' : 's'}`
  const gc = `${p.gateCount} gate${p.gateCount === 1 ? '' : 's'}`
  return `${strat} · ${cc} · ${gc}`
}

function stateClasses(p: LogicBadgeProps): string {
  if (p.executionState === 'running') {
    return 'bg-blue-500/20 text-blue-300 ring-1 ring-blue-400/50 animate-pulse'
  }
  if (p.executionState === 'failed') {
    return 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/50'
  }
  if (p.hasLogic) {
    return 'bg-primary/20 text-primary'
  }
  return 'bg-muted/40 text-muted-foreground/60'
}

/**
 * LogicBadge — 4-state visibility chip for LogicMD config on a Specialist node.
 *
 * States: none (dim) · enabled (accent) · running (pulse) · failed (amber).
 * Always renders as a button so keyboard users can open the Logic tab.
 */
export function LogicBadge(props: LogicBadgeProps) {
  const label = ariaLabelFor(props)
  return (
    <button
      type="button"
      onClick={props.onClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          props.onClick()
        }
      }}
      aria-label={label}
      title={label}
      aria-live={props.executionState === 'running' ? 'polite' : undefined}
      className={cn(
        'inline-flex items-center gap-0.5 rounded-full px-1.5 py-px text-[8px] font-bold leading-none',
        'focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1',
        stateClasses(props),
      )}
    >
      <Brain className="size-2.5" aria-hidden />
      {props.hasLogic && props.strategy ? <span>{props.strategy}</span> : null}
    </button>
  )
}
```

Run tests; iterate until all PASS, including the axe scan.

### - [ ] Step 5: Build to confirm no TS / RSC boundary errors

Run:
```bash
pnpm build
```

Expected: clean build. If the badge or hooks accidentally import server-only code, the build flags it; fix before committing.

### - [ ] Step 6: Commit

```bash
git add src/components/logic/logic-badge.tsx src/components/logic/use-logic-config.ts src/components/logic/use-logic-execution-state.ts src/components/logic/logic-badge.test.tsx
git commit -m "feat(logic): LogicBadge component + useLogicConfig/useLogicExecutionState hooks

4-state badge (none/enabled/running/failed) for the Specialist node header. Keyboard-activatable (Enter/Space), aria-label reflects current state, aria-live=polite during execution, focus ring matches existing canvas focusables. useLogicConfig derives summary stats from a LogicSpec slice; useLogicExecutionState derives runtime overlay from nodeStatus + canvasStore.lastGateFailures. Vitest + Testing Library + vitest-axe cover all 4 states and keyboard interaction; axe scan clean across every state."
git push
```

---

## Task 5: `LoadExampleDropdown` + `ExamplePreview` + integration test

**Files:**
- Create: `src/components/logic/example-preview.tsx`
- Create: `src/components/logic/load-example-dropdown.tsx`
- Modify: `src/app/layout.tsx` (mount `<Toaster />` once globally)
- Test: `src/components/logic/load-example-dropdown.test.tsx`

### - [ ] Step 1: Mount the Sonner Toaster once at the root

Read `src/app/layout.tsx`. Inside the `<body>` (after the main app tree, before closing `</body>`), add:

```tsx
import { Toaster } from 'sonner'
// ...
        <Toaster richColors position="bottom-right" />
```

Place the import alongside existing imports. Confirm `Toaster` is not already mounted; if it is, skip this step.

### - [ ] Step 2: Implement `ExamplePreview`

Create `src/components/logic/example-preview.tsx`:

```tsx
'use client'

import type { LogicSpec } from '@logic-md/core'
import type { LogicExample } from '@/lib/logic/examples'
import { contractCount, gateCount, getStrategy } from '@/lib/logic/selectors'

export interface ExamplePreviewProps {
  example: LogicExample
  spec: LogicSpec
}

/**
 * ExamplePreview — read-only summary of a parsed example LogicSpec.
 * Renders the parsed structure as text, not HTML. No eval, no dangerouslySetInnerHTML.
 */
export function ExamplePreview({ example, spec }: ExamplePreviewProps) {
  const strat = getStrategy(spec) ?? 'unknown'
  const cc = contractCount(spec)
  const gc = gateCount(spec)
  return (
    <div className="rounded border border-border bg-muted/20 p-3 space-y-2 text-xs">
      <div className="flex items-center justify-between">
        <span className="font-medium text-foreground">{example.name}</span>
        <span className="rounded bg-blue-500/20 text-blue-300 px-1.5 py-0.5 font-mono">{strat}</span>
      </div>
      <p className="text-muted-foreground">{example.description}</p>
      <div className="flex gap-3 text-muted-foreground">
        <span>{cc} {cc === 1 ? 'contract' : 'contracts'}</span>
        <span>·</span>
        <span>{gc} {gc === 1 ? 'gate' : 'gates'}</span>
        <span>·</span>
        <span>v{example.version}</span>
      </div>
      {example.tags.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {example.tags.map((t) => (
            <span key={t} className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">{t}</span>
          ))}
        </div>
      )}
    </div>
  )
}
```

### - [ ] Step 3: Write failing integration test for `LoadExampleDropdown`

Create `src/components/logic/load-example-dropdown.test.tsx`:

```tsx
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LoadExampleDropdown } from './load-example-dropdown'

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}))

describe('LoadExampleDropdown', () => {
  let logSpy: ReturnType<typeof vi.spyOn>
  beforeEach(() => {
    logSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
  })
  afterEach(() => {
    logSpy.mockRestore()
  })

  it('selecting an example calls onApply and emits telemetry', async () => {
    const onApply = vi.fn()
    render(
      <LoadExampleDropdown
        nodeId="n1"
        userId="u1"
        currentSpec={null}
        onApply={onApply}
      />,
    )
    await userEvent.click(screen.getByRole('combobox'))
    await userEvent.click(await screen.findByRole('option', { name: /classifier/i }))
    await waitFor(() => expect(onApply).toHaveBeenCalledTimes(1))
    const spec = onApply.mock.calls[0]![0]
    expect(spec.reasoning?.strategy).toBe('cot')
    const events = logSpy.mock.calls.map((c) => JSON.parse(c[0] as string))
    expect(events.some((e) => e.event === 'logic.example.loaded' && e.exampleId === 'classifier')).toBe(true)
  })

  it('when currentSpec is non-null, shows a confirm prompt before applying', async () => {
    const onApply = vi.fn()
    const currentSpec = {
      spec_version: '1.0',
      name: 'existing',
      reasoning: { strategy: 'react', max_iterations: 5 },
    }
    render(
      <LoadExampleDropdown
        nodeId="n1"
        userId="u1"
        currentSpec={currentSpec as never}
        onApply={onApply}
      />,
    )
    await userEvent.click(screen.getByRole('combobox'))
    await userEvent.click(await screen.findByRole('option', { name: /classifier/i }))
    expect(screen.getByText(/will replace/i)).toBeInTheDocument()
    expect(onApply).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: /apply/i }))
    expect(onApply).toHaveBeenCalledTimes(1)
  })

  it('cancel button does not call onApply', async () => {
    const onApply = vi.fn()
    const currentSpec = { spec_version: '1.0', name: 'x', reasoning: { strategy: 'cot', max_iterations: 3 } }
    render(
      <LoadExampleDropdown nodeId="n1" userId="u1" currentSpec={currentSpec as never} onApply={onApply} />,
    )
    await userEvent.click(screen.getByRole('combobox'))
    await userEvent.click(await screen.findByRole('option', { name: /classifier/i }))
    await userEvent.click(screen.getByRole('button', { name: /cancel/i }))
    expect(onApply).not.toHaveBeenCalled()
  })
})
```

Run: FAIL.

### - [ ] Step 4: Implement `LoadExampleDropdown`

Create `src/components/logic/load-example-dropdown.tsx`:

```tsx
'use client'

import { useState, useMemo } from 'react'
import { toast } from 'sonner'
import type { LogicSpec } from '@logic-md/core'
import { EXAMPLES, type LogicExample } from '@/lib/logic/examples'
import { diff, type LogicDiff } from '@/lib/logic/preview'
import { emitExampleLoaded, emitExampleParseError } from '@/lib/logic/telemetry'
import { getStrategy } from '@/lib/logic/selectors'
import { ExamplePreview } from './example-preview'

export interface LoadExampleDropdownProps {
  nodeId: string
  userId: string
  currentSpec: LogicSpec | null
  onApply: (spec: LogicSpec) => void
}

interface PendingApply {
  example: LogicExample
  spec: LogicSpec
  diff: LogicDiff
}

function renderDiff(d: LogicDiff): string {
  return d.changes
    .map((c) => {
      switch (c.kind) {
        case 'strategy': return `Strategy: ${c.from} → ${c.to}`
        case 'contracts': return `Contracts: ${c.fromCount} → ${c.toCount}`
        case 'gates': return `Gates: ${c.fromCount} → ${c.toCount}`
        case 'introduce': return `Introduce ${c.strategy} reasoning`
        case 'remove': return `Remove ${c.strategy} reasoning`
      }
    })
    .join(' · ')
}

export function LoadExampleDropdown({ nodeId, userId, currentSpec, onApply }: LoadExampleDropdownProps) {
  const [pending, setPending] = useState<PendingApply | null>(null)
  const sorted = useMemo(() => [...EXAMPLES].sort((a, b) => a.name.localeCompare(b.name)), [])

  async function handleSelect(exampleId: string) {
    const example = EXAMPLES.find((e) => e.id === exampleId)
    if (!example) return
    let spec: LogicSpec
    try {
      spec = await example.load()
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      emitExampleParseError({ userId, exampleId, error: msg })
      toast.error(`Failed to load example: ${example.name}`)
      return
    }
    const d = diff(currentSpec, spec)
    if (currentSpec && !d.isNoOp) {
      setPending({ example, spec, diff: d })
      return
    }
    applyNow(example, spec)
  }

  function applyNow(example: LogicExample, spec: LogicSpec) {
    onApply(spec)
    emitExampleLoaded({
      userId,
      nodeId,
      exampleId: example.id,
      strategy: getStrategy(spec) ?? 'unknown',
      hadPriorConfig: currentSpec != null,
    })
    const cc = spec.contracts ? (spec.contracts.inputs?.length ?? 0) + (spec.contracts.outputs?.length ?? 0) : 0
    const strat = getStrategy(spec) ?? example.strategy
    toast.success(`Loaded: ${example.name} (${strat}, ${cc} contract${cc === 1 ? '' : 's'})`)
    setPending(null)
  }

  return (
    <div className="space-y-2">
      <label className="text-xs font-semibold text-muted-foreground" htmlFor={`load-example-${nodeId}`}>
        Load example
      </label>
      <select
        id={`load-example-${nodeId}`}
        role="combobox"
        aria-label="Load example"
        className="w-full rounded border border-border bg-card px-2 py-1 text-xs"
        defaultValue=""
        onChange={(e) => {
          const v = e.target.value
          if (v) void handleSelect(v)
          e.target.value = ''
        }}
      >
        <option value="" disabled>Select an example…</option>
        {sorted.map((ex) => (
          <option key={ex.id} value={ex.id}>{ex.name} — {ex.strategy}</option>
        ))}
      </select>

      {pending && (
        <div className="space-y-2 rounded border border-amber-500/40 bg-amber-500/10 p-2">
          <ExamplePreview example={pending.example} spec={pending.spec} />
          <p className="text-xs text-amber-200">Will replace current config: {renderDiff(pending.diff)}</p>
          <div className="flex gap-2">
            <button
              type="button"
              className="rounded bg-primary text-primary-foreground px-2 py-1 text-xs"
              onClick={() => applyNow(pending.example, pending.spec)}
            >
              Apply
            </button>
            <button
              type="button"
              className="rounded border border-border px-2 py-1 text-xs"
              onClick={() => setPending(null)}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
```

Notes for the executor:
- The plan uses a native `<select role="combobox">` instead of shadcn `Command/Popover` to keep the test path simple and dependency-free. If the design team prefers the richer shadcn combobox, swap implementations in a follow-up — the public prop API stays identical.
- The preview pane renders alongside the confirm prompt; for the no-prior-config path we apply immediately (no preview needed, no destructive action).

### - [ ] Step 5: Run tests + build

```bash
pnpm vitest run src/components/logic/
pnpm build
```

Both must pass. If tests fail because of jsdom missing `HTMLDialogElement` or similar, switch the confirm UI to plain divs (already the case above).

### - [ ] Step 6: Commit

```bash
git add src/components/logic/example-preview.tsx src/components/logic/load-example-dropdown.tsx src/components/logic/load-example-dropdown.test.tsx src/app/layout.tsx
git commit -m "feat(logic): LoadExampleDropdown + ExamplePreview with diff confirmation

Dropdown lists 5 bundled examples sorted by name. Selecting one with no prior config applies immediately and toasts. Selecting one with an existing config surfaces an inline preview + typed diff (strategy/contracts/gates deltas) and an Apply/Cancel pair. Telemetry emitted on apply via logic.example.loaded; parse failures emit logic.example.parse_error and a non-blocking error toast. Mounts <Toaster /> once in root layout."
git push
```

---

## Task 6: Wire `LogicBadge` into `specialist-node.tsx`, `defaultTab` into `AdvancedSettingsDialog`, dropdown into `logic-tab.tsx`

**Files:**
- Modify: `src/components/canvas/nodes/specialist-node.tsx`
- Modify: `src/components/canvas/nodes/advanced-settings-dialog.tsx`
- Modify: `src/components/canvas/nodes/logic-editor/logic-tab.tsx`

### - [ ] Step 1: Read current advanced-settings-dialog tab API

Read `src/components/canvas/nodes/advanced-settings-dialog.tsx` and locate:
- The `<Tabs>` element (it uses shadcn `Tabs` from `@/components/ui/tabs`).
- The component's prop interface and how it is opened from `specialist-node.tsx` (a `useState`-controlled open flag plus the dialog itself).
- The current `defaultValue` on `<Tabs>` and all `TabsTrigger` values (one of them is the Logic tab value, e.g. `"logic"`).

Note the exact dialog component name and prop interface — you will add a `defaultTab` prop next.

### - [ ] Step 2: Add `defaultTab` prop to `AdvancedSettingsDialog`

In `advanced-settings-dialog.tsx`:
- Add `defaultTab?: 'general' | 'logic' | <any other tab IDs>` to the props interface. Use the literal union of existing `TabsTrigger value` strings.
- Replace `<Tabs defaultValue="general" ...>` (or whatever the current default is) with `<Tabs defaultValue={defaultTab ?? "general"} ...>`.
- If the dialog uses a controlled `value` instead, accept `defaultTab` and seed the controlling `useState` with it. Reset the state inside a `useEffect` keyed on the dialog `open` boolean so re-opening with a new `defaultTab` honours the new value.

No new tests for this step — the change is purely additive prop wiring. Existing tests stay green.

### - [ ] Step 3: Mount `LoadExampleDropdown` at the top of the Logic tab

Read `src/components/canvas/nodes/logic-editor/logic-tab.tsx`. Locate the `ImportExportBar` mounted around line 40 — the dropdown goes immediately above it.

Add imports:

```tsx
import { LoadExampleDropdown } from '@/components/logic/load-example-dropdown'
import { useSession } from 'next-auth/react' // confirm correct hook for current user id
```

Inside the component body (above the `<ImportExportBar>` render), add:

```tsx
const { data: session } = useSession()
const userId = session?.user?.id ?? 'anonymous'

return (
  <div className="space-y-3">
    <LoadExampleDropdown
      nodeId={nodeId}
      userId={userId}
      currentSpec={logicConfig ?? null}
      onApply={(spec) => onConfigChange(spec)}
    />
    {/* existing ImportExportBar + Tabs follow */}
    ...
```

If `useSession` is not the right hook (auth path differs), import the project's actual user-id source — grep `useSession\|currentUser\|useCurrentUser` to confirm.

### - [ ] Step 4: Mount `LogicBadge` in `specialist-node.tsx`

In `specialist-node.tsx`:

Add imports:

```tsx
import { LogicBadge } from '@/components/logic/logic-badge'
import { useLogicConfig } from '@/components/logic/use-logic-config'
import { useLogicExecutionState } from '@/components/logic/use-logic-execution-state'
```

Add state for the Advanced Settings dialog defaultTab override. Find where `AdvancedSettingsDialog` is currently opened (look for `setSettingsOpen(true)` or similar). Add:

```tsx
const [settingsInitialTab, setSettingsInitialTab] = useState<'general' | 'logic'>('general')
```

Inside the component, after `const status = nodeData.status || 'idle'` (line 254 area), compute the summaries:

```tsx
const logicSummary = useLogicConfig(nodeData.logicConfig)
const logicExecState = useLogicExecutionState(id, nodeData.status)
```

Around line 376-383, **alongside** (not replacing) the `{activeSkillCount > 0 && ...}` block, add:

```tsx
<LogicBadge
  hasLogic={logicSummary.hasLogic}
  strategy={logicSummary.strategy}
  contractCount={logicSummary.contractCount}
  gateCount={logicSummary.gateCount}
  executionState={logicExecState.state}
  failedGateName={logicExecState.failedGateName}
  onClick={() => {
    setSettingsInitialTab('logic')
    setSettingsOpen(true)
  }}
/>
```

Replace `setSettingsOpen` with the actual handler name used in the file (likely `setAdvancedOpen` or similar — confirm by grep).

Update the `<AdvancedSettingsDialog ... />` invocation to pass `defaultTab={settingsInitialTab}`. Also wire the existing Settings-icon button to set `settingsInitialTab` back to `'general'` before opening, so non-badge entry paths preserve the original behaviour.

### - [ ] Step 5: Manual smoke test — pnpm dev on port 3004

Run:
```bash
pnpm dev
```

(Reminder: the project uses port 3004 — see brain.md.)

In a browser, with a workflow that has at least one Specialist node:
1. Confirm the `LogicBadge` renders to the right of the existing `nS` badge.
2. With no `logicConfig`: badge is dim, tooltip "No logic configured", click opens the Advanced Settings dialog on the Logic tab with an empty editor + the new `LoadExampleDropdown` visible.
3. Select "Classifier" from the dropdown: badge lights up with `cot`, preview/diff path bypassed (no prior config), toast "Loaded: Classifier (cot, 2 contracts)".
4. Close dialog → badge persists `enabled` state with strategy + counts.
5. Re-open via badge click → confirm the Logic tab is the active tab on entry (not General).
6. Select another example with prior config: confirm the diff prompt appears with Apply / Cancel; Cancel preserves state, Apply replaces and toasts.
7. Run the workflow: while the node executes, badge pulses (`running`); when complete, badge returns to `enabled`.
8. To exercise `failed`: pick an example whose gate is likely to fail (e.g. `summarizer-with-retry` with `length-bounded` if the LLM produces a short output), or temporarily edit a gate `check` to `false` in the editor. Confirm badge turns amber and tooltip names the failed gate.

Stop the dev server.

### - [ ] Step 6: Type-check + build

```bash
pnpm build
```

Expected: clean build. Fix any prop or import errors surfaced.

### - [ ] Step 7: Commit

```bash
git add src/components/canvas/nodes/specialist-node.tsx src/components/canvas/nodes/advanced-settings-dialog.tsx src/components/canvas/nodes/logic-editor/logic-tab.tsx
git commit -m "feat(logic): wire LogicBadge + LoadExampleDropdown into canvas surfaces

specialist-node mounts LogicBadge alongside the nS custom-skill badge with 4-state derivation (useLogicConfig + useLogicExecutionState). Badge click sets settingsInitialTab='logic' then opens AdvancedSettingsDialog. AdvancedSettingsDialog accepts a defaultTab prop and seeds its Tabs default from it. logic-tab.tsx mounts LoadExampleDropdown above the existing ImportExportBar so every entry to the Logic tab surfaces the example library."
git push
```

---

## Task 7: Verify analytics surface + integration test for telemetry pipeline

**Goal:** Confirm the telemetry events emitted by Task 2's `telemetry.ts` actually flow to an aggregator (PostHog / Vercel Analytics / app log). If only `console.log` exists today, document that and ensure the JSON-line shape matches `kb.retrieve` so existing log pipelines pick them up uniformly.

**Files:**
- Test: `src/__tests__/logic/telemetry-pipeline.test.ts`
- Possibly modify: `src/lib/logic/telemetry.ts` (if a PostHog/Vercel-Analytics surface exists and should be wired)

### - [ ] Step 1: Inventory analytics surfaces

Grep for analytics wiring:
```bash
grep -rn "posthog\|PostHog\|@vercel/analytics\|@vercel/speed-insights" src/ package.json | head -20
```

If a real analytics surface exists (PostHog client, Vercel Analytics provider, custom analytics util), document it. If only `console.log` exists today (the case for `kb.retrieve`), continue with console-only emission. The MEMORY hint at PostHog MCP refers to an MCP server, not necessarily a runtime analytics client — confirm by inspection.

### - [ ] Step 2: If a real analytics client exists, route events through it

If, say, `src/lib/analytics.ts` exposes `track(event, props)`, refactor `telemetry.ts` to call both `console.log(JSON.stringify(...))` (keeps log-pipeline parity with `kb.retrieve`) **and** `track(event.event, event)`. If no client exists, skip this step — `console.log` is the current contract.

### - [ ] Step 3: Write pipeline-level integration test

Create `src/__tests__/logic/telemetry-pipeline.test.ts`:

```ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { emitExampleLoaded, emitBadgeClicked, emitTabOpened } from '@/lib/logic/telemetry'

describe('logic telemetry pipeline shape parity with kb.retrieve', () => {
  let logSpy: ReturnType<typeof vi.spyOn>
  beforeEach(() => { logSpy = vi.spyOn(console, 'log').mockImplementation(() => {}) })
  afterEach(() => { logSpy.mockRestore() })

  it('every event has event + ts as the first two keys', () => {
    emitExampleLoaded({ userId: 'u', nodeId: 'n', exampleId: 'x', strategy: 'cot', hadPriorConfig: false })
    emitBadgeClicked({ userId: 'u', nodeId: 'n', state: 'enabled' })
    emitTabOpened({ userId: 'u', nodeId: 'n', source: 'badge' })
    for (const call of logSpy.mock.calls) {
      const obj = JSON.parse(call[0] as string)
      const keys = Object.keys(obj)
      expect(keys[0]).toBe('event')
      expect(keys[1]).toBe('ts')
      expect(typeof obj.userId).toBe('string')
      expect(obj.userId.length).toBeGreaterThan(0)
    }
  })

  it('event names use logic.<surface>.<verb> dotted shape', () => {
    emitExampleLoaded({ userId: 'u', nodeId: 'n', exampleId: 'x', strategy: 'cot', hadPriorConfig: false })
    emitBadgeClicked({ userId: 'u', nodeId: 'n', state: 'enabled' })
    emitTabOpened({ userId: 'u', nodeId: 'n', source: 'badge' })
    for (const call of logSpy.mock.calls) {
      const event = JSON.parse(call[0] as string).event
      expect(event).toMatch(/^logic\.[a-z_]+\.[a-z_]+$/)
    }
  })
})
```

Run:
```bash
pnpm vitest run src/__tests__/logic/telemetry-pipeline.test.ts
```
Expected: PASS.

### - [ ] Step 4: Add a per-surface emit at the badge click site

Edit `src/components/canvas/nodes/specialist-node.tsx`. In the badge `onClick` (added in Task 6), call `emitBadgeClicked` and `emitTabOpened`:

```tsx
import { emitBadgeClicked, emitTabOpened } from '@/lib/logic/telemetry'
// ...inside onClick:
emitBadgeClicked({ userId, nodeId: id, state: logicExecState.state === 'idle' ? (logicSummary.hasLogic ? 'enabled' : 'none') : logicExecState.state })
emitTabOpened({ userId, nodeId: id, source: 'badge' })
setSettingsInitialTab('logic')
setSettingsOpen(true)
```

Source `userId` from the same hook used in `logic-tab.tsx` (Task 6 Step 3). If `useSession` is invasive at the node level (RSC boundary concerns), thread `userId` through `nodeData` or read from a Zustand `currentUser` slice — confirm what the codebase already does for node-level user context. If neither exists, leave `userId='anonymous'` and add a TODO comment referencing the JSDoc on `emitBadgeClicked`.

### - [ ] Step 5: Build + commit

```bash
pnpm build
git add src/lib/logic/telemetry.ts src/__tests__/logic/telemetry-pipeline.test.ts src/components/canvas/nodes/specialist-node.tsx
git commit -m "feat(logic): badge/tab click telemetry + pipeline parity test

LogicBadge onClick now emits logic.badge.clicked and logic.tab.opened with current execution state. Pipeline test pins the JSON-line shape (event + ts as first two keys, dotted event names, non-empty userId) to keep parity with the existing kb.retrieve emission contract from src/lib/knowledge-base/retriever.ts."
git push
```

---

## Task 8: Documentation — `docs/logic.md`, README mention, middleware cross-reference

**Files:**
- Create: `docs/logic.md`
- Modify: `README.md`
- Modify: `src/lib/execution/logic-middleware.ts` (one inline comment)
- Modify: JSDoc on `loadExample`/`diff`/`LogicBadge`/`LoadExampleDropdown`/`useLogicConfig`/`useLogicExecutionState` (verify present from earlier tasks; tighten if shallow)

### - [ ] Step 1: Author `docs/logic.md`

Create `docs/logic.md` with these sections, plain markdown, no emoji, prose default:

```md
# Logic-aware Specialists

LogicMD is Modular9's reasoning-scaffold layer. Every Specialist node can carry a `logicConfig` (a `LogicSpec` from `@logic-md/core@^1.5.0`) describing how the agent should reason: which strategy to use, what input/output contracts the LLM must honour, and what quality gates the output must pass before downstream nodes consume it.

## What you see in the canvas

Each Specialist node displays a `LogicBadge` next to the custom-skill badge:

- Dim "Brain" with no text: no logic configured. Click to open the Logic tab and pick an example.
- Lit "Brain" + strategy name (`cot`, `react`, etc.): logic is configured. The tooltip shows strategy, contract count, gate count.
- Pulsing blue: the node is currently executing under the active LogicMD scaffold.
- Amber with the failed gate name: the most recent run failed a quality gate. The state persists until the next run.

Click the badge at any time to jump straight to the Logic tab inside Advanced Settings, pre-scrolled.

## The 5 reasoning strategies

`@logic-md/core` ships five strategies; one bundled example for each lives in `src/lib/logic/examples/`:

- `cot` — Chain-of-thought. Linear reasoning, ideal for classification and direct transformations. Example: `classifier`.
- `react` — Reason + act. Iterates with tool calls. Example: `code-review`.
- `tot` — Tree-of-thoughts. Branches into candidate plans, scores, picks. Example: `tree-of-thoughts-planner`.
- `got` — Graph-of-thoughts. Builds an explicit reasoning graph. Example: `dependency-graph-resolver`.
- `plan-execute` — Plan first, then execute. Useful when output structure must be predictable. Example: `summarizer-with-retry`.

## Contracts

Contracts declare the input and output shape the LLM must honour. Inputs are passed in the system prompt as a checklist; outputs are validated by `src/lib/execution/contract-validator.ts` after the LLM returns. A contract violation surfaces as an execution error before downstream nodes consume the output, so they never see malformed data.

## Quality gates

Quality gates run after the contract check. Each gate is a boolean expression over `output` (or the wider execution context) with an `on_fail` action:

- `retry` — re-prompt the LLM, optionally with the failure message as feedback.
- `escalate` — propagate the gate failure to the workflow runner.
- `skip` — accept the output and move on.
- `abort` — halt the workflow.
- `revise` — ask the LLM to revise its answer with explicit feedback.

The `failed` badge state hydrates from the most recent gate result on the latest trace step, so the canvas shows you which gate tripped without opening the execution panel.

## Walkthrough

Screenshots: TODO once UI is shipped — capture badge in each state, dropdown open, preview/diff prompt, TraceInspector expanded.

## Troubleshooting

- **A gate fails every run.** Open the Logic tab, switch to Raw YAML, inspect the `check` expression. If you used a property the LLM doesn't reliably produce, loosen the predicate or add the missing field to the output contract so the LLM treats it as required.
- **The scaffold doesn't seem to take effect.** Confirm the strategy is set: an empty `reasoning` block yields no scaffold. Run the workflow and open the execution card — the `TraceInspector` shows whether `scaffoldInjected` is true.
- **An example fails to load.** Check the browser console for a `logic.example.parse_error` JSON line; the `error` field carries the parser message. Examples are validated at build time, so this is rare — typically caused by a stale lockfile after a `@logic-md/core` major bump.
```

### - [ ] Step 2: Add a README pointer

Read `README.md`. Add a short section (3-4 lines) titled "Logic-aware specialists" pointing at `docs/logic.md`. Insert it near the existing feature list or near the canvas-overview section — match whatever organisation pattern exists.

### - [ ] Step 3: Add an inline cross-reference comment in `logic-middleware.ts`

Edit `src/lib/execution/logic-middleware.ts`. Above the class declaration (around line 98), add one comment line:

```ts
// Canonical example scaffolds live at src/lib/logic/examples/ and are surfaced
// to users via LoadExampleDropdown in the Logic tab. Server pipeline below is
// independent of those examples — they produce identical LogicSpec objects.
```

### - [ ] Step 4: Tighten JSDoc on the public surface

Review each of these for an `@example` block. If missing, add one short example each (5-10 lines):
- `src/lib/logic/examples/registry.ts` — `loadFromMarkdown` (or document on `EXAMPLES`).
- `src/lib/logic/preview.ts` — `diff`.
- `src/components/logic/logic-badge.tsx` — component JSDoc.
- `src/components/logic/load-example-dropdown.tsx` — component JSDoc.
- `src/components/logic/use-logic-config.ts` — hook JSDoc.
- `src/components/logic/use-logic-execution-state.ts` — hook JSDoc.

Keep JSDoc terse — no multi-paragraph docstrings per CLAUDE.md "default to no comments" rule. One short example block is enough.

### - [ ] Step 5: Run the full suite + build one final time

```bash
pnpm test
pnpm build
```

Both must be clean.

### - [ ] Step 6: Commit

```bash
git add docs/logic.md README.md src/lib/execution/logic-middleware.ts src/lib/logic/examples/registry.ts src/lib/logic/preview.ts src/components/logic/logic-badge.tsx src/components/logic/load-example-dropdown.tsx src/components/logic/use-logic-config.ts src/components/logic/use-logic-execution-state.ts
git commit -m "docs(logic): operator guide, README pointer, middleware cross-reference

Ships docs/logic.md covering badge states, the 5 strategies, contracts, quality gates, and troubleshooting. README gains a 'Logic-aware specialists' section. logic-middleware.ts has an inline cross-reference to src/lib/logic/examples/ so future maintainers find the canonical scaffolds. JSDoc @example blocks on the public surface (loadExample/diff/badge/dropdown/hooks)."
git push
```

---

## Final verification

### - [ ] Run the full test + build matrix

```bash
pnpm test
pnpm build
pnpm lint
```

All three must be clean. If lint surfaces unused-import warnings in modified files, fix in-place (do not silence with `eslint-disable`).

### - [ ] Spot-check git log for stealth reverts

```bash
git log --since="$(date -u -v-1d +%Y-%m-%dT%H:%M:%S)" --oneline --no-merges
```

Confirm every commit is one of yours, in order. If any unexpected `chore: merge executor worktree` lines appear, follow the CLAUDE.md `worktree_branch_check` recovery protocol — this plan does not use GSD worktrees so they should not appear.

### - [ ] Push final commits

```bash
git push
```

### - [ ] Update STATUS.md and brain.md to reflect shipped state

Edit `STATUS.md`:
- Move the LogicMD product surface entry from "Next" to "Recently shipped" with today's date.
- Add a short line in "Recently shipped": `2026-MM-DD — LogicMD visibility surface shipped (Badge + LoadExampleDropdown + docs/logic.md). Plan at docs/superpowers/plans/2026-05-24-logicmd-visibility-surface.md.`

Edit `~/.claude/projects/-Users-rainierpotgieter-development-modular9/memory/brain.md`:
- Remove the "WAKE-UP" block.
- Update "Active task" to the next priority (Phase 28 live UAT re-verify per STATUS.md, or whatever the user surfaces next).

Commit and push these doc updates as the final commit:

```bash
git add STATUS.md
git commit -m "docs(status): LogicMD visibility surface shipped"
git push
```

(brain.md lives outside the repo — no commit.)

---

## Appendix A: Surface 3 (TraceInspector deep-link) — CUT

The spec listed Surface 3 as "in scope if trivial, cut to follow-up if non-trivial." The pre-planning investigation found the deep-link has no meaningful target:

- `src/components/canvas/trace-inspector.tsx` is fully stateless and renders **fully expanded** every time it mounts. There is no internal collapse/expand state to flip. (Verified: file is 218 lines, no `useState`, no controlled-expand prop.)
- `src/components/canvas/execution-card.tsx:64` accepts `defaultExpanded` but reads it only at mount (`useState(defaultExpanded || isActive)` at line 65). Toggling the entire `ExecutionCard` from a sibling component requires either: lifting the `expanded` state into a parent and threading a `setExpanded` callback through React Flow's node prop chain, or adding a Zustand `expandedExecutionCardIds: Set<string>` slice with subscription wiring inside `ExecutionCard`. Both approaches require ≥3 files and a new global state primitive.
- The badge's `enabled` click already opens the Logic tab where the user can edit config. The trace viewing path is already 2 clicks via the existing execution panel (which auto-expands `isActive` nodes).
- Marginal value: a deep-link saves one click for users who specifically want to inspect a failed gate's reasoning. The badge tooltip already names the failed gate.

**Decision:** Surface 3 is cut from this plan. If a future signal indicates users want one-click trace inspection from the badge, revisit with a focused mini-spec — the right shape is likely a separate "open execution panel for last run of this node" button on the badge, not a TraceInspector-specific deep-link.

---

## Appendix B: Out-of-scope reminders (do not creep)

From the spec's explicit cut list:

- Plugin-level `logic:` manifest discovery → Phase 2. The plumbing at `src/lib/plugins/registry.ts:123-142` stays untouched.
- Workflow-level `canvas.logicConfig` wiring → comments still say "future phase"; leave them.
- Building any new trace viewer → `TraceInspector` exists.
- Editing bundled examples in-place → load is one-way into node-level `logicConfig`.
- Example marketplace, remote fetch, or third-party submission → out, local-only.
- New `@logic-md/core` features → use what 1.5.0 ships.
- Touching `logic-middleware.ts`, `contract-validator.ts`, `quality-gate-runner.ts`, `agent-runner.ts`, `execution.worker.ts`, `inline-executor.ts` → pure UX layer. The only change to `logic-middleware.ts` in this plan is a single comment line (Task 8 Step 3).
