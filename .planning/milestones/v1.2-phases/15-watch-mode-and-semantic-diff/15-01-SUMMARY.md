---
phase: 15-watch-mode-and-semantic-diff
plan: "01"
subsystem: cli
tags: [watch, chokidar, file-watcher, validate, lint, fmt]
dependency_graph:
  requires: []
  provides: [watch-command, in-process-validation-loop]
  affects: [packages/cli/src/cli.ts]
tech_stack:
  added: [chokidar@5]
  patterns: [debounced-file-watcher, clear-repaint-terminal, sigint-cleanup]
key_files:
  created:
    - packages/cli/src/commands/watch.ts
  modified:
    - packages/cli/src/cli.ts
    - packages/cli/dist/cli.js
decisions:
  - "Exports for validateFile/lintFile/toCanonical were already in place from prior phases — Task 1 was a no-op"
  - "justFormatted Set used to suppress chokidar change event triggered by own --fix writeFileSync, with 500ms safety-net timeout"
  - "watchedFiles Set tracks logic files for count display in header"
  - "runValidation runs validate first then lint (only if validate passes) — matches plan spec"
  - "SIGINT handler calls watcher.close().then(() => process.exit(0)) for clean exit"
metrics:
  duration: 3min
  completed: 2026-04-04
  tasks_completed: 2
  files_changed: 3
---

# Phase 15 Plan 01: Watch Command Summary

Watch command with chokidar v5 watcher, 150ms debounce per file, clear-repaint terminal output, in-process validate+lint on save, and optional --fix auto-format with re-trigger suppression.

## Tasks Completed

| Task | Name | Status | Commit |
|------|------|--------|--------|
| 1 | Export shared functions from validate, lint, and fmt | Complete (no-op — already exported) | — |
| 2 | Create watch command with chokidar watcher and register in CLI | Complete | e375d09 |

## What Was Built

- `packages/cli/src/commands/watch.ts` (198 lines): Full watch command implementation
  - Chokidar v5 watcher with `persistent: true`, `ignoreInitial: false`, `awaitWriteFinish` stabilization
  - Per-file 150ms debounce via `Map<string, ReturnType<typeof setTimeout>>`
  - `justFormatted Set<string>` suppresses change events from own --fix writes, with 500ms safety-net
  - `clearScreen()` using ANSI escape `\x1B[3J\x1B[2J\x1B[H` on each validation run
  - Runs `validateFile()` then `lintFile()` in-process (no subprocess spawning)
  - `process.on('SIGINT')` calls `watcher.close().then(() => process.exit(0))` for clean exit
  - `isLogicFile()` regex filters `/.logic.md$/i` and `LOGIC.md`
- `packages/cli/src/cli.ts`: Added `import { registerWatchCommand }` and `registerWatchCommand(program, colors)` after `registerTestCommand`

## Verification Results

1. `npm run build --workspace packages/cli` — Build success in <200ms
2. `node packages/cli/dist/cli.js watch --help` — Shows watch command with --fix and --no-color options
3. `node packages/cli/dist/cli.js --help` — Lists watch in commands
4. `chokidar: "^5.0.0"` confirmed in packages/cli/package.json
5. validateFile, lintFile, toCanonical already exported (pre-existing from Phase 12/13 work)

## Deviations from Plan

### Observations (Not Deviations)

**Task 1 was already complete before execution began**
- Found during: Initial code review
- Observation: `validateFile` and `FileValidationError` were already exported from `validate.ts` (line 15 and 45), `lintFile` was already exported from `lint.ts` (line 78), and `toCanonical` was already exported from `fmt.ts` (line 31). `chokidar: "^5.0.0"` was already in `package.json` dependencies.
- Action: No file changes needed for Task 1 — proceeded directly to Task 2.
- No deviation per se — plan's pre-conditions were already satisfied.

## Self-Check: PASSED

- packages/cli/src/commands/watch.ts: FOUND
- packages/cli/src/cli.ts: FOUND
- Commit e375d09: FOUND
