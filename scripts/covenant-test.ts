/**
 * covenant-test.ts
 *
 * Runs covenant fixtures for every plugin that declares them. The CLI's
 * `covenant test <skillPath>` exits 1 on failure correctly (cli.js:55), so we
 * shell out per fixture-bearing plugin and aggregate. Plugins without a
 * `fixtures:` block are skipped (nothing to run).
 *
 *   pnpm tsx scripts/covenant-test.ts
 *
 * Exits 1 if any plugin's fixtures fail; 0 otherwise.
 */

import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { execFileSync } from "node:child_process"

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const PLUGINS_DIR = path.join(ROOT, "src/plugins")
const COVENANT_BIN = path.join(ROOT, "node_modules/.bin/covenant")

function fixtureBearingPlugins(): string[] {
  return fs
    .readdirSync(PLUGINS_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => path.join(PLUGINS_DIR, d.name))
    .filter((dir) => {
      const f = path.join(dir, "COVENANT.md")
      return fs.existsSync(f) && /^\s*fixtures:/m.test(fs.readFileSync(f, "utf8"))
    })
}

function main(): void {
  const plugins = fixtureBearingPlugins()
  if (plugins.length === 0) {
    console.log("covenant-test: no plugins declare fixtures")
    return
  }

  let failed = 0
  for (const dir of plugins) {
    const rel = path.relative(ROOT, dir)
    try {
      execFileSync(COVENANT_BIN, ["test", dir], { encoding: "utf8", stdio: "pipe" })
      console.log(`✓ ${rel}`)
    } catch (e) {
      failed++
      const err = e as { stdout?: string; stderr?: string }
      console.error(`✗ ${rel}\n${err.stdout ?? ""}${err.stderr ?? ""}`)
    }
  }

  if (failed > 0) {
    console.error(`\ncovenant-test: ${failed}/${plugins.length} plugin(s) failed fixtures`)
    process.exit(1)
  }
  console.log(`covenant-test: ✓ ${plugins.length} plugin(s) passed fixtures`)
}

main()
