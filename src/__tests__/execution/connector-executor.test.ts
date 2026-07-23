/**
 * Connector executor security hardening (Brief 003).
 *
 * First real test of connector-executor.ts (previously untested). It guards two
 * fixes, both driven through the exported executeConnector dispatcher:
 *   1. NotebookLM: argv execFile replaces the old /bin/sh -c string, so a
 *      malicious notebook_id is rejected before any spawn and free-text params
 *      reach the child as inert argv elements.
 *   2. Claude Code: the child env is an allow-list (server secrets withheld),
 *      --permission-mode is allow-listed, and --add-dir is root-constrained.
 *
 * child_process is mocked for the whole module. execFile/exec are callback-style
 * (promisify wraps them, so the callback must receive a SINGLE { stdout, stderr }
 * object). execSync is stubbed to "" because the module runs `which claude` at
 * import time; unstubbed, importing this module would spawn a real shell.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"

// vi.hoisted so the mock fns exist before the vi.mock factory (which vitest
// hoists above the imports) runs.
const mocks = vi.hoisted(() => {
  // Callback-style: promisify(fn) resolves to the value passed as the callback's
  // second argument. It MUST be one { stdout, stderr } object; cb(null, out, err)
  // would destructure to undefined and mockResolvedValue never fires the callback.
  const makeCliMock = () =>
    vi.fn((...callArgs: unknown[]) => {
      const cb = callArgs[callArgs.length - 1]
      if (typeof cb === "function") {
        ;(cb as (e: unknown, r: unknown) => void)(null, { stdout: "{}", stderr: "" })
      }
    })
  return {
    execFile: makeCliMock(),
    exec: makeCliMock(),
    // "" makes CLAUDE_CLI_PATH resolve to null cleanly at module load.
    execSync: vi.fn(() => ""),
  }
})

vi.mock("child_process", () => ({
  execFile: mocks.execFile,
  exec: mocks.exec,
  execSync: mocks.execSync,
  default: { execFile: mocks.execFile, exec: mocks.exec, execSync: mocks.execSync },
}))

// Imported AFTER the mock so both the module-load execSync and the executors'
// `await import('child_process')` resolve to the mock.
import { executeConnector, mergedSignal } from "@/lib/execution/connector-executor"

// ---------------------------------------------------------------------------
// Env save/restore, repo house style (no vi.stubEnv)
// ---------------------------------------------------------------------------
const ORIGINAL_ENV = { ...process.env }

beforeEach(() => {
  mocks.execFile.mockClear()
  mocks.exec.mockClear()
  mocks.execSync.mockClear()
})

afterEach(() => {
  // Drop any key a test added, then restore the original snapshot values.
  for (const key of Object.keys(process.env)) {
    if (!(key in ORIGINAL_ENV)) delete process.env[key]
  }
  Object.assign(process.env, ORIGINAL_ENV)
})

// Convenience drivers through the real dispatcher.
const nb = (action: string, params: Record<string, string> = {}, upstream = "") =>
  executeConnector("notebooklm", { action, auth: {}, params }, upstream)

const claude = (
  auth: Record<string, string> = {},
  params: Record<string, string> = {},
  upstream = "do a thing"
) => executeConnector("claude-code", { action: "prompt", auth, params }, upstream)

// ---------------------------------------------------------------------------
// NotebookLM: injection rejected before spawn
// ---------------------------------------------------------------------------
describe("NotebookLM notebook_id validation", () => {
  const payloads = ["a`touch /tmp/pwned`", "a; id", "$(id)", "-h", "--help"]

  for (const payload of payloads) {
    it(`rejects ${JSON.stringify(payload)} as notebook_id with no spawn`, async () => {
      const res = await nb("ask", { notebook_id: payload }, "hello")
      expect(res.success).toBe(false)
      expect(res.raw).toMatch(/invalid notebook_id/i)
      // The bad value is never echoed back into raw (no log injection).
      expect(res.raw).not.toContain(payload)
      expect(mocks.execFile).not.toHaveBeenCalled()
      expect(mocks.exec).not.toHaveBeenCalled()
    })
  }
})

// ---------------------------------------------------------------------------
// NotebookLM: argv semantics, no shell string anywhere
// ---------------------------------------------------------------------------
describe("NotebookLM argv execFile", () => {
  it("runs add_source as exactly two argv calls: use then source add", async () => {
    const res = await nb("add_source", {
      notebook_id: "nb123",
      source_url: "https://example.com/doc",
    })
    expect(res.success).toBe(true)
    expect(mocks.execFile).toHaveBeenCalledTimes(2)
    // Every call spawns 'notebooklm' with an array argv (never a shell string).
    for (const call of mocks.execFile.mock.calls) {
      expect(call[0]).toBe("notebooklm")
      expect(Array.isArray(call[1])).toBe(true)
    }
    expect(mocks.execFile.mock.calls[0][1]).toEqual(["use", "nb123"])
    expect(mocks.execFile.mock.calls[1][1]).toEqual(["source", "add", "https://example.com/doc"])
    // The old shell path (exec) is gone.
    expect(mocks.exec).not.toHaveBeenCalled()
  })

  it("passes a malicious free-text question through as one verbatim argv element", async () => {
    const payload = "$(id) && rm -rf /"
    await nb("ask", { notebook_id: "nb1" }, payload)
    expect(mocks.execFile).toHaveBeenCalledTimes(2)
    // Second call is the action; the payload is a single inert argv element.
    expect(mocks.execFile.mock.calls[1][1]).toEqual(["ask", payload])
  })

  it("gates generate_video style to the allow-list", async () => {
    const bad = await nb("generate_video", { notebook_id: "nb1", style: "malicious" })
    expect(bad.success).toBe(false)
    expect(bad.raw).toMatch(/invalid style/i)
    expect(mocks.execFile).not.toHaveBeenCalled()

    const good = await nb("generate_video", { notebook_id: "nb1", style: "cinematic" })
    expect(good.success).toBe(true)
    expect(mocks.execFile.mock.calls[1][1]).toEqual([
      "generate",
      "video",
      "--style",
      "cinematic",
      "--wait",
    ])
  })
})

// ---------------------------------------------------------------------------
// Claude Code: env allow-list
// ---------------------------------------------------------------------------
describe("Claude Code child env allow-list", () => {
  it("omits server secrets but keeps PATH and ANTHROPIC_API_KEY", async () => {
    process.env.FAKE_SECRET = "xxx-should-not-leak"
    process.env.ANTHROPIC_API_KEY = "sk-ant-test"
    process.env.PATH = process.env.PATH || "/usr/bin"

    const res = await claude()
    expect(res.success).toBe(true)
    expect(mocks.execFile).toHaveBeenCalledTimes(1)

    const opts = mocks.execFile.mock.calls[0][2] as { env: Record<string, string> }
    expect(opts.env.FAKE_SECRET).toBeUndefined()
    expect(opts.env.PATH).toBeDefined()
    expect(opts.env.ANTHROPIC_API_KEY).toBe("sk-ant-test")
  })
})

// ---------------------------------------------------------------------------
// Claude Code: permission_mode allow-list
// ---------------------------------------------------------------------------
describe("Claude Code permission_mode allow-list", () => {
  it("rejects bypassPermissions with no spawn", async () => {
    const res = await claude({ permission_mode: "bypassPermissions" })
    expect(res.success).toBe(false)
    expect(res.raw).toMatch(/permission_mode 'bypassPermissions' is not allowed/)
    expect(mocks.execFile).not.toHaveBeenCalled()
  })

  it("forwards plan as an argv flag", async () => {
    await claude({ permission_mode: "plan" })
    expect(mocks.execFile).toHaveBeenCalledTimes(1)
    const argv = mocks.execFile.mock.calls[0][1] as string[]
    const idx = argv.indexOf("--permission-mode")
    expect(idx).toBeGreaterThanOrEqual(0)
    expect(argv[idx + 1]).toBe("plan")
  })
})

// ---------------------------------------------------------------------------
// Claude Code: add_dir root restriction
// ---------------------------------------------------------------------------
describe("Claude Code add_dir root restriction", () => {
  it("drops --add-dir when CLAUDE_CODE_WORKSPACE_ROOT is unset", async () => {
    delete process.env.CLAUDE_CODE_WORKSPACE_ROOT
    await claude({}, { add_dir: "/etc" })
    expect(mocks.execFile).toHaveBeenCalledTimes(1)
    const argv = mocks.execFile.mock.calls[0][1] as string[]
    expect(argv).not.toContain("--add-dir")
  })

  it("rejects an add_dir outside the configured root", async () => {
    process.env.CLAUDE_CODE_WORKSPACE_ROOT = "/workspace"
    const res = await claude({}, { add_dir: "/etc" })
    expect(res.success).toBe(false)
    expect(res.raw).toMatch(/add_dir outside allowed workspace root/)
    expect(mocks.execFile).not.toHaveBeenCalled()
  })

  it("forwards an add_dir inside the configured root", async () => {
    process.env.CLAUDE_CODE_WORKSPACE_ROOT = "/workspace"
    await claude({}, { add_dir: "/workspace/project" })
    expect(mocks.execFile).toHaveBeenCalledTimes(1)
    const argv = mocks.execFile.mock.calls[0][1] as string[]
    const idx = argv.indexOf("--add-dir")
    expect(idx).toBeGreaterThanOrEqual(0)
    expect(argv[idx + 1]).toBe("/workspace/project")
  })

  it("normalizes a trailing slash on the configured root", async () => {
    process.env.CLAUDE_CODE_WORKSPACE_ROOT = "/workspace/"
    await claude({}, { add_dir: "/workspace/project" })
    expect(mocks.execFile).toHaveBeenCalledTimes(1)
    const argv = mocks.execFile.mock.calls[0][1] as string[]
    const idx = argv.indexOf("--add-dir")
    expect(idx).toBeGreaterThanOrEqual(0)
    expect(argv[idx + 1]).toBe("/workspace/project")
  })
})

// ---------------------------------------------------------------------------
// Claude Code: signal + timeout unit (Phase 3)
// ---------------------------------------------------------------------------
describe("Claude Code signal and timeout forwarding", () => {
  it("passes the abort signal and a millisecond timeout to execFile", async () => {
    const controller = new AbortController()
    await executeConnector(
      "claude-code",
      { action: "prompt", auth: {}, params: {} },
      "do a thing",
      controller.signal,
      30_000
    )
    expect(mocks.execFile).toHaveBeenCalledTimes(1)
    const opts = mocks.execFile.mock.calls[0][2] as { timeout: number; signal?: AbortSignal }
    // Dispatcher timeout is ALREADY in ms; the old code multiplied by 1000 (8h20m)
    expect(opts.timeout).toBe(30_000)
    expect(opts.signal).toBe(controller.signal)
  })

  it("surfaces the abort reason when the run-level signal cancelled the call", async () => {
    const controller = new AbortController()
    controller.abort(new Error("Execution cancelled by user"))
    mocks.execFile.mockImplementationOnce((...callArgs: unknown[]) => {
      const cb = callArgs[callArgs.length - 1]
      if (typeof cb === "function") {
        ;(cb as (e: unknown, r: unknown) => void)(
          Object.assign(new Error("The operation was aborted"), { code: "ABORT_ERR" }),
          { stdout: "", stderr: "" }
        )
      }
    })
    const res = await executeConnector(
      "claude-code",
      { action: "prompt", auth: {}, params: {} },
      "do a thing",
      controller.signal,
      30_000
    )
    expect(res.success).toBe(false)
    expect(res.raw).toContain("cancelled by user")
  })
})

// ---------------------------------------------------------------------------
// mergedSignal: reason propagation + listener/timer cleanup (Phase 3)
// ---------------------------------------------------------------------------
describe("mergedSignal", () => {
  it("propagates the outer signal's abort reason onto the merged signal", () => {
    const outer = new AbortController()
    const merged = mergedSignal(outer.signal, 60_000)
    const reason = new Error("Execution cancelled by user")
    outer.abort(reason)
    expect(merged.signal.aborted).toBe(true)
    expect(merged.signal.reason).toBe(reason)
    merged.cleanup()
  })

  it("propagates the reason when the outer signal was already aborted", () => {
    const outer = new AbortController()
    const reason = new Error("Execution cancelled by user")
    outer.abort(reason)
    const merged = mergedSignal(outer.signal, 60_000)
    expect(merged.signal.aborted).toBe(true)
    expect(merged.signal.reason).toBe(reason)
    merged.cleanup()
  })

  it("aborts with a distinguishable TimeoutError reason when the timeout elapses", () => {
    vi.useFakeTimers()
    try {
      const merged = mergedSignal(undefined, 50)
      expect(merged.signal.aborted).toBe(false)
      vi.advanceTimersByTime(51)
      expect(merged.signal.aborted).toBe(true)
      expect((merged.signal.reason as DOMException).name).toBe("TimeoutError")
      merged.cleanup()
    } finally {
      vi.useRealTimers()
    }
  })

  it("cleanup detaches the outer-signal listener: a later abort does not touch the merged signal", () => {
    const outer = new AbortController()
    const merged = mergedSignal(outer.signal, 60_000)
    merged.cleanup()
    outer.abort(new Error("Execution cancelled by user"))
    expect(merged.signal.aborted).toBe(false)
  })

  it("cleanup clears the timeout timer: the merged signal never fires after settle", () => {
    vi.useFakeTimers()
    try {
      const outer = new AbortController()
      const merged = mergedSignal(outer.signal, 50)
      merged.cleanup()
      vi.advanceTimersByTime(1_000)
      expect(merged.signal.aborted).toBe(false)
    } finally {
      vi.useRealTimers()
    }
  })
})
