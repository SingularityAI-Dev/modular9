# Status

> Updated: 2026-06-06

## Where we are

Modular9 is a Next.js 15 visual workflow orchestrator (canvas + plugins + execution engine). The execution-visualization layer is settled: state lives on connector edges only (node rings removed), execution status is runtime-only so saved workflows reopen neutral, terminal green/red is reserved for sink connectors, and settled edges hold a faint solid blue while the live dash reads louder. The security-audit pipeline is now evidence-bound: scanners must cite verbatim `file:line` from the provided source and a deterministic filter drops anything they can't quote. Localhost (:3001) remains the primary focus; cloud secondary.

## Recent

- 2026-06-06: Security-audit evidence grounding (`0897dcc`): EVIDENCE CONTRACT in 6 plugin prompts + 14 SKILL.md, PRIORITY SINKS directive, and `evidence-filter.ts` deterministic post-parse drop of unciteable findings (wired into both executors). Verified on Nvidia-CLI: real subprocess(shell=True) + urllib surfaced with verbatim citations, fabricated CVEs/secrets/eval dropped. 13 unit tests.
- 2026-06-06: Canvas execution-state polish (5 commits): node rings removed, status stripped on save/load (neutral at rest), terminal color only on sink connectors, completed non-terminal edges hold faint solid blue.
- 2026-06-05: Sidebar output-row dots fixed (`02ecc8b`): registry brand color at rest, `executionStateColor` override during/after runs (worst-severity-wins).
- 2026-06-05: Inline executor retry-resume parity (`c110b3b`); GitHub read actions (`3f82659`) + comment_issue (`155c2b0`).
- 2026-06-04: NVIDIA resilience (`cc02547`): gateway retry + per-process concurrency cap 2; status-aware error cards.

## Next

- User browser UAT (end-to-end, the one that gates everything): open Security Audit workflow on :3001, run it, read the created GitHub issue — confirm it cites real `file:line` with verbatim quotes and surfaces the actual subprocess(shell=True)/urllib sinks with no fabricated CVE/secret/eval. Run interrupted twice by transient NIM network errors; the completed-node evidence already confirms behavior.
- User browser UAT for the settled viz layer: at rest all edges neutral grey, sidebar rows distinct pack colors; during a run blue dash travels then settles faint blue; only sink-connector edges go green/red; no node outlines; run-then-save-then-reload opens neutral.
- Awaiting Rainier's answer: should sidebar trigger rows keep the state-color dot (green on completion) or stay brand-only? One-line gate either way.
- Follow-up (parity gaps still open): inline executor lacks the worker's pinned-output block; inline executor emits run:complete even after a node error. Evidence-filter now has parity (both executors); these two do not.
- Still open from 06-04: re-run parallel security-sweep on :3001 to confirm 503 self-heal; 7-card Composer truncation UAT.
- Follow-up: rename `src/middleware.ts` to `src/proxy.ts` (Next 16 deprecation); logged-in `/login` bounce (low priority).
- GSD de-branding remainder: CLAUDE.md still references GSD in the commit/push rule and slash-command block; memory `project_gsd_worktree_soft_reset_stealth_revert.md` now unreferenced.
