# Modular9 Code Health Audit

Date: 2026-08-20
Method: agent-skills code-review-and-quality (five-axis) + jcodemunch full-repo metrics (fresh index, 722 files / 2,697 symbols) + live gate runs.

## Score: 82 / 100 (B)

Independently derived judgment and the jcodemunch composite health radar both land on 82. The codebase is healthy, disciplined, and verifiably green on every gate. The score is held back by a small number of god-files and god-functions, not by systemic problems.

## Verified evidence (run this session, 2026-08-20)

1. `pnpm typecheck`: 0 errors.
2. `pnpm test`: 58 files, 492 passed, 2 todo, 0 failures (69.8s).
3. `pnpm lint`: exit 0 under the zero-warning gate.
4. `pnpm build`: not run this session (heavy); CI runs it on every push per `.github/workflows/ci.yml`.

## Headline metrics

| Metric | Value | Read |
|---|---|---|
| First-party source LOC (src + packages/*/src) | ~54k | Moderate, appropriate for scope |
| Dependency cycles | 0 | Clean. Zero back-edges in the import DAG |
| Avg cyclomatic complexity | 8.31 | Medium; skewed by a few giants |
| Test files / tests | 56 files, 492 tests, 8.3k LOC | Strong for app code |
| Test reach (src/lib symbols referenced by tests) | 87.8% | Good (heuristic, not line coverage) |
| Debt markers in src (non-test) | 14 TODO/FIXME, 4 `any`, 32 eslint-disable | Very low for 54k LOC |
| Runtime deps | 53 (+31 dev) | On the high side for a Next app; no obvious junk |
| Dead code (multi-signal, high confidence) | 0 found | Evidence-limited: 2 of 3 signals degenerate on this repo, so absence is weakly proven, not strongly |

## Findings, ranked

### 1. `advanced-settings-dialog.tsx` is the worst file in the repo (Required, structural)

1,924 lines. The `AdvancedSettingsDialog` component alone is 742 lines with cyclomatic complexity 123 and nesting depth 15, the highest hotspot score in the codebase (complexity x churn, 8 commits in 90 days). Three unrelated things live in one client file:

1. `CONNECTOR_META`: ~950 lines (lines 85-1034) of static connector metadata (labels, colors, auth field definitions). Pure data, zero React.
2. `WhatsAppQRAuth`: a self-contained QR-auth component with its own fetch lifecycle.
3. The dialog itself: general, connector, KB, and logic settings sections in one function.

Remedy: extract `CONNECTOR_META` to a dependency-free module (safe under the client-import-boundary rule, same pattern as `node-failure-policy.ts`), move `WhatsAppQRAuth` to its own file, split the dialog into per-section subcomponents. This one change removes the top hotspot and roughly halves the repo's worst-file size.

### 2. `testConnectorAuth` is a 530-line function with cyclomatic complexity 204 (Consider)

`src/lib/execution/connectors/auth-test.ts`: a single function, one branch arm per connector. Worst single function in the repo by complexity. Mitigating: churn is 1 commit in 90 days, it is straight-line per-connector probing, and it is tested. A table-driven registry (per-connector `testAuth` entry beside each executor, matching the existing connector-module split) would dissolve it, but this is maintainability insurance, not a fire.

### 3. High-churn complexity is where bugs will come from (FYI, watch list)

The risky combination is complex AND frequently edited:

1. `chatWithAgent` (`src/actions/agent.ts`): cyclomatic 72, 12 commits in 90 days. Highest churn of any hotspot. First candidate for decomposition when it is next touched.
2. `CanvasShell` (`canvas-shell.tsx`, 1,001-line file): cyclomatic 91, 8 commits.
3. `runWorkflowDag` (`dag-runner.ts`): cyclomatic 167 across 665 lines. Deliberate engine SSOT after the executor unification, heavily tested (`dag-runner.test.ts`), churn only 4. Acceptable as-is; extract phases opportunistically, never fork it back into transports.

### 4. Data-in-code is a pattern, and mostly a fine one (FYI)

`src/lib/templates/index.ts` (1,609 lines, 26 template constants) and `src/lib/custom-skills.ts` (770 lines, mostly `CUSTOM_SKILLS`) look like bloat on a LOC scan but are declarative data with tiny helper functions and low complexity. No action needed. Only the `CONNECTOR_META` instance (finding 1) is misplaced, because it is data trapped inside the heaviest client component.

### 5. Over-engineering: notably absent (positive finding)

Actively looked for speculative abstraction and found the opposite. Model resolution is a plain fallback chain with no migration/validation layers (by policy). One execution engine, transports are thin adapters. SSOTs are enforced by tests (`default-model.ts`, error normalizer status-based classification, access-control matcher). The recent 5,038-line executor split went into domain modules, not into a framework. The architecture metrics back this: 0 cycles, max dependency depth 14 with a healthy level distribution, fan-in concentrated exactly where it should be (`db`, `schema`, `utils`, `ui/button`).

Two further minor items cut for signal (large SSE route files ~500 lines each; 115 "unstable" modules by the instability metric, almost all leaf UI components where instability is normal).

## Five-axis verdict

| Axis | Grade | Basis |
|---|---|---|
| Correctness | A | All gates green, 492 tests, regression tests encode past incidents (fan-in keying, error attribution, access control) |
| Readability | B- | A few god-files/functions (findings 1-3); the rest reads cleanly, near-zero `any` |
| Architecture | A- | 0 cycles, single engine, enforced SSOTs, thin transports |
| Security | B+ | Argv-execFile connectors, env scoping, prompt-injection containment, HMAC tests; server-side connector execution remains inherently high-privilege |
| Performance | B | Not deep-profiled this audit; no unbounded patterns spotted in hotspot reads; SSE/queue split is sound |

## What would move the score

To ~88: finding 1 (split the settings dialog). To ~92: findings 2 and 3 (table-driven auth-test, decompose `chatWithAgent` on next touch), plus a real line-coverage number wired into CI to replace heuristic test-reach.
