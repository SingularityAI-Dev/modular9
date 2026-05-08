---
phase: 27-rest-api-mcp-slash-command
plan: "05"
subsystem: knowledge-base-api
tags: [kb-api, document-upload, firecrawl, ssrf, ingest]
dependency_graph:
  requires: [27-02, 27-03]
  provides: [kb-document-upload-route, kb-url-ingest-route, url-validation-helper]
  affects: [27-06, 27-07, 27-10]
tech_stack:
  added: []
  patterns: [multipart-formdata, content-length-precheck, firecrawl-scrape, ssrf-mitigation, tdd]
key_files:
  created:
    - src/lib/knowledge-base/url-validation.ts
    - src/app/api/knowledge-bases/[id]/documents/route.ts
    - src/app/api/knowledge-bases/[id]/documents/url/route.ts
  modified:
    - src/__tests__/api/knowledge-bases/upload.test.ts
    - src/__tests__/api/knowledge-bases/url-ingest.test.ts
decisions:
  - "URL validation runs before IDOR check in url route to fail fast on malformed/private URLs without a DB query"
  - "enqueueIngest is called with text/markdown mimeType for Firecrawl scrape output — consistent with worker MIME handling"
  - "Firecrawl scrape is synchronous inside the route (D-13) — Vercel maxDuration 300s covers single-page scrapes"
metrics:
  duration: "~10 minutes"
  completed: "2026-05-08T10:45:47Z"
  tasks_completed: 2
  files_created: 3
  files_modified: 2
---

# Phase 27 Plan 05: Document Upload + URL Ingest Routes Summary

Wave 2 document creation routes: multipart upload (4MB cap, mime whitelist) and URL ingest via Firecrawl scrape. Both call `enqueueIngest()` and return `{documentId, status: "queued"}` 202.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | URL validation helper + multipart upload route | e19527f | url-validation.ts, documents/route.ts, upload.test.ts |
| 2 | URL ingest route via Firecrawl | 906e2cf | documents/url/route.ts, url-ingest.test.ts |

## Verification

- upload.test.ts: 7/7 tests passing
- url-ingest.test.ts: 7/7 tests passing
- `grep "isPublicHttpUrl" url-validation.ts` → matches export
- `grep "MAX_UPLOAD_BYTES = 4 * 1024 * 1024" documents/route.ts` → matches
- `grep "api.firecrawl.dev/v1/scrape" url/route.ts` → matches
- TypeScript: no errors in new files (pre-existing error-normalizer.test.ts tsconfig issue is out-of-scope)

## Decisions Made

1. **URL validation before IDOR check in url route** — `isPublicHttpUrl` runs before the KB ownership DB query to fail-fast on malformed or private URLs without incurring unnecessary DB I/O.
2. **Synchronous Firecrawl scrape in route** — Per CONTEXT D-13, single-page scrapes finish well within Vercel's 300s maxDuration. No async job needed.
3. **mimeType "text/markdown" for Firecrawl output** — Consistent with worker's MIME dispatch and the markdown extraction path in Phase 26 ingestDocument().

## Deviations from Plan

None — plan executed exactly as written.

## Known Stubs

None — both routes are fully wired to `enqueueIngest()` and return real documentIds from the DB insert.

## Threat Flags

No new threat surface beyond what is documented in the plan's threat model. All T-27-05-01 through T-27-05-08 mitigations are implemented:
- T-27-05-01 (DoS/oversize): Content-Length pre-check + file.size post-parse both implemented
- T-27-05-04 (SSRF): isPublicHttpUrl covers loopback, RFC1918, link-local, AWS metadata, IPv6 variants
- T-27-05-06 (IDOR): KB ownership verified before formData parse (upload) and before Firecrawl call (url)

## Self-Check: PASSED

- [x] `src/lib/knowledge-base/url-validation.ts` exists
- [x] `src/app/api/knowledge-bases/[id]/documents/route.ts` exists with POST export
- [x] `src/app/api/knowledge-bases/[id]/documents/url/route.ts` exists with POST export
- [x] Commit e19527f exists
- [x] Commit 906e2cf exists
- [x] 14 tests pass (7 upload + 7 url-ingest)
