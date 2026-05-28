/**
 * covenant-validate.ts
 *
 * Gating validator for COVENANT.md files. Imports validateCovenant from
 * @covenant-md/core directly and owns the process exit code.
 *
 * WHY NOT THE CLI: `covenant validate <file>` (@covenant-md/cli@1.0.0) ignores
 * validateCovenant's return value and always exits 0 (cli.js:25-27 +
 * validator.js never throws/exits). This wrapper is the gate instead.
 *
 * Modes:
 *   pnpm tsx scripts/covenant-validate.ts            # all src/plugins/<id>/COVENANT.md
 *   pnpm tsx scripts/covenant-validate.ts <file...>  # only the given files (pre-commit)
 *
 * Exits 1 if any target is invalid; 0 otherwise.
 */

import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { validateCovenant } from "@covenant-md/core"

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const PLUGINS_DIR = path.join(ROOT, "src/plugins")

type ValidationResult = { valid: boolean; errors: string[]; warnings: string[] }

function discoverCovenants(): string[] {
  if (!fs.existsSync(PLUGINS_DIR)) return []
  return fs
    .readdirSync(PLUGINS_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => path.join(PLUGINS_DIR, d.name, "COVENANT.md"))
    .filter((p) => fs.existsSync(p))
}

/** validateCovenant logs verbosely via console.log; silence it, keep our own output. */
function silenced<T>(fn: () => T): T {
  const original = console.log
  console.log = () => {}
  try {
    return fn()
  } finally {
    console.log = original
  }
}

function main(): void {
  const rawArgs = process.argv.slice(2)
  const explicit = rawArgs.filter((a) => a.endsWith("COVENANT.md"))
  const targets = rawArgs.length > 0 ? explicit : discoverCovenants()

  if (targets.length === 0) {
    console.log("covenant-validate: no COVENANT.md files found")
    return
  }

  let failed = 0
  for (const file of targets) {
    const result = silenced(() => validateCovenant(file)) as ValidationResult
    if (!result.valid) {
      failed++
      console.error(`✗ ${path.relative(ROOT, file)}`)
      for (const e of result.errors) console.error(`    ${e}`)
    }
  }

  if (failed > 0) {
    console.error(`\ncovenant-validate: ${failed}/${targets.length} COVENANT.md file(s) invalid`)
    process.exit(1)
  }
  console.log(`covenant-validate: ✓ ${targets.length} COVENANT.md file(s) valid`)
}

main()
