// scripts/perf/api-latency.k6.js
//
// k6 load test for Modular9 API endpoint latency validation.
// Asserts p95 < 200ms for all public endpoints.
//
// Usage:
//   k6 run --env BASE_URL=http://localhost:3000 scripts/perf/api-latency.k6.js
//
// Install k6 (binary — NOT an npm package):
//   macOS:  brew install k6
//   Linux:  https://grafana.com/docs/k6/latest/get-started/installation/
//   Docker: docker run --rm -i grafana/k6 run - < scripts/perf/api-latency.k6.js
//
// Thresholds: p95 < 200ms for all endpoints (test fails if exceeded)
//
// Output:
//   Green checkmarks = threshold passed
//   Red crosses      = threshold failed (investigate endpoint performance)
//
// CI integration:
//   k6 exits non-zero if any threshold fails — safe to use in CI pipelines.

import http from 'k6/http'
import { check, sleep } from 'k6'

export const options = {
  // 10 virtual users running for 30 seconds
  vus: 10,
  duration: '30s',

  thresholds: {
    // P95 latency must be under 200ms for each tagged endpoint
    'http_req_duration{endpoint:health}': ['p(95)<200'],
    'http_req_duration{endpoint:plugins}': ['p(95)<200'],

    // Overall check failure rate must stay low
    checks: ['rate>0.95'],
  },
}

export default function () {
  const base = __ENV.BASE_URL || 'http://localhost:3000'

  // --- Public endpoint: GET /api/health ---
  // Returns { status: 'ok', db: 'ok', timestamp: '...' }
  const healthRes = http.get(`${base}/api/health`, {
    tags: { endpoint: 'health' },
  })

  check(healthRes, {
    'health: status 200': (r) => r.status === 200,
    'health: body has status field': (r) => {
      try {
        const body = JSON.parse(r.body)
        return body.status !== undefined
      } catch {
        return false
      }
    },
  })

  // --- Public endpoint: GET /api/plugins ---
  // Returns array of plugin manifests (cached by Next.js — fast on repeated calls)
  const pluginsRes = http.get(`${base}/api/plugins`, {
    tags: { endpoint: 'plugins' },
  })

  check(pluginsRes, {
    'plugins: status 200': (r) => r.status === 200,
    'plugins: returns array': (r) => {
      try {
        const body = JSON.parse(r.body)
        return Array.isArray(body)
      } catch {
        return false
      }
    },
  })

  // Small sleep between iterations to avoid overwhelming local dev server
  sleep(0.1)
}

// =============================================================================
// AUTHENTICATED ENDPOINT TESTING
// =============================================================================
//
// The following endpoints require an active session cookie and CANNOT be tested
// with k6 without capturing a valid session token from a real browser login.
//
// Endpoints requiring authentication:
//   POST /api/executions          — enqueue a workflow execution
//   GET  /api/executions          — list execution history
//   GET  /api/executions/[runId]  — get single run status
//   POST /api/triggers            — create/update workflow triggers
//
// To test authenticated endpoints with k6:
//
// 1. Log in to Modular9 in a browser and capture the session cookie from DevTools:
//    Network tab → any request → Request Headers → Cookie: next-auth.session-token=...
//
// 2. Set the cookie value as an environment variable:
//    export SESSION_COOKIE="next-auth.session-token=eyJ..."
//
// 3. Add authenticated VU function to this script (example below):
//
// export function authenticatedVU() {
//   const base = __ENV.BASE_URL || 'http://localhost:3000'
//   const sessionCookie = __ENV.SESSION_COOKIE || ''
//
//   const params = {
//     headers: { Cookie: sessionCookie },
//     tags: { endpoint: 'executions-list' },
//   }
//
//   const res = http.get(`${base}/api/executions`, params)
//   check(res, {
//     'executions list: status 200': (r) => r.status === 200,
//   })
//
//   sleep(0.1)
// }
//
// Note: Session cookies expire. For CI, use a dedicated test user whose session
// can be programmatically created via the Auth.js signIn server action.
// This is deployment-specific and not implemented in this script.
//
// =============================================================================
