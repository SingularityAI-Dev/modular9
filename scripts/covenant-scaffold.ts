/**
 * covenant-scaffold.ts
 *
 * One-shot generator: reads each src/plugins/<id>/plugin.json and writes a
 * minimal-but-valid src/plugins/<id>/COVENANT.md beside it.
 *
 * Bulk authoring path (the CLI's `covenant generate` is interactive-only).
 * Output carries only the fields the core validator enforces or treats as
 * safe scalars: covenant_version, name, version, stability, domain.purpose,
 * domain.depth. Richer sections (interface.surface, contracts, fixtures) are
 * added by hand later — keeping them out here guarantees every file validates.
 *
 *   pnpm tsx scripts/covenant-scaffold.ts          # create only where absent
 *   pnpm tsx scripts/covenant-scaffold.ts --force  # overwrite existing
 */

import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const PLUGINS_DIR = path.join(ROOT, "src/plugins")
const FORCE = process.argv.includes("--force")

type PluginJson = {
  id: string
  name: string
  version?: string
  description?: string
  category?: string
  skills?: string[]
}

/** Double-quote and escape a scalar for safe single-line YAML. */
function yamlQuote(s: string): string {
  return `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`
}

function render(p: PluginJson): string {
  const version = /^\d+\.\d+\.\d+$/.test(p.version ?? "") ? p.version : "1.0.0"
  const depth = (p.skills?.length ?? 0) <= 3 ? "deep" : "shallow"
  const purpose = (p.description ?? p.name).replace(/\s+/g, " ").trim()
  return `---
covenant_version: "1.0"
name: ${p.id}
version: "${version}"
stability: stable
domain:
  purpose: ${yamlQuote(purpose)}
  depth: ${depth}
---

# ${p.name}

This covenant is the public design contract for the \`${p.id}\` plugin.
It was scaffolded from \`plugin.json\` and carries the minimal valid surface.
Enrich it with \`interface.surface\`, \`contracts\`, and \`quality.fixtures\` as
the plugin's boundary stabilises (see \`docs/covenant.md\`).
`
}

function main(): void {
  const dirs = fs
    .readdirSync(PLUGINS_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)

  let created = 0
  let skipped = 0
  let failed = 0
  for (const id of dirs) {
    const manifestPath = path.join(PLUGINS_DIR, id, "plugin.json")
    if (!fs.existsSync(manifestPath)) continue
    const out = path.join(PLUGINS_DIR, id, "COVENANT.md")
    if (fs.existsSync(out) && !FORCE) {
      skipped++
      continue
    }
    try {
      const p = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as PluginJson
      // id from the directory name is the source of truth, overriding any id field in plugin.json
      fs.writeFileSync(out, render({ ...p, id }))
      created++
    } catch (e) {
      failed++
      console.error(`covenant-scaffold: failed ${id}: ${(e as Error).message}`)
    }
  }
  console.log(`covenant-scaffold: created ${created}, skipped ${skipped} (existing), failed ${failed}`)
}

main()
