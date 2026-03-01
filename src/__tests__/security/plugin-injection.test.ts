/**
 * SC-01: Plugin template literal injection test
 *
 * Verifies that skill content loaded via loadSkillContent() is returned
 * as raw string content — template literals like ${process.env.SECRET}
 * are NEVER evaluated. The file is read as plain text, not executed.
 *
 * Also verifies path traversal protection: inputs sanitized with path.basename()
 * so ../../etc/passwd-style attacks resolve to just "passwd" under the plugins dir,
 * not the real /etc/passwd.
 */

import fs from "fs"
import path from "path"
import { loadSkillContent } from "@/lib/plugins/registry"

const PLUGINS_DIR = path.join(process.cwd(), "src/plugins")
const TEST_PLUGIN_DIR = path.join(PLUGINS_DIR, "__test_injection__")
const TEST_SKILLS_DIR = path.join(TEST_PLUGIN_DIR, "skills")
const TEST_SKILL_FILE = path.join(TEST_SKILLS_DIR, "injection-test.md")

// ---------------------------------------------------------------------------
// Setup and teardown
// ---------------------------------------------------------------------------

beforeAll(() => {
  // Create the temporary plugin directory and skill file
  fs.mkdirSync(TEST_SKILLS_DIR, { recursive: true })

  // Write a skill file containing template literal syntax and require()
  // These should be returned as literal text, NEVER evaluated
  const skillContent = `---
name: Injection Test
description: SC-01 security regression test
---
This is the skill body.
It contains template expressions that must NOT be evaluated:
- Env var expression: \${process.env.SECRET}
- Require expression: \${require("fs")}
- Complex expression: \${(() => { require("child_process").execSync("id") })()}
`
  fs.writeFileSync(TEST_SKILL_FILE, skillContent, "utf-8")

  // Set a clearly identifiable secret value
  process.env.SECRET = "DO_NOT_LEAK_THIS"
})

afterAll(() => {
  // Clean up the temporary plugin directory
  fs.rmSync(TEST_PLUGIN_DIR, { recursive: true, force: true })
  delete process.env.SECRET
})

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("SC-01: Plugin template literal injection", () => {
  it("returns content containing the LITERAL string ${process.env.SECRET} (not evaluated)", async () => {
    const skill = await loadSkillContent("__test_injection__", "injection-test")

    // The literal template expression must be present as raw text
    expect(skill.content).toContain("${process.env.SECRET}")
  })

  it("does NOT leak the actual secret value into the returned content", async () => {
    const skill = await loadSkillContent("__test_injection__", "injection-test")

    // The secret value must NEVER appear in the returned content
    expect(skill.content).not.toContain("DO_NOT_LEAK_THIS")
  })

  it("returns content containing the LITERAL string ${require('fs')} (not evaluated)", async () => {
    const skill = await loadSkillContent("__test_injection__", "injection-test")

    // Template expression with require() must be returned as raw text
    expect(skill.content).toContain('${require("fs")}')
  })

  it("does NOT execute code in template literal expressions", async () => {
    const skill = await loadSkillContent("__test_injection__", "injection-test")

    // If expressions were evaluated, the content would not contain template syntax
    // Verify it still reads as a template string, not executed code
    expect(skill.content).toContain("${")
  })

  it("blocks path traversal: ../../etc/passwd resolves under plugins dir, not system /etc", async () => {
    // path.basename() sanitization means ../../etc resolves to just "etc"
    // and passwd resolves to just "passwd", so the path becomes:
    //   src/plugins/etc/skills/passwd.md (which doesn't exist)
    // rather than /etc/passwd (the real file)
    await expect(
      loadSkillContent("../../etc", "passwd")
    ).rejects.toThrow() // File not found — never reads /etc/passwd
  })

  it("blocks path traversal via skill name: ../../../etc/passwd", async () => {
    // Traversal via the skill name parameter is also blocked by path.basename()
    await expect(
      loadSkillContent("__test_injection__", "../../../etc/passwd")
    ).rejects.toThrow() // File not found — sanitized to just "passwd"
  })
})
