# Phase 6: Launch Hardening and Validation - Context

**Gathered:** 2026-03-01
**Status:** Ready for planning

<domain>
## Phase Boundary

The platform passes a systematic security, performance, and correctness checklist before external users access the system. This phase validates everything built in Phases 1-5 — it adds no new features. All issues found are remediated in-phase (find → fix → re-verify).

</domain>

<decisions>
## Implementation Decisions

### Performance bar
- Canvas stress test: 30 nodes / 50 edges at 60fps — match the stated success criteria exactly
- Test both static rendering AND interactive operations (pan, zoom, drag, select) at 30 nodes
- API response time target: under 200ms (p95) for all endpoints (execution enqueue, workflow save/load, settings)
- Measurement approach: automated scripts for API latency assertions (CI-runnable) + manual React DevTools Profiler for canvas rendering analysis
- Canvas profiling includes checking for React re-render cascades in the Profiler

### Security audit scope
- Full OWASP top 10 coverage — not just the three items in the success criteria
- Automated security test suite (re-runnable on every deploy as regression guard) + written report for findings requiring manual review
- Key areas from success criteria: plugin template literal injection, webhook HMAC verification, BYOK key leakage prevention
- Audit covers: auth/session handling, XSS, CSRF, injection, security misconfiguration, broken access control, and remaining OWASP categories

### Error mapping
- All user-facing errors get human-readable treatment — execution engine, auth, API, canvas, settings, webhooks
- Every surface where a user could see an error must show a readable message, not a raw stack trace

### Pass/fail handling
- Severity categorization: Critical = blocks launch (must fix), High = fix before launch, Medium/Low = tracked for post-launch
- Find and fix in-phase: this phase both identifies AND remediates all issues. Nothing leaves unfixed
- Re-verify after each fix to confirm remediation

### Claude's Discretion
- BYOK key leakage testing depth (network, database, logs — determine appropriate coverage based on risk surface)
- Plugin injection test vectors beyond template literals (markdown injection, prompt injection, path traversal — assess which are relevant)
- Error message tone and format (direct-technical vs friendly-guiding, per error context)
- Whether error messages include actionable next steps (per error type)
- Whether to include unique error codes (e.g., VLX-E001) — assess if they add value at v1 stage
- LLM provider error handling approach (map to Modular9 messages vs pass-through with context)
- Report structure (single combined vs separate per domain)
- Whether to produce a final LAUNCH-CHECKLIST.md sign-off artifact

</decisions>

<specifics>
## Specific Ideas

No specific requirements — open to standard approaches. User wants thoroughness: full OWASP coverage, all user-facing errors mapped, and every issue fixed in-phase before launch.

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope

</deferred>

---

*Phase: 06-launch-hardening-and-validation*
*Context gathered: 2026-03-01*
