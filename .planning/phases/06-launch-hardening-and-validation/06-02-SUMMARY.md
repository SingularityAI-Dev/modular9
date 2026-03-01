---
phase: 06-launch-hardening-and-validation
plan: "02"
subsystem: testing
tags: [performance, k6, reactflow, canvas, load-testing, profiling]

requires:
  - phase: 02-canvas-plugin-system
    provides: SpecialistNode component, canvas-shell with module-scope nodeTypes
  - phase: 03-execution-engine-llm-gateway-and-triggers
    provides: /api/health and /api/plugins public endpoints to test

provides:
  - "scripts/perf/seed-stress-canvas.ts — deterministic 30-node/50-edge ReactFlow JSON generator"
  - "scripts/perf/api-latency.k6.js — k6 load test with p95 < 200ms threshold assertions"
  - "src/app/(platform)/canvas/stress-test/page.tsx — self-contained stress test canvas with FPS counter"

affects:
  - "06-04-PLAN.md (checkpoint) — profiling and sign-off uses these artifacts"

tech-stack:
  added: []
  patterns:
    - "Seed script outputs JSON to stdout for piping/inspection — no DB dependency in default mode"
    - "Stress test page is self-contained (no shared Zustand store) for isolated profiling"
    - "nodeTypes defined at module scope in stress test page — same pattern as canvas-shell.tsx"
    - "k6 thresholds per endpoint tag — enables per-endpoint p95 breakdown in CI"

key-files:
  created:
    - scripts/perf/seed-stress-canvas.ts
    - scripts/perf/api-latency.k6.js
    - src/app/(platform)/canvas/stress-test/page.tsx
  modified: []

key-decisions:
  - "Stress test page uses own ReactFlowProvider (not shared canvas store) — isolates profiling from application state"
  - "Seed script uses deterministic cross-connection pairs (not random) — reproducible test topology every run"
  - "k6 script documents authenticated endpoint testing via session cookie capture — not implemented in script (deployment-specific)"
  - "FPS counter uses requestAnimationFrame loop with 1-second sampling window — standard browser frame rate measurement"

patterns-established:
  - "Pattern 1: Performance test scripts live in scripts/perf/ — co-located with migrate.ts in scripts/"
  - "Pattern 2: Seed scripts use --save flag pattern for optional DB persistence without making it the default"

requirements-completed: [SC-02]

duration: 2min
completed: 2026-03-01
---

# Phase 6 Plan 02: Performance Profiling Infrastructure Summary

**ReactFlow stress test canvas (30 nodes / 50 edges with FPS counter) + k6 p95 latency assertion script for API validation**

## Performance

- **Duration:** 2 min
- **Started:** 2026-03-01T11:05:59Z
- **Completed:** 2026-03-01T11:07:59Z
- **Tasks:** 2
- **Files modified:** 3

## Accomplishments

- Seed script generates deterministic 30-node / 50-edge ReactFlow JSON (chain + cross-connection topology), verified via stdout piping
- Stress test canvas page renders self-contained 30-node canvas with live FPS counter overlay (green/yellow/red thresholds) and programmatic interaction test via setCenter() loop
- k6 load test script with two per-endpoint p95 < 200ms threshold assertions for `/api/health` and `/api/plugins`; documented authenticated endpoint testing approach for future use

## Task Commits

Each task was committed atomically:

1. **Task 1: Create canvas stress test page and seed script** - `237bcc5` (feat)
2. **Task 2: Create k6 API latency assertion scripts** - `bc38f8d` (feat)

**Plan metadata:** (docs commit after summary)

## Files Created/Modified

- `scripts/perf/seed-stress-canvas.ts` — Generates 30 specialist nodes (6x5 grid) + 50 edges (29 chain + 21 cross-connections); outputs JSON to stdout; optional `--save` flag persists to DB
- `scripts/perf/api-latency.k6.js` — k6 script with 10 VUs / 30s duration; p95 < 200ms thresholds for health and plugins endpoints; documented authenticated testing with session cookie capture
- `src/app/(platform)/canvas/stress-test/page.tsx` — Self-contained ReactFlow canvas (own ReactFlowProvider); live FPS counter via requestAnimationFrame; "Start Interaction Test" button triggers programmatic pan through all 30 nodes; not linked from sidebar (developer tool)

## Decisions Made

- Stress test page wraps its own `ReactFlowProvider` rather than using the shared canvas layout's provider. This isolates profiling — the stress test has no Zustand store subscriptions, no sidebar, no execution monitor. Removing those variables gives a clean measurement of pure ReactFlow rendering performance with 30 nodes.
- Cross-connection edge pairs are deterministic (hardcoded list) rather than randomly generated. This ensures every profiling session uses identical topology for reproducible comparison across profiling runs.
- k6 script does NOT implement authenticated endpoint testing. Capturing a valid session cookie requires a live deployment-specific step. The script documents the approach clearly so it can be extended when a dedicated test user exists.

## Deviations from Plan

None — plan executed exactly as written. Build succeeded on first attempt, seed script verified to produce 30 nodes and 50 edges.

## Issues Encountered

None.

## User Setup Required

None — no external service configuration required. k6 must be installed separately (not an npm package):
```bash
brew install k6   # macOS
```

## Next Phase Readiness

- All three artifacts ready for use in the 06-04 checkpoint plan (manual profiling and sign-off)
- `/canvas/stress-test` accessible immediately after `npm run dev`
- `npx tsx scripts/perf/seed-stress-canvas.ts` runnable without any environment variables
- k6 script runnable against local dev server: `k6 run --env BASE_URL=http://localhost:3000 scripts/perf/api-latency.k6.js`

---
*Phase: 06-launch-hardening-and-validation*
*Completed: 2026-03-01*
