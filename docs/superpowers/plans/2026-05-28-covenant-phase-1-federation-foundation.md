# Covenant Phase 1 — Federation Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every Modular9 plugin under `src/plugins/` publishes a validatable COVENANT.md, and CI + a pre-commit hook gate every contract on every change.

**Architecture:** Modular9 consumes `@covenant-md/core` (the canonical validator/test-runner/linter) without re-implementing it. Because the shipped `covenant` CLI's `validate` command is toothless (see Deviation 1), gating is done by thin in-repo `tsx` scripts that import the core library directly and own the exit code. Bulk authoring of 162 covenants is done by a scaffold script that maps existing `plugin.json` metadata into minimal-but-valid covenants; richer covenants accrete later. The runtime canvas is untouched — Phase 1 is governance only.

**Tech Stack:** TypeScript + `tsx` (ESM scripts, mirroring `scripts/build-logic-examples.ts`), `@covenant-md/core@^1.0.0`, `@covenant-md/cli@^1.0.0`, Vitest, Husky, GitHub Actions, pnpm@10.33.0.

---

## Deviations from the spec (evidence-backed, decided during planning)

These correct assumptions in `docs/superpowers/specs/2026-05-28-covenant-logic-stack-design.md`. Each is sourced from reading the published packages and the repo.

1. **`covenant validate` CLI does not gate.** `@covenant-md/cli@1.0.0` `src/cli.js:25-27` runs `validate(filePath)` and ignores the return value; `@covenant-md/core@1.0.0` `src/validator.js:16-92` returns `{valid, errors, warnings}` and never throws or calls `process.exit`. Therefore `covenant validate <file>` always exits 0. **Fix:** `scripts/covenant-validate.ts` imports `validateCovenant` from core and sets the exit code itself. The CLI is still used for `lint` (exits `code`) and `test` (exits 1 on failure), which work correctly. This deviation is recorded in the ADR (Task 12) and should be filed upstream.

2. **No pre-commit infrastructure exists.** No `.husky/`, no `husky` dependency. Phase 1 introduces Husky (Task 9), it does not "extend" an existing pipeline.

3. **No `.github/workflows/` directory exists.** Created in Task 8.

4. **`covenant generate` is interactive** (`@covenant-md/cli` depends on `inquirer`; `src/cli.js:114-125` calls an interactive `main()`). It cannot bulk-author 162 covenants non-interactively. **Fix:** `scripts/covenant-scaffold.ts` (Task 4) derives covenants from `plugin.json`. A `pnpm covenant:generate` passthrough is still provided (Task 10) for authoring a single new plugin interactively.

5. **`@covenant-md/core` ships no TypeScript declarations** (`package.json` has no `types`; source is plain `.js`). This is a Phase 2 concern (registry imports core into `src/**`). In Phase 1 only `scripts/**` import core, and `tsconfig.json` excludes `scripts/**`, so no ambient declaration is required yet.

6. **The fixture simulator is deterministic and headless.** `@covenant-md/core` `src/skill-runner.js` defaults to a simulator that synthesizes outputs from a type-default table (string→`""`, number→`1`, boolean→`true`) with no network or API key. So `covenant test` runs in CI and the test gate (A3) is demonstrable. Fixture `expect` values must match simulated output (Task 6).

---

## File structure

**Created:**
- `scripts/covenant-validate.ts` — gating validator (imports core), backs `pnpm covenant:validate`, CI, pre-commit.
- `scripts/covenant-scaffold.ts` — one-shot generator: `plugin.json` → minimal `COVENANT.md` ×162.
- `scripts/covenant-test.ts` — discovers fixture-bearing plugins, runs the `covenant test` CLI per plugin, aggregates exit codes.
- `src/plugins/<id>/COVENANT.md` — 162 generated files (Task 5) + 1 hand-enriched exemplar (Task 6).
- `src/__tests__/covenant/manifest-covenant-field.test.ts` — zod schema test.
- `src/__tests__/covenant/covenant-validate-script.test.ts` — validator-wrapper behavior test.
- `.github/workflows/covenant.yml` — CI gate.
- `.husky/pre-commit` — local gate.
- `docs/covenant.md` — author guide.
- `docs/adr/0001-covenant-md-adoption.md` — governance ADR.

**Modified:**
- `src/types/plugin.ts:104` — add `covenant: z.string().optional()` to `PluginManifestSchema`.
- `package.json` — `devDependencies` (+3), `scripts` (+covenant:* and +prepare).
- `README.md` — "Plugin contracts" section.
- `CHANGELOG.md` — Phase 1 entry.

---

## Task 1: Pin covenant-md dependencies

**Files:**
- Modify: `package.json` (devDependencies)

- [ ] **Step 1: Add the dependencies**

Run (does not auto-add to a specific block, so pin explicitly as devDeps):

```bash
cd /Users/rainierpotgieter/development/modular9
pnpm add -D @covenant-md/core@^1.0.0 @covenant-md/cli@^1.0.0
```

- [ ] **Step 2: Verify the CLI bin resolved and core imports**

Run:

```bash
node_modules/.bin/covenant --version
node -e "import('@covenant-md/core').then(m => console.log(Object.keys(m).join(',')))"
```

Expected:
- First command prints `1.0.0`.
- Second prints `validateCovenant,CovenantTestRunner,createSkillRunner,lintCovenant,printFindings,diffCovenants,printDiff,graphSkills`.

- [ ] **Step 3: Commit**

```bash
git add package.json pnpm-lock.yaml
git commit -m "build(covenant): pin @covenant-md/core and @covenant-md/cli devDeps"
git push
```

---

## Task 2: Add the optional `covenant` manifest field

**Files:**
- Test: `src/__tests__/covenant/manifest-covenant-field.test.ts`
- Modify: `src/types/plugin.ts:104` (inside `PluginManifestSchema`, beside `logic`)

- [ ] **Step 1: Write the failing test**

Create `src/__tests__/covenant/manifest-covenant-field.test.ts`:

```typescript
import { describe, it, expect } from "vitest"
import { PluginManifestSchema } from "@/types/plugin"

const base = {
  id: "demo",
  icon: "box",
  color: "#fff",
  name: "Demo",
  version: "1.0.0",
  description: "demo plugin",
  skills: [],
}

describe("PluginManifestSchema covenant field", () => {
  it("accepts a manifest with no covenant field", () => {
    const parsed = PluginManifestSchema.parse(base)
    expect(parsed.covenant).toBeUndefined()
  })

  it("accepts a relative covenant path string", () => {
    const parsed = PluginManifestSchema.parse({ ...base, covenant: "./COVENANT.md" })
    expect(parsed.covenant).toBe("./COVENANT.md")
  })

  it("rejects a non-string covenant value", () => {
    expect(() => PluginManifestSchema.parse({ ...base, covenant: 42 })).toThrow()
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm vitest run src/__tests__/covenant/manifest-covenant-field.test.ts`
Expected: FAIL — the second/third assertions fail because `covenant` is not yet in the schema (it is stripped, so `parsed.covenant` is `undefined` and the non-string case does not throw).

- [ ] **Step 3: Add the field**

In `src/types/plugin.ts`, inside `PluginManifestSchema`, immediately after the `logic` field (line 104) and before `logicSpec`:

```typescript
  // Logic-MD — optional relative path to LOGIC.md within the plugin directory
  logic: z.string().optional(),
  // Covenant — optional relative path to COVENANT.md within the plugin directory.
  // Defaults to ./COVENANT.md when omitted. CI-only in Phase 1; no runtime parse yet.
  covenant: z.string().optional(),
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm vitest run src/__tests__/covenant/manifest-covenant-field.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add src/types/plugin.ts src/__tests__/covenant/manifest-covenant-field.test.ts
git commit -m "feat(covenant): add optional covenant path to plugin manifest schema"
git push
```

---

## Task 3: Gating validator script (`scripts/covenant-validate.ts`)

This is the keystone deviation. It imports `validateCovenant` from core and owns the exit code. Supports two modes: no args → validate every `src/plugins/*/COVENANT.md`; explicit file args → validate just those (used by the pre-commit hook on staged files).

**Files:**
- Create: `scripts/covenant-validate.ts`
- Test: `src/__tests__/covenant/covenant-validate-script.test.ts`
- Modify: `package.json` (scripts: add `covenant:validate`)

- [ ] **Step 1: Write the script**

Create `scripts/covenant-validate.ts`:

```typescript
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
  const explicit = process.argv.slice(2).filter((a) => a.endsWith("COVENANT.md"))
  const targets = explicit.length > 0 ? explicit : discoverCovenants()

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
```

- [ ] **Step 2: Add the pnpm script**

In `package.json` `scripts`, add (after `build:logic-examples`):

```json
    "covenant:validate": "tsx scripts/covenant-validate.ts",
```

- [ ] **Step 3: Write the behavior test**

Create `src/__tests__/covenant/covenant-validate-script.test.ts`:

```typescript
import { describe, it, expect } from "vitest"
import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

const SCRIPT = path.resolve(process.cwd(), "scripts/covenant-validate.ts")

function runOn(file: string): { code: number; out: string } {
  try {
    const out = execFileSync("pnpm", ["tsx", SCRIPT, file], { encoding: "utf8" })
    return { code: 0, out }
  } catch (e) {
    const err = e as { status: number; stdout?: string; stderr?: string }
    return { code: err.status ?? 1, out: `${err.stdout ?? ""}${err.stderr ?? ""}` }
  }
}

const VALID = `---
covenant_version: "1.0"
name: tmp-valid
domain:
  purpose: a valid minimal covenant
---
`

const INVALID = `---
name: tmp-invalid
---
`

describe("covenant-validate.ts gating behavior", () => {
  it("exits 0 for a valid COVENANT.md", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cov-"))
    const f = path.join(dir, "COVENANT.md")
    fs.writeFileSync(f, VALID)
    expect(runOn(f).code).toBe(0)
  })

  it("exits 1 for a COVENANT.md missing covenant_version", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cov-"))
    const f = path.join(dir, "COVENANT.md")
    fs.writeFileSync(f, INVALID)
    const { code } = runOn(f)
    expect(code).toBe(1)
  })
})
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm vitest run src/__tests__/covenant/covenant-validate-script.test.ts`
Expected: PASS (2 tests). If the invalid case unexpectedly passes, read `node_modules/@covenant-md/core/src/validator.js` `validateRequiredFields` to confirm `covenant_version` is enforced, and adjust the INVALID fixture to omit a field that is actually required.

- [ ] **Step 5: Commit**

```bash
git add scripts/covenant-validate.ts package.json src/__tests__/covenant/covenant-validate-script.test.ts
git commit -m "feat(covenant): gating validate script that imports core (CLI validate is a no-op)"
git push
```

---

## Task 4: Scaffold script (`scripts/covenant-scaffold.ts`)

Generates a minimal-but-valid COVENANT.md from each plugin's `plugin.json`. Required fields only plus a derived `domain` block, so every output passes Task 3's validator without cross-referential risk (no `interface.surface`/`contracts` that could trip `validateInterfaceSurface`). Idempotent: skips existing files unless `--force`.

**Files:**
- Create: `scripts/covenant-scaffold.ts`
- Modify: `package.json` (scripts: add `covenant:scaffold`)

- [ ] **Step 1: Write the script**

Create `scripts/covenant-scaffold.ts`:

```typescript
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
version: ${version}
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
  for (const id of dirs) {
    const manifestPath = path.join(PLUGINS_DIR, id, "plugin.json")
    if (!fs.existsSync(manifestPath)) continue
    const out = path.join(PLUGINS_DIR, id, "COVENANT.md")
    if (fs.existsSync(out) && !FORCE) {
      skipped++
      continue
    }
    const p = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as PluginJson
    fs.writeFileSync(out, render({ ...p, id }))
    created++
  }
  console.log(`covenant-scaffold: created ${created}, skipped ${skipped} (existing)`)
}

main()
```

- [ ] **Step 2: Add the pnpm script**

In `package.json` `scripts`, add:

```json
    "covenant:scaffold": "tsx scripts/covenant-scaffold.ts",
```

- [ ] **Step 3: Commit the script only (generation happens in Task 5)**

```bash
git add scripts/covenant-scaffold.ts package.json
git commit -m "feat(covenant): scaffold script mapping plugin.json to minimal COVENANT.md"
git push
```

---

## Task 5: Generate and commit all 162 covenants

**Files:**
- Create: `src/plugins/*/COVENANT.md` (162 files via the script)

- [ ] **Step 1: Generate**

Run:

```bash
pnpm covenant:scaffold
```

Expected: `covenant-scaffold: created 162, skipped 0 (existing)`

- [ ] **Step 2: Validate all generated covenants (the real gate)**

Run:

```bash
pnpm covenant:validate
```

Expected: `covenant-validate: ✓ 162 COVENANT.md file(s) valid`
If any fail, read the printed errors, inspect the offending `plugin.json` (e.g. a description with characters that broke YAML), harden `yamlQuote`/`render` in `scripts/covenant-scaffold.ts`, re-run `pnpm covenant:scaffold --force`, re-validate.

- [ ] **Step 3: Spot-check one file**

Run: `cat src/plugins/accessibility-auditor/COVENANT.md`
Expected: valid frontmatter with `name: accessibility-auditor`, a `domain.purpose` echoing the plugin description, `depth: deep`.

- [ ] **Step 4: Commit the generated covenants**

```bash
git add src/plugins/*/COVENANT.md
git commit -m "feat(covenant): scaffold minimal COVENANT.md for all 162 plugins"
git push
```

---

## Task 6: Fixture exemplar to prove the test gate

Hand-enrich one plugin's covenant with an `interface.surface` operation, `contracts`, and a `quality.fixtures` entry whose `expect` matches the deterministic simulator output (string→`""`, number→`1`, boolean→`true`). This proves the `covenant test` path before CI relies on it.

**Files:**
- Modify: `src/plugins/data-analyst/COVENANT.md` (a `data` plugin with skills/SKILL.md present)

- [ ] **Step 1: Confirm the chosen plugin and its skills**

Run: `cat src/plugins/data-analyst/plugin.json` and `ls src/plugins/data-analyst/skills`
Expected: a `data` plugin; skills include `data-profiling`, `query-writing`, `visualization`. Pick `query-writing` as the covered operation.

- [ ] **Step 2: Replace its COVENANT.md with an enriched, fixture-bearing version**

Write `src/plugins/data-analyst/COVENANT.md`:

```yaml
---
covenant_version: "1.0"
name: data-analyst
version: 1.0.0
stability: stable
domain:
  purpose: "Profile data, write queries, and produce visualizations from tabular sources"
  depth: shallow
interface:
  entry_point: ./plugin.json
  surface:
    - name: query-writing
      description: "Generate a SQL query string from a natural-language request"
      accepts: [request]
      returns: [query]
contracts:
  inputs:
    request:
      type: string
      required: true
      description: "Natural-language description of the desired query"
  outputs:
    query:
      type: string
      description: "The generated SQL query string"
quality:
  fixtures:
    - id: minimal
      name: minimal happy path
      operation: query-writing
      input: { request: "count all rows" }
      expect: { query: "" }
---

# Data Analyst

Public design contract for the `data-analyst` plugin. The `minimal` fixture
asserts the simulator's deterministic default output (string→"") so the
contract is exercised headlessly in CI.
```

- [ ] **Step 3: Validate it**

Run: `pnpm covenant:validate src/plugins/data-analyst/COVENANT.md`
Expected: exit 0 (`✓ 1 COVENANT.md file(s) valid`).
If `validateInterfaceSurface` or `validateFixtures` errors, read the printed message and `node_modules/@covenant-md/core/src/validator.js` to align field names, then re-run.

- [ ] **Step 4: Run the fixture against the simulator via the working CLI**

Run: `node_modules/.bin/covenant test src/plugins/data-analyst`
Expected: `✅ All tests passed! (1/1 fixtures passed, 0 failed, 0 skipped)`
If it fails, the simulator output for `query` is not `""` — read `node_modules/@covenant-md/core/src/skill-runner.js` `TYPE_DEFAULTS`/`makeSimulator`, set `expect` to the actual default, re-run.

- [ ] **Step 5: Commit**

```bash
git add src/plugins/data-analyst/COVENANT.md
git commit -m "feat(covenant): enrich data-analyst covenant with a passing simulator fixture"
git push
```

---

## Task 7: Fixture-aggregating test script (`scripts/covenant-test.ts`)

Discovers plugins whose COVENANT.md declares fixtures, runs the (correctly-exiting) `covenant test` CLI per plugin, and aggregates exit codes into one gate.

**Files:**
- Create: `scripts/covenant-test.ts`
- Modify: `package.json` (scripts: add `covenant:test`)

- [ ] **Step 1: Write the script**

Create `scripts/covenant-test.ts`:

```typescript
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
```

- [ ] **Step 2: Add the pnpm script**

In `package.json` `scripts`, add:

```json
    "covenant:test": "tsx scripts/covenant-test.ts",
```

- [ ] **Step 3: Run it (data-analyst is the one fixture-bearing plugin)**

Run: `pnpm covenant:test`
Expected:
```
✓ src/plugins/data-analyst
covenant-test: ✓ 1 plugin(s) passed fixtures
```

- [ ] **Step 4: Prove the gate fails on a bad fixture (temporary)**

> **Failure lever (corrected during execution):** `covenant test` does NOT compare a fixture's `expect` output against the simulator result — `@covenant-md/core` `test.js:377` gates the comparison on an instance property `this.expect` that is never populated from per-fixture data, and `executeFixture` never destructures `expect`. A fixture passes/fails purely on `success === expectedPass`. The simulator always returns `success: true`, so the reliable way to force a failure is a fixture with `expect_failure: true` (expected outcome `fail`, actual `success: true` → fails). Mutating `expect` would NOT fail anything. Verified empirically.

Run:

```bash
# Temporarily add an expect_failure fixture the simulator will not satisfy
cp src/plugins/data-analyst/COVENANT.md /tmp/data-analyst-cov.bak
# Insert a second fixture with expect_failure: true under quality.fixtures
python3 - <<'PY'
import re, pathlib
p = pathlib.Path("src/plugins/data-analyst/COVENANT.md")
s = p.read_text()
inject = """    - id: forced-failure
      name: forced failure (expect_failure)
      operation: query-writing
      input: { request: "anything" }
      expect_failure: true
"""
# append after the existing minimal fixture block (before the closing --- of frontmatter)
s = s.replace("---\n\n# Data Analyst", inject + "---\n\n# Data Analyst", 1)
p.write_text(s)
PY
pnpm covenant:test; echo "exit=$?"
# Restore
cp /tmp/data-analyst-cov.bak src/plugins/data-analyst/COVENANT.md
```

Expected: the run prints `✗ src/plugins/data-analyst` and `exit=1` (the `forced-failure` fixture reports `Execution failed: success=true`), then the file is restored. Confirm `git status` shows no change to the covenant after restore.

- [ ] **Step 5: Commit**

```bash
git add scripts/covenant-test.ts package.json
git commit -m "feat(covenant): fixture-aggregating test gate over plugins that declare fixtures"
git push
```

---

## Task 8: CI workflow (`.github/workflows/covenant.yml`)

Three steps: validate (gate), lint (advisory, never blocks in Phase 1), test (gate).

**Files:**
- Create: `.github/workflows/covenant.yml`

- [ ] **Step 1: Write the workflow**

Create `.github/workflows/covenant.yml`:

```yaml
name: covenant

on:
  pull_request:
  push:
    branches: [main]

jobs:
  covenant:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - uses: pnpm/action-setup@v4
        with:
          version: 10.33.0

      - uses: actions/setup-node@v4
        with:
          node-version: 24
          cache: pnpm

      - run: pnpm install --frozen-lockfile

      - name: Validate covenants (gate)
        run: pnpm covenant:validate

      - name: Lint covenants (advisory)
        run: |
          for dir in src/plugins/*/; do
            if [ -f "$dir/COVENANT.md" ]; then
              node_modules/.bin/covenant lint "$dir" || true
            fi
          done

      - name: Run covenant fixtures (gate)
        run: pnpm covenant:test
```

- [ ] **Step 2: Lint the YAML locally**

Run: `node -e "const y=require('fs').readFileSync('.github/workflows/covenant.yml','utf8'); require('@covenant-md/cli/package.json'); console.log(y.includes('covenant:validate') && y.includes('covenant:test') ? 'ok' : 'missing steps')"`
Expected: `ok` (basic presence check; full YAML validity is confirmed by the workflow running in Task 13).

- [ ] **Step 3: Commit**

```bash
git add .github/workflows/covenant.yml
git commit -m "ci(covenant): validate + lint(advisory) + fixtures on every PR"
git push
```

---

## Task 9: Pre-commit hook via Husky

No pre-commit infra exists; introduce Husky and gate staged COVENANT.md files locally.

**Files:**
- Create: `.husky/pre-commit`
- Modify: `package.json` (devDependencies: husky; scripts: prepare)

- [ ] **Step 1: Install and initialize Husky**

Run:

```bash
pnpm add -D husky
pnpm exec husky init
```

Expected: creates `.husky/pre-commit` (default content `pnpm test`) and adds `"prepare": "husky"` to `package.json` scripts.

- [ ] **Step 2: Replace the hook body**

Overwrite `.husky/pre-commit` with:

```sh
staged=$(git diff --cached --name-only --diff-filter=ACM | grep 'COVENANT\.md$' || true)
if [ -n "$staged" ]; then
  echo "covenant pre-commit: validating staged COVENANT.md files"
  pnpm tsx scripts/covenant-validate.ts $staged
fi
```

- [ ] **Step 3: Verify the hook rejects a bad covenant**

Run:

```bash
cp src/plugins/data-analyst/COVENANT.md /tmp/cov-backup.md
printf -- '---\nname: broken\n---\n' > src/plugins/data-analyst/COVENANT.md
git add src/plugins/data-analyst/COVENANT.md
git commit -m "test: should be blocked"; echo "commit-exit=$?"
# Restore
cp /tmp/cov-backup.md src/plugins/data-analyst/COVENANT.md
git add src/plugins/data-analyst/COVENANT.md
```

Expected: the commit is **blocked** (`commit-exit` non-zero) with the validator printing the missing-`covenant_version` error; the file is then restored. Confirm `git status` shows no staged covenant change.

- [ ] **Step 4: Commit the hook**

```bash
git add .husky/pre-commit package.json pnpm-lock.yaml
git commit -m "build(covenant): husky pre-commit validates staged COVENANT.md"
git push
```

---

## Task 10: Author-guide doc + `covenant:generate`/`covenant:lint` passthroughs

**Files:**
- Create: `docs/covenant.md`
- Modify: `package.json` (scripts: add `covenant:generate`, `covenant:lint`)

- [ ] **Step 1: Add the passthrough scripts**

In `package.json` `scripts`, add:

```json
    "covenant:generate": "covenant generate",
    "covenant:lint": "covenant lint",
```

(`covenant:generate` is the interactive single-plugin authoring path; `covenant:lint <dir>` runs heuristics on one plugin.)

- [ ] **Step 2: Write the author guide**

Create `docs/covenant.md`:

```markdown
# Plugin Contracts (COVENANT.md)

Every plugin in `src/plugins/` carries a `COVENANT.md`: its public design
contract. Where `plugin.json` is the runtime loader contract and `LOGIC.md`
describes reasoning flow, the covenant declares the *boundary*: operations,
typed I/O, invariants, dependencies, and fixtures. It is validated in CI and
by a pre-commit hook.

## Why covenants exist

Callers, sibling plugins, and agents need a contract they can depend on. Without
one, interface drift is discovered at runtime. The covenant makes the contract
declared, parseable, versioned, and gated. We consume `@covenant-md/core` as the
canonical validator/linter/test-runner; we do not re-implement it.

## Authoring a minimal COVENANT.md

Required: `covenant_version` and `name`. Recommended minimum (what the scaffold
emits): `version`, `stability`, `domain.purpose`, `domain.depth`.

\`\`\`yaml
---
covenant_version: "1.0"
name: my-plugin
version: 1.0.0
stability: stable          # stable | experimental | deprecated
domain:
  purpose: "one-line problem statement"
  depth: deep              # deep (≤3 ops) | shallow (≥2 ops)
---
\`\`\`

New plugins: run `pnpm covenant:generate` for the interactive blueprint, or copy
the skeleton above. Bulk (re)generation from `plugin.json` metadata:
`pnpm covenant:scaffold` (use `--force` to overwrite).

## Recommended fields per category

Plugins with typed I/O (data, integrations, knowledge-work, content,
code-quality) should add `interface.surface`, `contracts.inputs/outputs`, and at
least one `quality.fixtures` entry. See `src/plugins/data-analyst/COVENANT.md`
for a worked example whose fixture asserts the deterministic simulator output.

## Local validation workflow

- `pnpm covenant:validate` — validates every covenant; exit 1 on any failure.
- `pnpm covenant:validate src/plugins/<id>/COVENANT.md` — validate one file.
- `pnpm covenant:test` — runs fixtures for every plugin that declares them.
- `pnpm covenant:lint src/plugins/<id>` — design-quality heuristics (advisory).
- A pre-commit hook validates any staged `COVENANT.md` automatically.

> Note: the upstream `covenant validate` CLI command does not set a failure exit
> code (it ignores the validator result). Always use `pnpm covenant:validate`,
> which imports the core validator and gates correctly. Tracked in
> `docs/adr/0001-covenant-md-adoption.md`.

## Fixtures and the simulator

Fixtures run against a deterministic simulator by default (no network, no API
key): string→`""`, number→`1`, boolean→`true`. Declare a fixture's expected
output in `expect` for documentation and forward-compatibility, and set
`expect_failure: true` for fixtures whose operation is expected to fail.

> Note: the upstream `@covenant-md/core@1.0.0` test runner does not currently
> compare `expect` against the simulator output (`test.js:377` gates on an
> unset instance property). Today `covenant test` verifies that the covenant
> parses, the skill runner constructs, and each fixture's run outcome matches
> `expect_failure`. Keep `expect` accurate anyway — it is the contract intent
> and will be enforced once the runner is fixed. Tracked in ADR 0001.

The `process` runner strategy (spawning a real command) is opt-in via a
top-level `runner` block; not used in Phase 1.

## Dependency declaration

Declare cross-skill dependencies under `dependencies.skills[]` with a `covenant`
path to the peer. The dependency-graph view (a later phase) consumes these.

## Lint heuristics

`covenant lint` emits five design heuristics (advisory in CI today). Address
them where they apply; they become enforcing in a later phase.

## Anti-patterns

- Deep modules with too many operations (prefer `depth: shallow` then).
- `stability: experimental` paired with breaking-change rules implying stability.
- Undeclared side effects or dependencies.
```

- [ ] **Step 3: Validate the doc references resolve**

Run: `grep -q "covenant:validate" docs/covenant.md && test -f src/plugins/data-analyst/COVENANT.md && echo ok`
Expected: `ok`

- [ ] **Step 4: Commit**

```bash
git add docs/covenant.md package.json
git commit -m "docs(covenant): author guide + covenant:generate/lint passthroughs"
git push
```

---

## Task 11: Governance ADR

**Files:**
- Create: `docs/adr/0001-covenant-md-adoption.md`

- [ ] **Step 1: Write the ADR**

Create `docs/adr/0001-covenant-md-adoption.md`:

```markdown
# ADR 0001: Adopt COVENANT.md as the plugin design contract

- Status: Accepted
- Date: 2026-05-28
- Deciders: Rainier (Geez), Claude (Opus 4.8)

## Context

Modular9 ships 162 filesystem plugins validated by an in-house Zod schema. Each
plugin has an informal contract (`plugin.json`, `SKILL.md`, optional `LOGIC.md`)
but no enforceable, versioned design contract callers and agents can depend on.
`@covenant-md/core@1.0.0` (sibling to `@logic-md/core`, same author) provides a
validator, test runner, linter, differ, and dependency grapher for exactly this.

## Decision

Adopt COVENANT.md as the public design contract for every plugin, consuming
`@covenant-md/core` and `@covenant-md/cli` as-is. Phase 1 is governance-only:
publish a covenant per plugin, gate validation and fixtures in CI and pre-commit,
keep lint advisory. The runtime canvas is untouched until Phase 2.

## Alternatives considered

1. **Re-implement a contract validator in Modular9.** Rejected: duplicates a
   tested, versioned upstream; ongoing maintenance cost; divergence risk.
2. **Status quo (Zod-only).** Rejected: no public per-skill contract; drift
   surfaces at runtime.
3. **Adopt covenant-md (chosen).** Wrap, do not rebuild.

## Versioning

Pin `@covenant-md/core` and `@covenant-md/cli` to `^1.0.0`. Minor/major bumps
require a deliberate PR with a verification block. COVENANT.md `covenant_version`
tracks the spec major (`1.0`).

## Known upstream issues (worked around)

1. **`covenant validate` never gates.** `@covenant-md/cli@1.0.0`'s
   `covenant validate <file>` ignores the validator's return value and always
   exits 0 (`src/cli.js:25-27`; `@covenant-md/core` `src/validator.js` returns
   `{valid, errors}` and never throws/exits). Our gate is
   `scripts/covenant-validate.ts`, which imports `validateCovenant` directly and
   owns the exit code. `lint` and `test` CLI commands exit correctly and are
   used as shipped.
2. **Fixture `expect` output is never compared.** `@covenant-md/core`
   `src/test.js:377` gates output validation on `this.expect` (an instance
   property never populated from per-fixture data); `executeFixture` does not
   destructure `expect`. So `covenant test` checks only `success === expectedPass`,
   not output equality. A fixture's `expect` block documents intent and is
   forward-compatible with a fixed runner, but today the gate verifies that the
   covenant parses, the skill runner constructs, and each fixture's run outcome
   matches `expect_failure`. The reliable failure lever is `expect_failure: true`
   (the deterministic simulator always returns `success: true`).

File both upstream; revisit the validate wrapper if a fixed CLI ships.

## Migration path

Phase 1: optional + advisory (covenants scaffolded from `plugin.json`).
Phase 2: covenant surfaced on Specialist nodes; lint becomes enforcing.
Phase 3: dependency-graph view consuming `dependencies.skills[]`.
```

- [ ] **Step 2: Commit**

```bash
git add docs/adr/0001-covenant-md-adoption.md
git commit -m "docs(adr): 0001 covenant-md adoption + validate-CLI workaround"
git push
```

---

## Task 12: README pointer + CHANGELOG entry

**Files:**
- Modify: `README.md`
- Modify: `CHANGELOG.md`

- [ ] **Step 1: Add a README section**

Read `README.md` first, then add a "Plugin contracts" section (placement: after the existing plugin-system description; if none, near the top of the features/architecture area):

```markdown
## Plugin contracts

Every plugin in `src/plugins/` publishes a `COVENANT.md` — its public design
contract (operations, typed I/O, invariants, dependencies, fixtures). Validation
and fixtures are gated in CI and pre-commit. See
[docs/covenant.md](docs/covenant.md) for the author guide and
[docs/adr/0001-covenant-md-adoption.md](docs/adr/0001-covenant-md-adoption.md)
for the decision record.
```

- [ ] **Step 2: Add a CHANGELOG entry**

Read `CHANGELOG.md` first to match its format, then add an entry dated 2026-05-28 under the appropriate heading:

```markdown
### Added
- Covenant Phase 1 (federation foundation): COVENANT.md design contract beside
  all 162 plugins, gating CI workflow (`.github/workflows/covenant.yml`),
  pre-commit validation, scaffold/validate/test scripts, author guide
  (`docs/covenant.md`), and ADR 0001. Optional `covenant` field on the plugin
  manifest. Lint is advisory in this phase.
```

- [ ] **Step 3: Commit**

```bash
git add README.md CHANGELOG.md
git commit -m "docs(covenant): README plugin-contracts section + CHANGELOG Phase 1 entry"
git push
```

---

## Task 13: Full verification (do NOT declare PASS on green unit tests alone)

Per `feedback_verify_before_pass.md` and `CLAUDE.md`'s Verification Protocol. Record the exact commands and outputs in a SUMMARY.md verification block.

- [ ] **Step 1: Local full gate**

Run:

```bash
pnpm covenant:validate
pnpm covenant:test
pnpm vitest run src/__tests__/covenant/
pnpm lint
pnpm build
```

Expected: validate ✓162; test ✓1; covenant vitest suite green; `pnpm lint` no new errors vs the pre-Phase-1 baseline; `pnpm build` green. (`pnpm build` runs the `prebuild` logic-examples step too — confirm it is unaffected.)

- [ ] **Step 2: Confirm the CI workflow runs green on the pushed branch**

Run: `gh run list --workflow=covenant.yml --limit 3` and `gh run watch <latest-run-id>`
Expected: the `covenant` job passes (validate ✓, lint advisory step completes, test ✓).

- [ ] **Step 3: Demo PR — invalid covenant must fail CI (proves A2)**

Run:

```bash
git checkout -b demo/covenant-invalid
# Remove the required name: field from one covenant
perl -0pi -e 's/^name: code-review\n//m' src/plugins/code-review/COVENANT.md
git add src/plugins/code-review/COVENANT.md
git commit -m "demo: invalid covenant (expect CI fail)"   # pre-commit will block; use --no-verify to reach CI
git commit --no-verify -m "demo: invalid covenant (expect CI fail)"
git push -u origin demo/covenant-invalid
gh pr create --fill
```

Expected: the `covenant` workflow on the PR **fails** at the validate step with a missing-`name` error. Record the run URL. Then close the PR and delete the branch:

```bash
gh pr close demo/covenant-invalid --delete-branch
git checkout main
```

- [ ] **Step 4: Demo PR — failing fixture must fail CI (proves A3)**

Run:

```bash
git checkout -b demo/covenant-bad-fixture
# Add a fixture with expect_failure: true (the real failure lever — see Task 7 Step 4).
python3 - <<'PY'
import pathlib
p = pathlib.Path("src/plugins/data-analyst/COVENANT.md")
s = p.read_text()
inject = """    - id: forced-failure
      name: forced failure (expect_failure)
      operation: query-writing
      input: { request: "anything" }
      expect_failure: true
"""
s = s.replace("---\n\n# Data Analyst", inject + "---\n\n# Data Analyst", 1)
p.write_text(s)
PY
git add src/plugins/data-analyst/COVENANT.md
git commit --no-verify -m "demo: failing fixture (expect CI fail)"
git push -u origin demo/covenant-bad-fixture
gh pr create --fill
```

Expected: the workflow **fails** at the `Run covenant fixtures (gate)` step. Record the URL, then:

```bash
gh pr close demo/covenant-bad-fixture --delete-branch
git checkout main
```

- [ ] **Step 5: Write the verification block**

Append a verification section to the phase SUMMARY (or this plan's companion summary) listing each command above, its exit code, and the two demo-PR run URLs. Map each acceptance criterion (A1–A8) to its evidence.

---

## Acceptance criteria → task map (self-review)

- **A1** `pnpm covenant:validate` validates every covenant, exit 0 → Task 3, Task 5 Step 2, Task 13 Step 1.
- **A2** New workflow runs on PRs; invalid covenant fails → Task 8, Task 13 Step 3.
- **A3** Failing fixture fails the CI test step → Task 6, Task 7, Task 13 Step 4.
- **A4** 100% of plugins have a covenant with the two required fields + non-empty `domain.purpose` → Task 4, Task 5.
- **A5** Pre-commit hook rejects a malformed covenant locally → Task 9 Step 3.
- **A6** `docs/covenant.md` published, README links it; ADR committed → Task 10, Task 11, Task 12.
- **A7** CHANGELOG records the ship → Task 12.
- **A8** `pnpm build` / `pnpm test` / `pnpm lint` green → Task 13 Step 1.

## Notes carried to later phases

- `@covenant-md/core` ships no TypeScript types. Phase 2 (registry imports core into `src/**`) must add an ambient `declare module "@covenant-md/core"` shim or local `.d.ts`.
- The `covenant validate` CLI bug should be filed upstream; if a fixed CLI ships, the wrapper in Task 3 can be reconsidered (but the in-process import is faster than 162 spawns regardless).
- Lint stays advisory in Phase 1 by design; Phase 2 flips it to enforcing.
```

