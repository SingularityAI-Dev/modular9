# Status

> Updated: 2026-06-05

## Where we are

Modular9 is a Next.js 15 visual workflow orchestrator (canvas + plugins + execution engine). This session closed three capability gaps and one parity bug: the GitHub connector can now READ repos (get_contents/get_tree) so audit workflows ground in real source, it can comment on issues, retry-resume now works on localhost (inline executor mirrored the worker's cached-replay logic), and the canvas gained a full execution-visualization layer (flowing edges, terminal edge colors, node status rings, first-class flags with click-to-pan). Localhost (:3001) remains the primary focus; cloud secondary.

## Recent

- 2026-06-05: Execution visualizations shipped (4 commits, subagent-driven dev): blue dash flow, green/red terminal edges with one-shot pulse, node rings, Flag chips + monitor flags strip. Severity SSOT in `src/lib/canvas/execution-flags.ts` keyed to the CONFIRMED gate vocabulary (pass/retry/escalate/fallback/circuit-open only). Reduced-motion respected throughout.
- 2026-06-05: Inline executor retry-resume parity (`c110b3b`): localhost Retry now replays cached upstream nodes instantly and re-executes only from the failed node.
- 2026-06-05: GitHub connector grew read actions (`3f82659`) + comment_issue (`155c2b0`); Composer SOURCE GROUNDING section makes "audit my repo" workflows insert a source-read step after the trigger.
- 2026-06-04: NVIDIA resilience (`cc02547`): gateway retry + per-process concurrency cap 2; status-aware error cards.

## Next

- User browser UAT for the visualization layer: run a multi-node workflow, watch blue dashes travel, terminal green/red settle with one pulse, flag chip + strip rows pan to nodes. Also verify reduced-motion via OS toggle.
- User browser UAT: localhost Retry on a mid-chain failure (upstream nodes should flash complete instantly, only failed node onward re-runs).
- User canvas UAT: Trigger → github get_contents → security-auditor → github create_issue against a real repo; confirm the issue cites actual code.
- Follow-up (parity gaps found, deliberately not fixed in the retry pass): inline executor lacks the worker's pinned-output block; inline executor emits run:complete even after a node error (UI may rely on run:error). Both worker-only behaviors today.
- Still open from 06-04: re-run parallel security-sweep on :3001 to confirm 503 self-heal; 7-card Composer truncation UAT.
- Follow-up: rename `src/middleware.ts` to `src/proxy.ts` (Next 16 deprecation); logged-in `/login` bounce (low priority).
