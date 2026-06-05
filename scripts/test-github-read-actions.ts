/**
 * Localhost smoke test for the GitHub connector read actions (get_contents,
 * get_tree). Calls executeConnector('github', ...) exactly as the worker /
 * inline-executor would and asserts the output is real source text, ready to
 * flow downstream as the next node's input.
 *
 * Usage: GITHUB_TOKEN=$(gh auth token) pnpm tsx scripts/test-github-read-actions.ts [owner/repo]
 */
import { executeConnector, type ConnectorConfig } from '../src/lib/execution/connector-executor'

const token = process.env.GITHUB_TOKEN
if (!token) {
  console.error('GITHUB_TOKEN is required. Run: GITHUB_TOKEN=$(gh auth token) pnpm tsx scripts/test-github-read-actions.ts')
  process.exit(1)
}
const repo = process.argv[2] || 'SingleSourceStudios/modular9'

async function runCase(name: string, config: ConnectorConfig, expectSubstr: string) {
  const t0 = Date.now()
  const result = await executeConnector('github', config, '')
  const elapsed = Date.now() - t0
  const text = typeof result.data === 'string' ? result.data : JSON.stringify(result.data)
  const pass = result.success && text.includes(expectSubstr)
  console.log(`\n=== ${name} ===`)
  console.log(`  success = ${result.success}  elapsed = ${elapsed}ms  bytes = ${text.length}`)
  console.log(`  expect "${expectSubstr}" in output: ${text.includes(expectSubstr) ? 'YES' : 'NO'}`)
  console.log(`  preview: ${text.slice(0, 300).replace(/\n/g, '\\n')}`)
  if (!pass) {
    console.error(`  FAIL: ${result.raw.slice(0, 500)}`)
    process.exitCode = 1
  }
}

async function main() {
  await runCase('get_tree', {
    action: 'get_tree',
    auth: { token: token! },
    params: { repo, ref: 'main' },
  }, 'package.json')

  await runCase('get_contents (single file)', {
    action: 'get_contents',
    auth: { token: token! },
    params: { repo, path: 'package.json' },
  }, '"name"')

  await runCase('get_contents (multi-path: file + directory)', {
    action: 'get_contents',
    auth: { token: token! },
    params: { repo, path: 'src/lib/execution/default-model.ts, src/lib/execution' },
  }, 'DEFAULT_MODEL')

  console.log(`\n${process.exitCode === 1 ? 'FAILED' : 'ALL PASS'}`)
}

main()
