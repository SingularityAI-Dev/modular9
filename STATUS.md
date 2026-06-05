# Status

> Updated: 2026-06-05

## Where we are

Modular9 is a Next.js 15 visual workflow orchestrator (canvas + plugins + execution engine). The execution-visualization layer shipped 06-05 and was then refined on first user contact: edges lost all glow and now hold terminal green/red ONLY at output-connector targets (the "whole graph turns green" verdict), and the sidebar output-row dots gained registry brand colors at rest plus an execution-state override (red/amber/blue/green) sharing the same `execution-flags.ts` SSOT as rings and edges. Localhost (:3001) remains the primary focus; cloud secondary.

## Recent

- 2026-06-05 (pm): Viz refinement pass: edge glow removed everywhere (`2d90a76`, incl. the one-shot pulse keyframe), terminal color gated on target pluginId in CONNECTOR_IDS, intermediate edges only grey/flowing-blue; sidebar dots fixed (`02ecc8b`) with `executionStateColor` added to the severity SSOT (worst severity wins, amber beats blue).
- 2026-06-05: Execution visualizations shipped (4 commits, subagent-driven dev): blue dash flow, terminal edge colors, node rings, Flag chips + monitor flags strip. Severity SSOT in `src/lib/canvas/execution-flags.ts` keyed to the CONFIRMED gate vocabulary (pass/retry/escalate/fallback/circuit-open only). Reduced-motion respected throughout.
- 2026-06-05: Inline executor retry-resume parity (`c110b3b`): localhost Retry now replays cached upstream nodes instantly and re-executes only from the failed node.
- 2026-06-05: GitHub connector grew read actions (`3f82659`) + comment_issue (`155c2b0`); Composer SOURCE GROUNDING section makes "audit my repo" workflows insert a source-read step after the trigger.
- 2026-06-04: NVIDIA resilience (`cc02547`): gateway retry + per-process concurrency cap 2; status-aware error cards.

## Next

- User browser UAT for the refined visualization layer: at rest all edges neutral grey and sidebar rows show distinct pack colors (not all purple); during a run blue dash travels and dots go blue then green; only edges into output connectors settle green/red (no glow anywhere); flagged/errored node dot red, warning amber; flag chip + strip rows pan to nodes; reduced-motion via OS toggle.
- Awaiting Rainier's answer: should trigger rows in the sidebar keep the state-color dot (currently green on completion) or stay brand-only? One-line gate either way.
- User browser UAT: localhost Retry on a mid-chain failure (upstream nodes should flash complete instantly, only failed node onward re-runs).
- User canvas UAT: Trigger → github get_contents → security-auditor → github create_issue against a real repo; confirm the issue cites actual code.
- Follow-up (parity gaps found, deliberately not fixed in the retry pass): inline executor lacks the worker's pinned-output block; inline executor emits run:complete even after a node error (UI may rely on run:error). Both worker-only behaviors today.
- Still open from 06-04: re-run parallel security-sweep on :3001 to confirm 503 self-heal; 7-card Composer truncation UAT.
- Follow-up: rename `src/middleware.ts` to `src/proxy.ts` (Next 16 deprecation); logged-in `/login` bounce (low priority).
- GSD de-branding sweep, remainder: CLAUDE.md still references GSD in the commit/push rule and the slash-command block; memory `project_gsd_worktree_soft_reset_stealth_revert.md` is no longer linked from anywhere (worktree paragraph generalized in `3976768`, reflog memory renamed).
