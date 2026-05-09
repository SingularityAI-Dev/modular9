# Modular9 Handover Report — 2026-04-24 (05:30 SAST)

**Session scope:** Environment cleanup, BYOK recovery, 5 UX bug fixes shipped, Phase 31 validated, **filter bug root cause identified via static analysis.**

**Repo:** `SingleSourceStudios/modular9` (local: `/Users/rainierpotgieter/development/modular9`)
**Production:** https://modular9.vercel.app
**Worker:** https://modular9-worker.onrender.com (/health)
**Latest commit on main:** `a9819a5` (SSE staleness fix for tab refocus)

---

## 1. Commit chain this session (7 commits on main)

| Commit | Message |
|---|---|
| `f980e0e` | chore: WhatsApp executor comment — Baileys QR, not Business Cloud API |
| `de2ca66` | fix: enrich PATH for execFile in claude-code connector to cover NVM-managed binaries |
| `(local)` | `improve-prompt` pinned to `meta/llama-3.3-70b-instruct` (also needs confirming on disk — Claude Code made the swap, verify it was committed) |
| `597386f` | fix: stop button cancellation — cancel route publishes run:cancelled, handleStop optimistic UI |
| `a9819a5` | fix: recover stalled SSE streams on tab refocus via staleness check (use-execution-stream.ts) |

Phase 31 HUMAN-UAT was implicitly validated in a prod run — DB record for run `97b70a4d-99e4-4630-847a-0daa39fe45f9` contains a real summary column written by the summarizer. Mark Plan 31-04 as passed.

---

## 2. What was fixed (in order they were encountered)

### 2.1 WhatsApp QR timeout bug — NOT ACTUALLY A BUG
Diagnostic logs showed full pair+connect cycle working: QR render → scan → `creds.update me=27690424179` → `stream errored code=515` (normal Baileys restart-after-pair) → shouldReconnect=true → `connection=open` → `status=connected`. 38 seconds total. `[wa-diag]` logging was stripped, stale "Business Cloud API" comment at connector-executor.ts:3105 fixed to "Baileys QR".

### 2.2 `claude` CLI "not found" in Claude Code connector
`claude` lived at `/Users/rainierpotgieter/Library/Application Support/Herd/config/nvm/versions/node/v22.22.2/bin/claude`. Worker process's PATH didn't include that NVM bin dir. Fix: prepend `dirname(process.execPath)` to PATH before `execFileAsync('claude', ...)`. Applied to both executor call site and Test Connection probe. Shipped `de2ca66`.

### 2.3 ENCRYPTION_KEY missing
`.env.local` had empty `ENCRYPTION_KEY=` (malformed line, length 0 after dotenv parse). Regenerated via `openssl rand -hex 32`, appended to .env.local. **Side effect: wiped all DB-stored BYOK ciphertext.** User re-entered NVIDIA. OpenAI/Anthropic/Gemini/OpenRouter keys also need re-entering when used.

### 2.4 improve-prompt returning NVIDIA 502 / 404
- 502 on `nvidia/llama-3.3-nemotron-super-49b-v1` — genuine upstream NIM hiccup
- 404 on nemotron-ultra-253b — wrong slug (Ultra is `nvidia/llama-3.1-nemotron-ultra-253b-v1`, note 3.1 not 3.3)
- Fix: pinned improve-prompt.ts to `meta/llama-3.3-70b-instruct` (same model Phase 31 uses for summarizer — stable, non-reasoning)

### 2.5 Worker on wrong Redis
`pnpm worker:dev` fell back to `localhost:6379` because the script doesn't load `.env.local` like `next dev` does. Worker logs read `Redis target: localhost:6379 (local)` while Vercel enqueued to Upstash. Workaround applied: `set -a && source .env.local && set +a && pnpm worker:dev`. Permanent fix pending — see §5.

### 2.6 Stop button not cancelling
Diagnosis showed cancel pub/sub wiring was correct end-to-end, but the UI waited passively for SSE `run:cancelled` which depends on worker successfully publishing after abort.

Fix `597386f` shipped two layers:
- **Layer A:** cancel route now publishes `run:cancelled` on `run:${runId}` AND RPUSHes to events list (authoritative from cancel side)
- **Layer B:** `handleStop` in canvas-shell.tsx optimistically sets `runActive=false` so button flips to "Run" instantly on confirm
- Worker publish kept as defensive redundancy

Verified working end-to-end.

### 2.7 SSE connection freezing when tab backgrounded
Chrome throttles background tabs at kernel level. TCP pauses but `EventSource.readyState` stays at OPEN — `onerror` never fires. Previous `onVisible` handler only triggered `catchUpWithRetry()` when `isDead` (readyState === CLOSED), so frozen-but-open connections stayed stuck forever.

Fix `a9819a5` shipped:
- Added `lastEventReceivedAtRef`, updated on every applied event + connected event
- `STALENESS_THRESHOLD_MS = 3000` (3 second threshold)
- `onVisible` triggers catchUp if `isDead || isStale`
- `catchUp()` explicitly closes zombie EventSource before fetching `/state`
- `console.debug('[exec-stream] forcing catch-up: stale')` for diagnostics

**Not yet user-tested.** First task next session: hard-refresh, run long workflow, switch tab 60s, return, verify catch-up works.

---

## 3. THE BIG ONE — Filter bug root cause (DIAGNOSED, NOT YET PATCHED)

User's theory (verified against code): filter handoff breaks on **multi-parent fan-in**. Single-line workflows work. Any node with >1 incoming edge silently loses data.

### Code location
`src/workers/execution.worker.ts` lines 388-401, join-node branch:

```javascript
} else {
  // Join node: multiple predecessors
  const parts: string[] = []
  for (const inEdge of incomingEdges) {
    const filteredForThisTarget = filteredInputs.get(node.id)  // ← BUG
    const rawFromSource = nodeOutputs.get(inEdge.source)
    if (filteredForThisTarget != null) {
      parts.push(filteredForThisTarget)  // ← same value N times
    } else if (rawFromSource != null) {
      parts.push(rawFromSource)
    }
  }
  nodeInput = parts.length > 0 ? parts.join("\n\n") : null
}
```

`filteredInputs` is populated at line 651:
```javascript
filteredInputs.set(outEdge.target, filterResult.filteredOutput)
```

`filteredInputs` is `Map<targetNodeId, string>` — keyed by **target node**, not by **edge**. For a node with N parents, only the last filter written for that target survives. The other N-1 parents' filtered content is silently discarded. Filter fast-path on empty upstream (the "upstream-empty" passthrough from Fix A+C in commit `54cd456`) returns empty string but still populates the map, so join nodes get empty strings pushed multiple times.

Matches user's symptom: "filters had no in, no out, specialist plugins got no input" — on multi-parent workflows only.

### Proposed fix (NOT YET APPROVED)
Change `filteredInputs` from `Map<targetNodeId, string>` to `Map<edgeId, string>`:
1. Population (line 651): `filteredInputs.set(outEdge.id, filterResult.filteredOutput)`
2. Single-parent branch (line 384-387): `filteredInputs.get(inEdge.id) ?? nodeOutputs.get(inEdge.source)`
3. Join-node branch (line 388-401): iterate `incomingEdges`, for each inEdge use `filteredInputs.get(inEdge.id) ?? nodeOutputs.get(inEdge.source)`

Diagnostic prompt for Claude Code already drafted and in user's clipboard — see §6.

### Why it wasn't caught before
Phase 21 added multi-parent DAG support visually, but the `filteredInputs` data structure dates from before that — it was designed when edges were always target-unique (single-parent only). When fan-in arrived, nothing updated the keying strategy. Explains user's observation that filters worked for weeks before Phase 21.

---

## 4. Environment state at session end

| Process | Status |
|---|---|
| `pnpm dev` | Running on :3000 (PID 38474), logged to `/tmp/m9-dev.log` |
| `pnpm worker:dev` | Running on :3001 (PID 38475), Redis = Upstash TLS, logged to `/tmp/m9-worker.log` |
| ENCRYPTION_KEY | Fresh 64-hex value in `.env.local`. **MUST be added to user's password manager.** |
| NVIDIA BYOK | Re-entered, working (verified by improve-prompt success) |
| OpenAI / Anthropic / Gemini / OpenRouter BYOK | Pre-rotation ciphertexts undecryptable. Re-enter when next used. |
| Git branch | `main`, clean (untracked: `.claude/scheduled_tasks.lock`, `docs/handovers/handover-agwa.md`, `docs/handovers/modular9-handover-2026-04-21.md`, and this file post-add) |

---

## 5. Outstanding work (priority order)

### 5.1 FIRST TEST: SSE staleness fix (`a9819a5`)
Hard-refresh canvas, run workflow that takes 30s+, switch tab 60s, return. Verify:
- Console shows `[exec-stream] forcing catch-up: stale`
- UI reflects actual run state within 3s of refocus
- No stuck "Running" state

### 5.2 CRITICAL: Ship filter bug fix
Send the diagnostic prompt (see §6). Get findings report. Approve exact patch. Ship. Test with:
- Simple 3-parent fan-in workflow (first)
- Cathy — Medical Communications template (validation)

### 5.3 Package.json script hardening (prevent recurrence)
Change `package.json` scripts to load `.env.local` explicitly:
```json
"dev": "tsx --env-file=.env.local ... (or next dev equivalent)",
"worker:dev": "tsx --env-file=.env.local --watch src/workers/execution.worker.ts",
"worker": "tsx --env-file=.env.local src/workers/execution.worker.ts"
```
Prevents the "worker on wrong Redis" silent failure class of bug.

### 5.4 Production BYOK rotation
After `ENCRYPTION_KEY` change locally, prod BYOK ciphertexts are now undecryptable too. Sequence:
1. Set new `ENCRYPTION_KEY` in Vercel env vars
2. Set same `ENCRYPTION_KEY` in Render env vars
3. Redeploy both
4. User re-enters BYOK keys at modular9.vercel.app/settings/api-keys

### 5.5 Phase 32 UAT
Retry / Pin / Improve-Prompt shipped but not user-tested beyond improve-prompt. Full Phase 32 UAT after filter bug lands.

### 5.6 Improve-prompt model swap commit
Verify the `meta/llama-3.3-70b-instruct` swap for improve-prompt.ts was actually committed on `main`. If only local edit, needs commit + push.

---

## 6. Diagnostic prompt for filter bug (READY TO SEND)

```
/gsd:debug

## What
Fix multi-parent fan-in filter handoff bug. Root cause identified in static analysis.

## Root cause
src/workers/execution.worker.ts lines 388-401 — the join-node path (incomingEdges.length > 1) reads filteredInputs.get(node.id) INSIDE the loop over incomingEdges, returning the same value for every iteration.

filteredInputs is populated at line 651: `filteredInputs.set(outEdge.target, filterResult.filteredOutput)` — keyed by TARGET node id, not by edge id. So for a node with N parents, only one filter output survives — whichever edge was last processed. The other N-1 parents' filtered content is silently lost.

When the late-bound filter produced empty string (which happens when upstream output is empty due to cascade), the join node gets ONE empty string pushed N times, resulting in an empty input to the specialist. Explains user's symptom: "filters had no input, no output, specialists got no input."

Single-parent flows work because the loop iterates once — the 1:1 map key collision doesn't matter.

## Fix
Change filteredInputs from Map<targetNodeId, string> to Map<edgeId, string>:
1. When populating (line 651): `filteredInputs.set(outEdge.id, filterResult.filteredOutput)`
2. Single-parent branch (line 384-387): `filteredInputs.get(inEdge.id) ?? nodeOutputs.get(inEdge.source)`
3. Join-node branch (line 388-401): iterate incomingEdges, for each inEdge use `filteredInputs.get(inEdge.id) ?? nodeOutputs.get(inEdge.source)`

Grep for all other reads of filteredInputs to make sure none are missed.

## Constraints
- Per-edge keying is the only correct model — edges are the unit of filtering
- No breaking changes to SSE event shape
- Report findings BEFORE patching — confirm the bug location and propose exact patch, I'll approve

## Success Criteria
- Cathy template workflow (multi-parent fan-in) produces real input for every node
- Single-parent workflows continue to work
- Filters showing "no in, no out" in the UI get populated correctly
```

---

## 7. Gotchas learned this session

- **`tsx --watch` does not always reload on `git pull`.** If tsx's watcher misses a file change (git pull rewrites many files fast), worker runs stale code. Cold-restart after pulls.
- **Chrome background-tab SSE throttling** presents as `readyState === OPEN` but TCP paused. Can't detect via `onerror`. Must use staleness heuristic (last-event-age) on visibility change.
- **`pnpm worker:dev` does not auto-load `.env.local`** the way `next dev` does. Must `source .env.local` in the launching shell OR add `--env-file=.env.local` to tsx args.
- **Two `next dev` servers fighting for :3000** happens silently — second one spawns on a fallback port and doesn't warn loud enough. Always check `lsof -ti:3000` before restarting.
- **Baileys `stream errored code=515` after QR scan is NORMAL.** It's the forced restart after pairing credentials are accepted. Reconnect handler must see this as `shouldReconnect=true`.
- **NVIDIA NIM model slugs** live at `GET https://integrate.api.nvidia.com/v1/models` — use this endpoint to verify slugs before debugging "not found" errors. Nemotron Ultra 253B is `nvidia/llama-3.1-...` (3.1, not 3.3).

---

## 8. User context

- Session ran from ~23:00 to 05:30 SAST (6.5 hours, 7 commits, filter bug diagnosed)
- Solo technical founder in Durban, ZA — uses Claude Code for all dev via GSD framework
- Frustration point this session: "workflows that ran 9 hours ago worked, now they don't." Root cause was environmental (ENCRYPTION_KEY wipe + worker on wrong Redis), not regression. Resolved.
- Filter bug is the v1.5 critical blocker. User had correct intuition ("fan-in multi-parent is when it broke, started after Phase 21") — static analysis confirmed it.
- After filter fix + Cathy template validation, v1.5 can be closed and Phase 33 planning can start.

---

## 9. For the next Claude chat — start here

1. Read this report. Don't re-diagnose ground already covered.
2. Ask user to run the SSE tab-focus test from §5.1 if not done yet. 30 seconds.
3. Send the diagnostic prompt from §6 to Claude Code.
4. Wait for findings report. Confirm the fix is byte-accurate against the proposal. Approve.
5. After ship: user tests with a fresh 3-parent fan-in workflow first, then Cathy template.
6. If fan-in fix works: mark v1.5 filter bug closed, update master instructions Known Gotchas to include "multi-parent filteredInputs must key by edge id, not target id".
7. Then: package.json env-file hardening (§5.3), prod BYOK rotation (§5.4), Phase 32 UAT (§5.5).

No scope creep. v1.5 close-out is the target.
