---
phase: quick-2
plan: 01
subsystem: connector-execution
tags: [connector, storyforge, video-rendering, polling, integration]
dependency_graph:
  requires: []
  provides: [storyforge-renderer connector plugin]
  affects: [src/lib/execution/connector-executor.ts, src/plugins/storyforge-renderer/]
tech_stack:
  added: []
  patterns: [submit-then-poll, abortSignal-aware-sleep, multi-field-name-normalization]
key_files:
  created:
    - src/plugins/storyforge-renderer/plugin.json
  modified:
    - src/lib/execution/connector-executor.ts
decisions:
  - "No default timeout param for storyforge-renderer case — function manages its own 10min polling timeout"
  - "mergedSignal used for individual fetch calls (60s submit, 30s each poll); overall cap is 10min via deadline loop"
  - "AbortSignal propagated into polling sleep via addEventListener to allow mid-wait cancellation"
  - "Multiple API response field names accepted (job_id/jobId/id, video_url/videoUrl/url) for resilience against API variations"
metrics:
  duration: ~5min
  completed: 2026-04-05
  tasks_completed: 2
  files_changed: 2
---

# Phase Quick-2 Plan 01: StoryForge Renderer Connector Summary

**One-liner:** StoryForge Renderer connector that submits a POST render job then long-polls GET every 30s (10min cap) returning video_url/job_id/status.

## What Was Built

A new connector plugin enabling workflows to render video from AI-generated script content via the StoryForge API.

### Plugin Manifest (`src/plugins/storyforge-renderer/plugin.json`)

- id: `storyforge-renderer`, category: `integrations`, skills: `["connector"]`
- Follows the same structure as the existing SendGrid and other integration connectors

### Executor (`src/lib/execution/connector-executor.ts`)

Three changes:

1. `'storyforge-renderer'` added to `CONNECTOR_PLUGIN_IDS` const array
2. Switch case `case 'storyforge-renderer'` routes to `executeStoryForgeRenderer` without passing the shared `timeout` param (the function manages its own long-polling timeout)
3. `executeStoryForgeRenderer` function added at end of file (~130 lines)

**Execution flow:**
- Validates `config.auth.api_key` is present
- Resolves base URL from `config.params.render_url` or defaults to `https://api.storyforge.ai`
- Builds render payload from upstream content (script) + optional `title`, `voice`, `resolution` params
- POST `/api/render` with 60s fetch timeout → extracts `job_id` from response (handles `job_id`/`jobId`/`id` field variants)
- Polls GET `/api/render/:job_id` every 30s for up to 10 minutes
- During each 30s sleep: AbortSignal is wired via `addEventListener` so cancellation is immediate
- On `complete`/`completed`/`done` status: returns `{ success: true, data: { video_url, job_id, status: 'complete' } }`
- On `failed`/`error` status: returns `{ success: false, data: { job_id, status: 'failed', error } }`
- On timeout: returns `{ success: false, data: { job_id, status: 'timeout' } }`

## Deviations from Plan

None — plan executed exactly as written.

## Self-Check

- [x] `src/plugins/storyforge-renderer/plugin.json` exists and validates correctly
- [x] `executeStoryForgeRenderer` defined at line 2241
- [x] `'storyforge-renderer'` in CONNECTOR_PLUGIN_IDS (line 31)
- [x] Switch case at line 99
- [x] TypeScript: no errors in connector-executor.ts (pre-existing test file TS2582 errors are out of scope)
- [x] Commits: c2ab8d4 (plugin manifest), 1e928fa (executor)

## Self-Check: PASSED
