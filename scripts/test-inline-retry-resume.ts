/**
 * Localhost verification for Phase 32 retry-resume in the INLINE executor.
 *
 * Graph: trigger t1 → specialist a1 → github connector c1 (no token).
 * jobData carries retryFromNodeId = c1 and cachedOutputs = { a1: CACHED }.
 *
 * Expected with the fix:
 *   - a1 replays instantly from cache (node:complete, output === CACHED,
 *     durationMs 0, NO LLM call — without the fix a1 would hit runAgentNode
 *     and fail on credentials instead)
 *   - c1 receives CACHED as its input (proves edge-keyed seeding feeds
 *     downstream) and fails fast with "GitHub token is required"
 *
 * Usage: pnpm tsx scripts/test-inline-retry-resume.ts
 */
import { config } from 'dotenv'
import Module from 'module'
config({ path: '.env.local' })

// Stub the `server-only` poison-pill so the executor stack imports under tsx
const origLoad = (Module as unknown as { _load: (...a: unknown[]) => unknown })._load
;(Module as unknown as { _load: (...a: unknown[]) => unknown })._load = function (request: unknown, ...rest: unknown[]) {
  if (request === 'server-only') return {}
  return origLoad.call(this, request, ...rest)
}

const CACHED = 'CACHED_A1_OUTPUT: pretend prior-run analysis result'

async function main() {
  const { executeInline } = await import('../src/lib/execution/inline-executor')

  const events: { event: string; payload: Record<string, unknown> }[] = []

  const jobData = {
    runId: '00000000-0000-4000-8000-000000000099',
    userId: '00000000-0000-4000-8000-000000000001',
    nodes: [
      { id: 't1', type: 'trigger', position: { x: 0, y: 0 }, data: { type: 'chat', config: {}, enabled: true } },
      { id: 'a1', type: 'specialist', position: { x: 350, y: 0 }, data: { pluginId: 'data-analyst', pluginName: 'Data Analyst', selectedSkill: null, activeCustomSkills: [] } },
      { id: 'c1', type: 'specialist', position: { x: 700, y: 0 }, data: { pluginId: 'github', pluginName: 'GitHub', selectedSkill: null, activeCustomSkills: [], connectorConfig: { action: 'comment_issue', auth: {}, params: { repo: 'x/y', issue_number: '1' } } } },
    ],
    edges: [
      { id: 'e1', source: 't1', target: 'a1', sourceHandle: 'out', targetHandle: 'in', data: { filterEnabled: false, filterInstruction: null } },
      { id: 'e2', source: 'a1', target: 'c1', sourceHandle: 'out', targetHandle: 'in', data: { filterEnabled: false, filterInstruction: null } },
    ],
    tokenCeiling: 100000,
    timeoutMinutes: 2,
    payload: 'retry test payload',
    jurisdiction: null,
    retryFromNodeId: 'c1',
    cachedOutputs: { a1: CACHED },
  }

  const t0 = Date.now()
  await executeInline({
    jobData: jobData as never,
    send: (event: string, payload: unknown) => {
      events.push({ event, payload: payload as Record<string, unknown> })
    },
  })
  const elapsed = Date.now() - t0

  const a1Complete = events.find((e) => e.event === 'node:complete' && e.payload.nodeId === 'a1')
  const c1Start = events.find((e) => e.event === 'node:start' && e.payload.nodeId === 'c1')
  const c1Error = events.find((e) => e.event === 'node:error' && e.payload.nodeId === 'c1')

  const checks: [string, boolean][] = [
    ['a1 replayed from cache (node:complete emitted)', !!a1Complete],
    ['a1 output === cached value', a1Complete?.payload.output === CACHED],
    ['a1 durationMs === 0 (instant, no LLM)', a1Complete?.payload.durationMs === 0],
    ['c1 input === cached a1 output (edge-keyed seeding)', c1Start?.payload.input === CACHED],
    ['c1 actually executed and failed on missing token', String(c1Error?.payload.error ?? '').includes('GitHub token is required')],
    ['run finished fast (no real LLM call anywhere)', elapsed < 15000],
  ]

  console.log(`\nelapsed = ${elapsed}ms, events = ${events.map((e) => `${e.event}:${e.payload.nodeId ?? ''}`).join(' ')}\n`)
  let pass = true
  for (const [name, ok] of checks) {
    console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}`)
    if (!ok) pass = false
  }
  console.log(`\n${pass ? 'ALL PASS' : 'FAILED'}`)
  process.exit(pass ? 0 : 1)
}

main()
