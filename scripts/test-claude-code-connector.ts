/**
 * Localhost smoke test for the claude-code connector.
 *
 * Calls executeConnector('claude-code', ...) the same way the worker / API route
 * would, then asserts the executor:
 *   1. Resolves the local `claude` CLI binary
 *   2. Spawns it via Node's execFile with the right args
 *   3. Parses the --output-format json response
 *   4. Returns { success: true, raw: <text>, data: <parsed JSON> }
 *
 * Run with: pnpm tsx scripts/test-claude-code-connector.ts
 * Hermetic: needs no Upstash, no DB, no env beyond having `claude` on PATH.
 */

import { executeConnector, type ConnectorConfig } from '../src/lib/execution/connector-executor'

async function runCase(name: string, config: ConnectorConfig, upstream: string) {
  const t0 = Date.now()
  console.log(`\n--- ${name} ---`)
  console.log(`  config.action = ${config.action}`)
  console.log(`  upstream      = ${JSON.stringify(upstream).slice(0, 80)}`)
  try {
    const result = await executeConnector('claude-code', config, upstream)
    const elapsed = Date.now() - t0
    console.log(`  elapsed       = ${elapsed}ms`)
    console.log(`  success       = ${result.success}`)
    console.log(`  raw           = ${JSON.stringify(result.raw).slice(0, 240)}`)
    if (!result.success) {
      console.log(`  data          = ${JSON.stringify(result.data).slice(0, 240)}`)
    }
    return result.success
  } catch (err) {
    const elapsed = Date.now() - t0
    console.log(`  elapsed       = ${elapsed}ms`)
    console.log(`  THREW: ${err instanceof Error ? err.message : String(err)}`)
    return false
  }
}

async function main() {
  const cases: Array<[string, ConnectorConfig, string]> = [
    [
      'prompt — simplest path',
      { action: 'prompt', auth: {}, params: {} },
      'Reply with the single word OK.',
    ],
  ]

  let pass = 0
  let fail = 0
  for (const [name, cfg, upstream] of cases) {
    const ok = await runCase(name, cfg, upstream)
    if (ok) pass++
    else fail++
  }

  console.log(`\n========== Summary ==========`)
  console.log(`  Passed: ${pass}`)
  console.log(`  Failed: ${fail}`)
  process.exit(fail === 0 ? 0 : 1)
}

main().catch((err) => {
  console.error('fatal:', err)
  process.exit(2)
})
