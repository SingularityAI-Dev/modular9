---
status: resolved
trigger: "Claude Code connector still throws `spawn claude ENOENT` on localhost after fix 400013b"
created: 2026-04-24T11:00:00Z
updated: 2026-04-24T12:00:00Z
symptoms_prefilled: true
goal: find_and_fix
---

## Current Focus

hypothesis: CONFIRMED — `isSpawnEnoent` classifier checks `err.syscall === 'spawn'` but Node.js sets syscall to `"spawn <binary>"` (e.g. `"spawn claude"`), so the check is always false
test: ran `execFile('claude', ['--version'], { env: { PATH: '/usr/bin:/bin' } })` and inspected err.syscall
expecting: COMPLETE — root cause identified, file:line pinned
next_action: ARCHIVED (diagnose-only mode)

## Symptoms

expected: Worker resolves CLAUDE_CLI_PATH at module init, uses absolute path, no ENOENT
actual: `spawn claude ENOENT` — bare string `"claude"` was what execFile received OR the friendly message was suppressed
errors: "spawn claude ENOENT"
reproduction: Run local 2-node Claude Code connector workflow via pnpm worker:dev
started: Persisted after fix 400013b

## Eliminated

- hypothesis: Fix 400013b not present in current codebase
  evidence: git log shows 400013b in history; connector-executor.ts lines 19-30 show CLAUDE_CLI_PATH module-init block; lines 2373, 2930 use `CLAUDE_CLI_PATH ?? 'claude'`
  timestamp: 2026-04-24

- hypothesis: CLAUDE_CLI_PATH resolution fails under tsx/pnpm exec
  evidence: probe script run via `pnpm exec tsx --env-file=.env.local /tmp/m9-claude-probe.mjs` — zsh -l result: `/opt/homebrew/bin/claude`, execFile SUCCESS (version 2.1.104)
  timestamp: 2026-04-24

- hypothesis: CLAUDE_CLI_PATH env var in .env.local overrides the resolution
  evidence: `grep -i CLAUDE_CLI .env.local` — not found
  timestamp: 2026-04-24

- hypothesis: zsh -l returns extra output (brew update banners etc.) that pollutes path
  evidence: raw output is exactly `"/opt/homebrew/bin/claude\n"` — single line, clean
  timestamp: 2026-04-24

- hypothesis: Some other code path outside connector-executor spawns claude
  evidence: `grep -rn "execFile.*claude\|claudeBin\|CLAUDE_CLI_PATH" src/ --include="*.ts"` (excluding connector-executor) — zero results
  timestamp: 2026-04-24

- hypothesis: zsh interactive shell (zsh -i) fix would work
  evidence: shell probes in orchestrator show `zsh -i -c "which claude"` returns empty stdout on this machine — dead end
  timestamp: 2026-04-24

## Evidence

- timestamp: 2026-04-24
  checked: connector-executor.ts lines 2961-2964 (executeClaudeCode) and 2382-2385 (testConnectorAuth)
  found: |
    isSpawnEnoent = CLAUDE_CLI_PATH === null
      && (err as NodeJS.ErrnoException).code === 'ENOENT'
      && (err as NodeJS.ErrnoException).syscall === 'spawn'
  implication: Checks syscall against bare string 'spawn'

- timestamp: 2026-04-24
  checked: actual Node.js err.syscall value via live probe
  found: |
    node -e "execFileAsync('claude', ['--version'], { env: { PATH: '/usr/bin:/bin' } }).catch(e => {
      console.log('syscall:', JSON.stringify(e.syscall));
      console.log('syscall === spawn:', e.syscall === 'spawn');
    })"
    Output:
      syscall: "spawn claude"
      syscall === spawn: false
  implication: CONFIRMED — `err.syscall` is never the bare string `'spawn'`; it is always `'spawn <binary>'` on macOS/Linux

- timestamp: 2026-04-24
  checked: same probe with absolute path that doesn't exist
  found: syscall = "spawn /opt/homebrew/bin/claude-does-not-exist", message = "spawn /opt/homebrew/bin/claude-does-not-exist ENOENT"
  implication: syscall always includes the binary name; no way for `=== 'spawn'` to ever be true

- timestamp: 2026-04-24
  checked: what the user actually sees ("spawn claude ENOENT")
  found: Raw error message from `execFile('claude', ...)` where binary = bare 'claude' string
  implication: CLAUDE_CLI_PATH === null at runtime AND isSpawnEnoent = false (syscall mismatch) → raw message surfaced instead of friendly "CLI not found" message

- timestamp: 2026-04-24
  checked: tsx probe — does CLAUDE_CLI_PATH resolve correctly under tsx?
  found: CLAUDE_CLI_PATH = "/opt/homebrew/bin/claude", execFile SUCCESS
  implication: Module-init resolution IS working when worker is started from this terminal. The ENOENT the user sees means the worker may have been started from a different context (IDE, different terminal) where resolution fails, OR the worker was NOT restarted after 400013b landed. Either way the classifier bug means the friendly message never fires.

- timestamp: 2026-04-24
  checked: /opt/homebrew/bin/claude with stripped PATH (shebang env node fails)
  found: code=127, syscall=undefined, message="Command failed: ... env: node: No such file or directory"
  implication: A second failure mode exists — CLAUDE_CLI_PATH resolves to /opt/homebrew/bin/claude, but if execFile is called with env lacking /opt/homebrew/bin (so env node in shebang fails), it throws exit 127, NOT ENOENT. This would bypass isSpawnEnoent entirely and surface as a confusing message.

## Resolution

root_cause: |
  The `isSpawnEnoent` classifier introduced in 400013b checks `err.syscall === 'spawn'`,
  but Node.js (on macOS and Linux) sets `err.syscall` to `"spawn <binary-name>"` — e.g.
  `"spawn claude"` or `"spawn /opt/homebrew/bin/claude"`. The bare string `'spawn'` is
  never the actual value.

  Therefore `isSpawnEnoent` is ALWAYS false, meaning:
  1. The friendly "Claude CLI not found" message NEVER fires (even when CLAUDE_CLI_PATH is null)
  2. The raw Node.js error `"spawn claude ENOENT"` is what surfaces to the user
  3. There is no regression in the resolution logic — the CLAUDE_CLI_PATH module-init
     mechanism works correctly. The bug is ONLY in the error classifier.

  File:line evidence:
  - src/lib/execution/connector-executor.ts:2963 — `(err as NodeJS.ErrnoException).syscall === 'spawn'`
  - src/lib/execution/connector-executor.ts:2384 — same check in testConnectorAuth

  Probe confirmation:
    execFileAsync('claude', ['--version'], { env: { PATH: '/usr/bin:/bin' } }).catch(e => ...)
    → e.syscall = "spawn claude"
    → e.syscall === 'spawn' → false
    → isSpawnEnoent = false (despite CLAUDE_CLI_PATH being null AND code being ENOENT)

  SECONDARY ISSUE (co-exists but distinct):
  If the worker was started from a context where CLAUDE_CLI_PATH DID resolve (e.g. this
  terminal), but /opt/homebrew/bin/claude's shebang (`#!/usr/bin/env node`) can't find
  `node` in the env passed to execFile, it exits 127 with "env: node: No such file or
  directory" — not ENOENT at all. The current `env: { ...process.env }` passes the full
  parent PATH, so this doesn't trigger today, but it's a latent risk.

fix: |
  Part A — Fixed the isSpawnEnoent classifier at two call sites in connector-executor.ts
  (executeClaudeCode ~line 2964, testConnectorAuth ~line 2385). Changed:
    `(err as NodeJS.ErrnoException).syscall === 'spawn'`
  to:
    `((err as NodeJS.ErrnoException).syscall?.startsWith('spawn') ?? false)`
  Node.js sets syscall to "spawn <binary>" (e.g. "spawn claude"), never the bare string 'spawn'.

  Part B — Added process.env.CLAUDE_CLI_PATH as Strategy 1 in the module-init resolution chain.
  If the env var is set (e.g. from .env.local), it wins immediately without running zsh.
  Existing zsh login-shell and plain which-claude fallbacks remain unchanged.

  Startup log — Added:
    console.log(`[claude-code] CLAUDE_CLI_PATH: ${CLAUDE_CLI_PATH ?? '(unresolved)'}`)
  after resolution, so worker startup confirms the resolved path.

  .env.local — Added CLAUDE_CLI_PATH=/opt/homebrew/bin/claude (gitignored, not committed).

verification: |
  1. tsc --noEmit: zero errors from connector-executor.ts (pre-existing test type errors in
     src/__tests__/ are unrelated to this change).

  2. Probe 2 — Classifier unit check:
     node -e "... CLAUDE_CLI_PATH=null ... (e.syscall?.startsWith('spawn') ?? false) ..."
     Output: isSpawnEnoent: true  |  e.syscall: "spawn claude"

  3. Probe 3 — Env var override:
     CLAUDE_CLI_PATH=/opt/homebrew/bin/claude node -e "... process.env.CLAUDE_CLI_PATH?.trim() ..."
     Output: env override wins: /opt/homebrew/bin/claude

  4. Probe 4 — Stripped-PATH resolution + end-to-end:
     node (abs) with process.env.PATH='/usr/local/bin:/usr/bin:/bin' — zsh login shell resolves
     CLAUDE_CLI_PATH: /opt/homebrew/bin/claude
     execFileAsync(p, ['--version'], { env: { PATH includes node bin } })
     Output: OK: 2.1.104 (Claude Code)

files_changed:
  - src/lib/execution/connector-executor.ts
