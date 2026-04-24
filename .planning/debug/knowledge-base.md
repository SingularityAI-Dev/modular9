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

