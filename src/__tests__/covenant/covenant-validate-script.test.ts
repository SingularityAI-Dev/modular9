import { describe, it, expect, afterEach } from "vitest"
import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

const SCRIPT = path.resolve(process.cwd(), "scripts/covenant-validate.ts")
// Spawn the workspace-local tsx binary directly: bare "pnpm" is not on the
// PATH in every non-interactive shell (host-dependent false failure).
const TSX_BIN = path.resolve(
  process.cwd(),
  "node_modules/.bin",
  process.platform === "win32" ? "tsx.cmd" : "tsx",
)

function runOn(file: string): { code: number; out: string } {
  try {
    const out = execFileSync(TSX_BIN, [SCRIPT, file], { encoding: "utf8" })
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
  const tempDirs: string[] = []

  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })

  it("exits 0 for a valid COVENANT.md", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cov-"))
    tempDirs.push(dir)
    const f = path.join(dir, "COVENANT.md")
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- temp path from mkdtempSync, test-controlled, not user input
    fs.writeFileSync(f, VALID)
    expect(runOn(f).code).toBe(0)
  })

  it("exits 1 for a COVENANT.md missing covenant_version", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cov-"))
    tempDirs.push(dir)
    const f = path.join(dir, "COVENANT.md")
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- temp path from mkdtempSync, test-controlled, not user input
    fs.writeFileSync(f, INVALID)
    const { code } = runOn(f)
    expect(code).toBe(1)
  })
})
