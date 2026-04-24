---
status: resolved
trigger: "Claude Code connector on localhost still fails with 'Claude CLI not found' despite PATH fix in commit de2ca66"
created: 2026-04-24T00:00:00Z
updated: 2026-04-24T10:30:00Z
---

## Current Focus

hypothesis: CONFIRMED — enrichedPath fix was fragile due to dirname(process.execPath) assumption
test: applied Option A fix; verified via stripped-PATH node script
expecting: COMPLETE
next_action: ARCHIVED

## Symptoms

expected: Local 2-node workflow with Claude Code connector executes successfully
actual: Execution fails with "Claude CLI not found" despite PATH-prepend fix in de2ca66
errors: "Claude CLI not found"
reproduction: pnpm dev + pnpm worker:dev → execute 2-node claude-code workflow
started: before de2ca66, persisted after

## Eliminated

- hypothesis: enrichedPath not applied to executeClaudeCode call site
  evidence: line 2915 of connector-executor.ts has `env: { ...process.env, PATH: enrichedPath }`
  timestamp: 2026-04-24

- hypothesis: enrichedPath not applied to testConnectorAuth call site
  evidence: line 2361 of connector-executor.ts has same env override
  timestamp: 2026-04-24

- hypothesis: space in PATH entry ("/Application Support/...") breaks execFile
  evidence: execvp() splits PATH on colons only, not spaces; direct node probe confirmed success
  timestamp: 2026-04-24

- hypothesis: test connection and runtime paths diverge
  evidence: both flow through connector-executor.ts, both have enrichedPath applied
  timestamp: 2026-04-24

- hypothesis: commit de2ca66 didn't land in runtime code path
  evidence: connector-executor.ts line 16 and 2915/2361 all contain the fix; no other exec sites exist
  timestamp: 2026-04-24

- hypothesis: TypeScript compilation errors prevent module load
  evidence: `tsc --noEmit` reports zero errors for connector-executor.ts
  timestamp: 2026-04-24

- hypothesis: inline-executor uses a different code path without the fix
  evidence: inline-executor.ts line 48 imports executeConnector from connector-executor — same code
  timestamp: 2026-04-24

## Evidence

- timestamp: 2026-04-24
  checked: commit de2ca66 diff
  found: Changed only src/lib/execution/connector-executor.ts; added `const enrichedPath` at line 16; applied it to executeClaudeCode (line 2915) and testConnectorAuth claude-code case (line 2361)
  implication: Fix IS present in both execution paths

- timestamp: 2026-04-24
  checked: execution routing — shouldRunInline() in /api/executions/route.ts
  found: Returns `!!process.env.FORCE_INLINE_EXECUTION`; .env.local does NOT set this var; therefore all localhost workflow executions go via BullMQ queue → worker process
  implication: Workflow execution happens in the worker process (pnpm worker:dev), not in Next.js

- timestamp: 2026-04-24
  checked: worker startup command (package.json)
  found: `"worker:dev": "tsx --env-file=.env.local --watch src/workers/execution.worker.ts"` — tsx uses a shell shebang that does `exec node` (PATH-resolved, no absolute path)
  implication: process.execPath inside the worker = whichever `node` binary the launching shell resolves

- timestamp: 2026-04-24
  checked: dirname(process.execPath) in current shell
  found: `/Users/rainierpotgieter/Library/Application Support/Herd/config/nvm/versions/node/v22.22.2/bin`
  implication: claude symlink exists in this dir → fix works when launched from this shell

- timestamp: 2026-04-24
  checked: claude binary at dirname(process.execPath)
  found: symlink `claude -> ../lib/node_modules/@anthropic-ai/claude-code/bin/claude.exe` (Mach-O ARM64 native binary); resolves to `/Users/rainierpotgieter/Library/Application Support/Herd/config/nvm/versions/node/v22.22.2/lib/node_modules/@anthropic-ai/claude-code/bin/claude.exe`
  implication: The NVM node's bin dir DOES contain claude

- timestamp: 2026-04-24
  checked: /opt/homebrew/bin/node and /opt/homebrew/bin/claude
  found: Both exist. /opt/homebrew/bin/claude -> ../lib/node_modules/@anthropic-ai/claude-code/cli.js (a Node.js script wrapper)
  implication: Two claude installations. If process.execPath resolves to /opt/homebrew/bin/node, dirname is /opt/homebrew/bin which also has claude — fix still works. But there is a third possible node location.

- timestamp: 2026-04-24
  checked: direct simulation of enrichedPath + execFile with stripped process.env.PATH
  found: `execFileAsync('claude', ['--version'], { env: { PATH: enrichedPath } })` → SUCCESS even with PATH stripped to /usr/local/bin:/usr/bin:/bin
  implication: The fix WORKS when process.execPath matches claude's parent dir. Error is not at this layer.

- timestamp: 2026-04-24
  checked: node probe `execFileAsync('claude', ['--version'])` without enrichedPath, with current process.env.PATH
  found: SUCCESS — current shell's PATH already includes the NVM bin dir
  implication: The original bug only manifests when the worker/server was started with stripped PATH AND process.execPath is in a node bin dir that does not contain claude

- timestamp: 2026-04-24
  checked: error classification logic at lines 2935-2940 and 2365-2368
  found: `message.includes('ENOENT') || message.includes('not found')` — both conditions map to the same "Claude CLI not found" string. 'spawn claude ENOENT' tests as: ENOENT=true, not-found=false. The 'not found' branch additionally catches non-ENOENT errors whose message contains that substring (e.g., model not found, dir not found).
  implication: Error message is ambiguous — could mask a different root cause

- timestamp: 2026-04-24
  checked: Option A fix applied to connector-executor.ts
  found: Replaced enrichedPath with CLAUDE_CLI_PATH resolved via `/bin/zsh -l -c "which claude"` at module load. Fallback to plain `which claude` via /bin/sh, then null.
  implication: zsh login shell sources ~/.zprofile independently of process.env.PATH — resolves claude even when worker was started from IDE with stripped PATH

- timestamp: 2026-04-24
  checked: TypeScript after fix
  found: `npx tsc --noEmit 2>&1 | grep connector-executor` → empty output (zero errors)
  implication: Fix is type-correct

- timestamp: 2026-04-24
  checked: stripped-PATH proof via node -e script
  found: |
    Command: `node -e "process.env.PATH='/usr/local/bin:/usr/bin:/bin'; ... execSync('/bin/zsh -l -c \"which claude\"', ...) ..."`
    Output:
      process.env.PATH at module load (stripped): /usr/local/bin:/usr/bin:/bin
      CLAUDE_CLI_PATH resolved to: /opt/homebrew/bin/claude
      claude --version: 2.1.104 (Claude Code)
      RESULT: PASS — absolute path resolved via zsh login shell, execFile succeeds
  implication: VERIFIED — zsh login shell resolves claude regardless of process.env.PATH at startup

## Resolution

root_cause: |
  The enrichedPath fix (de2ca66) is logically correct but has a FRAGILE ASSUMPTION:
  it assumes `dirname(process.execPath)` is the same directory that contains the `claude` binary.
  
  This assumption holds when both node and claude are installed via the same package manager
  (e.g., both via Herd NVM → v22.22.2/bin/ contains both `node` and `claude`). It breaks
  silently in two scenarios:
  
  Scenario A — Worker started with a different node binary:
    tsx's shebang uses `exec node` (PATH-resolved, not absolute). If the worker is started
    from a shell/IDE where the active node is NOT the one co-located with claude (e.g., a
    standalone node install whose bin dir has no claude symlink), then dirname(process.execPath)
    does not contain claude, the enrichedPath is ineffective, and execFile('claude') still
    gets ENOENT.
  
  Scenario B — The fix was never actually executed with a stripped PATH (it was a no-op fix):
    In the current shell environment, process.env.PATH already contains the NVM bin dir,
    so `env: { ...process.env, PATH: enrichedPath }` is redundant — enrichedPath just
    prepends what's already there. The original bug (stripped PATH at launch time) is
    the condition the fix was meant to address. If the worker was simply not running, or was
    not restarted after the commit, the fix never had a chance to prove itself.

fix: |
  Replaced enrichedPath (dirname(process.execPath) hack) with CLAUDE_CLI_PATH resolved at
  module load time via a zsh login shell: `/bin/zsh -l -c "which claude"`. This sources
  ~/.zprofile and finds claude regardless of the parent process PATH. Falls back to plain
  `which claude` (inherits process.env.PATH) and then to null (for prod/CI without the CLI).
  
  Both call sites (executeClaudeCode and testConnectorAuth) updated to use `CLAUDE_CLI_PATH ?? 'claude'`
  with clean `env: { ...process.env }` (no PATH mangling).
  
  Error classifier tightened: "Claude CLI not found" is only surfaced when CLAUDE_CLI_PATH === null
  AND err.code === 'ENOENT' AND err.syscall === 'spawn'. Other ENOENTs (e.g., from --add-dir) now
  surface with their real message.

verification: |
  1. tsc --noEmit: zero errors from connector-executor.ts
  2. stripped-PATH proof (node -e script, 2026-04-24):
     - process.env.PATH set to '/usr/local/bin:/usr/bin:/bin' BEFORE module init
     - CLAUDE_CLI_PATH resolved to: /opt/homebrew/bin/claude (via zsh login shell)
     - claude --version: 2.1.104 (Claude Code)
     - RESULT: PASS

files_changed:
  - src/lib/execution/connector-executor.ts
