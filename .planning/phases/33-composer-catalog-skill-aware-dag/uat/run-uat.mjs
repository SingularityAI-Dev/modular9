#!/usr/bin/env node
// Phase 33 UAT driver — fires 4 prompts at the dev server's Composer endpoint
// and writes verbatim AgentResponse JSON per prompt for human PASS/FAIL review.
//
// Prereq:
//   1. `pnpm dev` running and Ready (server.log will show "Ready in ...")
//   2. The user (or guest in dev mode) has an NVIDIA NIM key stored in
//      Settings → API Keys. In dev with no UAT_SESSION_COOKIE, the API route
//      hits the GUEST_USER_ID fallback — guest needs the NIM key.
//
// Usage:
//   node run-uat.mjs
//   UAT_BASE=http://localhost:3000 node run-uat.mjs
//   UAT_SESSION_COOKIE='authjs.session-token=eyJ...' node run-uat.mjs
//
// Cookie note: this project is on Auth.js v5 (next-auth@^5 beta), whose default
// session cookie is `authjs.session-token` over HTTP and `__Secure-authjs.session-token`
// over HTTPS. UAT_SESSION_COOKIE is passed verbatim as the `Cookie` header — no
// name parsing — so any valid Cookie header value works (one or many cookies,
// semi-colon separated). Grab the live cookie from Chrome DevTools → Application
// → Cookies → http://localhost:3000.

import { writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const BASE = process.env.UAT_BASE ?? 'http://localhost:3000'
const COOKIE = process.env.UAT_SESSION_COOKIE ?? ''
const ENDPOINT = `${BASE}/api/dev-uat-composer`

const PROMPTS = [
  {
    file: '01-fintech-hero.json',
    label: 'Fintech hero section',
    prompt: 'Build a hero section for a fintech landing page',
    expect: 'Frontend specialist + design-md skill stacked',
  },
  {
    file: '02-blog-pipeline.json',
    label: 'Blog post pipeline',
    prompt: 'Create a daily blog post pipeline that researches a topic, writes a draft, and posts to my blog',
    expect: 'Multi-node chain: research/trends → strategy → writer → CMS',
  },
  {
    file: '03-youtube-thumbnail.json',
    label: 'YouTube transcript + thumbnail',
    prompt: 'Build me a workflow that takes a YouTube URL, extracts the transcript, summarizes it, and generates a thumbnail concept',
    expect: 'Transcript connector → writer/summarizer → thumbnail concept',
  },
  {
    file: '04-baseline-regression.json',
    label: 'Baseline regression (simple translate)',
    prompt: 'Translate this paragraph to French',
    expect: 'Single-node specialist (translate). Should NOT bloat into multi-node.',
  },
]

const __dirname = dirname(fileURLToPath(import.meta.url))

function log(...args) {
  console.log('[UAT]', ...args)
}

async function runOne({ file, label, prompt, expect }, idx) {
  const headers = { 'Content-Type': 'application/json' }
  if (COOKIE) headers['Cookie'] = COOKIE

  const t0 = Date.now()
  let res, json
  try {
    res = await fetch(ENDPOINT, {
      method: 'POST',
      headers,
      body: JSON.stringify({ prompt, nodes: [], edges: [] }),
    })
    json = await res.json()
  } catch (e) {
    json = { ok: false, error: e?.message ?? String(e), name: 'FetchError' }
    res = { status: 0 }
  }
  const totalMs = Date.now() - t0

  const record = {
    meta: {
      uat_index: idx + 1,
      label,
      prompt,
      expected: expect,
      endpoint: ENDPOINT,
      http_status: res.status,
      driver_total_ms: totalMs,
      ran_at: new Date().toISOString(),
    },
    result: json,
  }

  const outPath = join(__dirname, file)
  await writeFile(outPath, JSON.stringify(record, null, 2) + '\n', 'utf8')

  const ok = json?.ok === true
  log(`#${idx + 1} ${label} — http ${res.status} ${ok ? 'OK' : 'FAIL'} in ${totalMs}ms → ${file}`)
  if (!ok) log(`     error: ${json?.error ?? '(no message)'}`)
  return { ok, totalMs, label, file }
}

async function main() {
  log(`Endpoint: ${ENDPOINT}`)
  log(`Cookie: ${COOKIE ? '(set)' : '(none — relying on guest fallback in dev mode)'}`)
  log(`Running ${PROMPTS.length} prompts sequentially...`)
  log('')

  const summary = []
  for (let i = 0; i < PROMPTS.length; i++) {
    summary.push(await runOne(PROMPTS[i], i))
  }

  log('')
  log('=== Summary ===')
  for (const s of summary) {
    log(`  ${s.ok ? 'OK  ' : 'FAIL'}  ${s.totalMs.toString().padStart(6)}ms  ${s.label}`)
  }
  const failed = summary.filter((s) => !s.ok).length
  log('')
  if (failed === 0) {
    log('All 4 prompts captured. Hand back to orchestrator with "done".')
    process.exit(0)
  } else {
    log(`${failed}/${summary.length} prompt(s) failed at the HTTP layer. Review the JSON files for error details, then paste the error summary back to the orchestrator.`)
    process.exit(1)
  }
}

main().catch((e) => {
  console.error('[UAT] driver crashed:', e)
  process.exit(2)
})
