---
phase: 23-connector-fixes-carryover-verification
plan: 01
subsystem: execution
tags: [storyforge, connector, auth, fetch, api-key, vitest]

# Dependency graph
requires:
  - phase: quick-task-2
    provides: StoryForge connector implementation (executeStoryForgeRenderer)
provides:
  - Fixed StoryForge render_url source consistency between testConnection and execution
  - Unit test covering StoryForge auth path correctness
affects: [connector-executor, storyforge-renderer]

# Tech tracking
tech-stack:
  added: []
  patterns: [auth field source consistency between testConnectorAuth and execute functions]

key-files:
  created:
    - src/__tests__/correctness/storyforge-auth.test.ts
  modified:
    - src/lib/execution/connector-executor.ts

key-decisions:
  - "render_url canonical source is config.auth (matching SKILL.md and testConnectorAuth), with config.params fallback for backward compatibility"

patterns-established:
  - "Connector auth fields must read from the same source in both testConnectorAuth and execute functions"

requirements-completed: [CONN-01]

# Metrics
duration: 4min
completed: 2026-04-16
---

# Phase 23 Plan 01: StoryForge Auth Diagnosis + Fix Summary

**Fixed render_url source mismatch between testConnectorAuth and executeStoryForgeRenderer -- execution path now reads auth.render_url (canonical) with params fallback**

## Performance

- **Duration:** 4 min
- **Started:** 2026-04-16T14:00:08Z
- **Completed:** 2026-04-16T14:03:54Z
- **Tasks:** 2
- **Files modified:** 2

## Accomplishments
- Diagnosed root cause: executeStoryForgeRenderer read render_url from config.params while testConnectorAuth read from auth -- SKILL.md defines render_url as an auth field
- Fixed render_url source to config.auth.render_url with config.params.render_url fallback for backward compatibility
- Confirmed api_key path was already consistent (both read config.auth.api_key)
- Added 3 unit tests verifying correct header, default URL fallback, and missing key rejection

## Diagnosis Details

### Full Credential Path Trace

1. **execution.worker.ts line 410:** `cConfig` extracted as `node.data.connectorConfig` -- a `ConnectorConfig` with `.auth` and `.params` fields
2. **connector-executor.ts line 2277:** `executeStoryForgeRenderer` reads `config.auth.api_key` -- CORRECT, matches SKILL.md field name
3. **connector-executor.ts line 2246:** `testConnectorAuth` storyforge case reads `auth.api_key` -- CONSISTENT with execution path
4. **connector-executor.ts line 2245:** `testConnectorAuth` reads `auth.render_url` -- canonical per SKILL.md
5. **connector-executor.ts line 2282 (BEFORE FIX):** `executeStoryForgeRenderer` read `config.params.render_url` -- INCONSISTENT with testConnectorAuth

### Root Cause

The `render_url` field was read from different sources:
- `testConnectorAuth`: `auth.render_url` (correct per SKILL.md)
- `executeStoryForgeRenderer`: `config.params.render_url` (incorrect)

When a user configured a custom render URL in the auth section (as the UI and SKILL.md instruct), the test connection would succeed against the custom URL but actual execution would use the default URL. This could cause 401 errors if the default endpoint requires different credentials or is unreachable.

### Fix Applied

Changed line 2282 from:
```typescript
const baseUrl = (config.params.render_url || 'https://storyforge-vfm5.onrender.com').replace(/\/$/, '')
```
To:
```typescript
const baseUrl = (config.auth.render_url || config.params.render_url || 'https://storyforge-vfm5.onrender.com').replace(/\/$/, '')
```

The fallback chain: `auth.render_url` (canonical) -> `params.render_url` (backward compat) -> default URL.

## Task Commits

Each task was committed atomically:

1. **Task 1: Diagnose StoryForge auth path and fix root cause** - `af6600e` (fix)
2. **Task 2: Add unit test for StoryForge auth correctness** - `23f32ef` (test)

## Files Created/Modified
- `src/lib/execution/connector-executor.ts` - Fixed render_url source in executeStoryForgeRenderer to read from config.auth (3 lines changed)
- `src/__tests__/correctness/storyforge-auth.test.ts` - 3 test cases: correct URL+header, default URL fallback, missing key rejection

## Decisions Made
- render_url canonical source is config.auth (matching SKILL.md and testConnectorAuth), with config.params fallback for backward compatibility
- No changes to api_key handling since it was already correct in both paths

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Threat Model Verification

- **T-23-01 (Information Disclosure):** Verified -- no console.log of apiKey exists in the StoryForge handler. API key is only sent in X-API-Key header.
- **T-23-02 (Spoofing):** Accepted -- user controls their own render_url.
- **T-23-03 (Tampering):** Verified -- auth fields read directly from config, no runtime mutation between read and use.

## Next Phase Readiness
- StoryForge auth path is correct and tested
- CONN-01 requirement is complete
- Ready for CONN-02 (error attribution) and verification plans

## Self-Check: PASSED

- [x] src/lib/execution/connector-executor.ts exists
- [x] src/__tests__/correctness/storyforge-auth.test.ts exists
- [x] 23-01-SUMMARY.md exists
- [x] Commit af6600e found
- [x] Commit 23f32ef found

---
*Phase: 23-connector-fixes-carryover-verification*
*Completed: 2026-04-16*
