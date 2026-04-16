# Phase 24: Live Verification (Human UAT) - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-04-16
**Phase:** 24-live-verification-human-uat
**Areas discussed:** Evidence format & detail, Failure handling policy, UAT-03 test coverage depth, Pre-verification checklist

---

## Evidence Format & Detail

### Q1: How should verification evidence be captured?

| Option | Description | Selected |
|--------|-------------|----------|
| Structured checklist | Table per UAT item: Step / Expected / Actual / Pass/Fail / Timestamp | ✓ |
| Narrative log | Free-form text per UAT item with timestamp | |
| Checklist + raw evidence | Structured table plus collapsible raw output section | |

**User's choice:** Structured checklist
**Notes:** Consistent with Phase 22's evidence approach but more structured and scannable.

### Q2: Should HUMAN-UAT.md include exact commands to run?

| Option | Description | Selected |
|--------|-------------|----------|
| Full runbook | Pre-fill exact curl commands, URLs, Claude Code commands | ✓ |
| Verification criteria only | Describe what success looks like, human figures out how | |
| Runbook + fallback steps | Full commands plus troubleshooting steps | |

**User's choice:** Full runbook
**Notes:** Minimizes guesswork — human just executes and records results.

---

## Failure Handling Policy

### Q3: What happens if a UAT item fails?

| Option | Description | Selected |
|--------|-------------|----------|
| Log and triage | Record failure, classify as regression vs pre-existing. Regressions block milestone. | ✓ |
| Fix inline | Stop UAT, diagnose and fix in this phase, redeploy, re-verify | |
| Block milestone | Any failure blocks v1.4 completion | |

**User's choice:** Log and triage
**Notes:** Regressions block milestone; pre-existing issues get backlog entries.

### Q4: Must all UAT items pass in a single session?

| Option | Description | Selected |
|--------|-------------|----------|
| Independent | Each UAT item stands alone, can verify across sessions/days | ✓ |
| Single session | All three in one sitting for consistent environment state | |

**User's choice:** Independent
**Notes:** Results accumulate in the same HUMAN-UAT.md.

---

## UAT-03 Test Coverage Depth

### Q5: How thorough should the dual-auth regression matrix be?

| Option | Description | Selected |
|--------|-------------|----------|
| Core matrix | 3 routes × 3 auth states = 9 checks | ✓ |
| Minimal smoke test | 1 route × 3 auth states = 3 checks | |
| Extended matrix | 5 routes × 3-4 auth states = ~18 checks | |

**User's choice:** Core matrix (9 checks)
**Notes:** Matches REQUIREMENTS.md wording exactly.

### Q6: What counts as a 'strict' route?

| Option | Description | Selected |
|--------|-------------|----------|
| All three API routes | /api/workflows, /api/executions, /api/plugins — invalid Bearer must return 401 | ✓ |
| Only write operations | POST/PUT/DELETE strict, GET more permissive | |
| Claude decides | Based on codebase auth implementation | |

**User's choice:** All three API routes are strict
**Notes:** Conservative reading of UAT-03 — invalid Bearer always returns 401, never falls through.

---

## Pre-Verification Checklist

### Q7: Should the doc include an explicit pre-flight gate?

| Option | Description | Selected |
|--------|-------------|----------|
| Explicit gate | Checkboxes at top: migration applied, deployed, CRON_SECRET set, API key created | ✓ |
| Dependency note only | Brief note about prerequisites, no formal checklist | |
| Automated pre-check | Curl health-check script to validate prod readiness | |

**User's choice:** Explicit gate
**Notes:** Must all be checked before proceeding to UAT items.

### Q8: Who is the expected verifier?

| Option | Description | Selected |
|--------|-------------|----------|
| Project owner | Runbook assumes your local setup and Claude Code session | ✓ |
| Any team member | Self-contained for unfamiliar users, more documentation overhead | |

**User's choice:** Project owner (you)

---

## Claude's Discretion

- Exact curl command syntax and headers for UAT-03 auth matrix
- Table vs sequential layout within each UAT item section
- Pre-flight gate verification step structure
- Order of UAT items in document

## Deferred Ideas

None — discussion stayed within phase scope.
