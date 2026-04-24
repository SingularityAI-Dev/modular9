# GSD Debug Knowledge Base

Resolved debug sessions. Used by `gsd-debugger` to surface known-pattern hypotheses at the start of new investigations.

---

## multi-parent-fan-in-filter-handoff — filteredInputs keyed by target node id caused last-writer-wins collision on join nodes
- **Date:** 2026-04-24
- **Error patterns:** fan-in, join node, filter, empty input, no input, no output, filteredInputs, multi-parent, silent data loss
- **Root cause:** `filteredInputs` Map was keyed by target node id (`outEdge.target`). For a join node with N parents, N filter writes all used the same key, so only the last-processed edge's filtered output survived. The join-node read loop then read the same survivor value N times (using `filteredInputs.get(node.id)`) instead of each edge's distinct value, silently dropping N-1 filter outputs.
- **Fix:** Re-key `filteredInputs` by edge id (`outEdge.id` on writes, `inEdge.id` on reads). 19 sites changed across `execution.worker.ts` and `inline-executor.ts`.
- **Files changed:** src/workers/execution.worker.ts, src/lib/execution/inline-executor.ts
---

## claude-cli-not-found-path-fix-ineffective — CLI resolution used fragile dirname(process.execPath) assumption instead of absolute path via login shell
- **Date:** 2026-04-24
- **Error patterns:** Claude CLI not found, ENOENT, claude-code connector, PATH, enrichedPath, spawn, worker:dev, IDE launch
- **Root cause:** `enrichedPath` prepended `dirname(process.execPath)` to PATH before spawning claude. This only works when node and claude are installed via the same package manager (same bin dir). Fails when worker is started from an IDE or shell where the active `node` binary lives in a different dir than the `claude` binary — the PATH prepend adds the wrong directory and execFile still gets ENOENT.
- **Fix:** Resolve claude to an absolute path at module load via `/bin/zsh -l -c "which claude"` (login shell sources ~/.zprofile regardless of parent process PATH). Cache in `CLAUDE_CLI_PATH`. Both execFile call sites use `CLAUDE_CLI_PATH ?? 'claude'` with plain `{ ...process.env }`. Error classifier tightened to only emit "CLI not found" when `CLAUDE_CLI_PATH === null && err.syscall === 'spawn'`.
- **Files changed:** src/lib/execution/connector-executor.ts
---

## claude-cli-enoent-after-fix-400013b — isSpawnEnoent classifier always false; syscall is "spawn <binary>" not bare "spawn"
- **Date:** 2026-04-24
- **Error patterns:** spawn claude ENOENT, isSpawnEnoent, syscall, spawn, ENOENT, classifier, claude-code connector
- **Root cause:** The `isSpawnEnoent` check introduced in fix 400013b compared `err.syscall === 'spawn'`, but Node.js always sets `err.syscall` to `"spawn <binary-name>"` (e.g. `"spawn claude"`). The bare string `'spawn'` is never the actual value, so `isSpawnEnoent` was always false. The friendly "CLI not found" message never fired; the raw `spawn claude ENOENT` surfaced instead.
- **Fix:** Changed both call sites (executeClaudeCode, testConnectorAuth) to `syscall?.startsWith('spawn') ?? false`. Added `process.env.CLAUDE_CLI_PATH` as first-priority resolution strategy (before zsh login-shell) so IDE-launched workers can override via .env.local. Added startup log: `console.log([claude-code] CLAUDE_CLI_PATH: ...)`.
- **Files changed:** src/lib/execution/connector-executor.ts
---

