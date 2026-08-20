// Measures the /canvas route's client JS payload from a completed `pnpm build`.
// Next 16 no longer prints per-route First Load JS in the build output, so the
// remediation rubric (R4, audit 2026-08-20) measures it here instead: every
// static chunk referenced by the canvas page's client-reference manifest plus
// the shared rootMainFiles, raw and gzipped.
//
// Usage: pnpm build && node scripts/measure-canvas-bundle.mjs
//
// CONSERVATIVE metric: the client-reference manifest lists every client-module
// chunk the route can reach, INCLUDING next/dynamic lazy chunks that do not
// load until first use. The number therefore understates the real first-load
// improvement from lazy-loading; browser-measured network transfer is the
// ground truth (captured in the evidence report).
import fs from "node:fs"
import zlib from "node:zlib"

const manifestPath = ".next/server/app/(platform)/canvas/page_client-reference-manifest.js"
const src = fs.readFileSync(manifestPath, "utf8")
const chunks = new Set(src.match(/static\/chunks\/[^"']+\.js/g) ?? [])

const buildManifest = JSON.parse(fs.readFileSync(".next/build-manifest.json", "utf8"))
for (const f of buildManifest.rootMainFiles) chunks.add(f)

let raw = 0
let gz = 0
let counted = 0
for (const chunk of chunks) {
  let buf
  try {
    buf = fs.readFileSync(`.next/${chunk}`)
  } catch {
    continue // chunk names can appear in the manifest without a file on disk
  }
  raw += buf.length
  gz += zlib.gzipSync(buf).length
  counted++
}

console.log(`canvas client chunks: ${counted}`)
console.log(`raw KB: ${(raw / 1024).toFixed(0)}`)
console.log(`gzip KB: ${(gz / 1024).toFixed(0)}`)
