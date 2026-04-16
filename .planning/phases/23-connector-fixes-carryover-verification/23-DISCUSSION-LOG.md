# Phase 23: Connector Fixes + Carryover Verification - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-04-16
**Phase:** 23-connector-fixes-carryover-verification
**Areas discussed:** CONN-01 StoryForge auth, CONN-02 Error attribution, UAT-04 + UI-01 + UI-02 verification approach

---

## CONN-01: StoryForge auth bug

### Q1: Diagnosis approach

| Option | Description | Selected |
|--------|-------------|----------|
| Diagnose first | Trace credential path, identify 401 root cause, then fix | ✓ |
| I know the bug — wrong credential source | User describes fix direction | |
| I know the bug — wrong header | X-API-Key header format is wrong | |

**User's choice:** Diagnose first.

### Q2: Verification standard

| Option | Description | Selected |
|--------|-------------|----------|
| Correct outbound request is sufficient | Verify code sends right header + credential. No live API call. | ✓ |
| Must return 2xx from live API | Need real StoryForge API key + working endpoint. | |

**User's choice:** Correct outbound request is sufficient.

---

## CONN-02: Error attribution mechanism

### Q1: How to surface failing node

| Option | Description | Selected |
|--------|-------------|----------|
| New failedNodeId column on execution_history | Migration 0006, queryable, clear. | ✓ |
| Derive from existing nodeLogs array | No schema change, requires client parsing. | |
| Both — column + nodeLogs | Belt and suspenders. | |

**User's choice:** New failedNodeId column on execution_history.

### Q2: Fix scope

| Option | Description | Selected |
|--------|-------------|----------|
| Connector failures only | Matches CONN-02 wording. Narrow scope. | ✓ |
| All node failures | Broader but wider blast radius. | |

**User's choice:** Connector failures only.

---

## UAT-04 + UI-01 + UI-02: Verification approach

### Q1: Plan structure

| Option | Description | Selected |
|--------|-------------|----------|
| Single verification plan with check tasks | One plan, 3 tasks: MCP build, model auto-clear, composer bar. | ✓ |
| Separate plans per item | One plan per requirement. More granular, higher overhead. | |
| Skip — Claude's discretion | Let planner decide. | |

**User's choice:** Single verification plan with check tasks.

### Q2: Regression handling

| Option | Description | Selected |
|--------|-------------|----------|
| Fix inline in the same plan | Fix it in the same task + commit. Phase stays self-contained. | ✓ |
| Create a gap-closure plan | Document regression, fix via --gaps. More auditable. | |

**User's choice:** Fix inline in the same plan.

---

## Claude's Discretion

- Connector diagnosis writeup format (inline in SUMMARY vs separate doc)
- Migration 0006 task ordering relative to CONN-02 code fix
- Broken connector simulation method for CONN-02 verification
- Whether to run `tsc --noEmit` across modified files

## Deferred Ideas

None.
