# Modular9 — Full Diagnostic Report

> Generated: 2026-04-09  
> Scope: NVIDIA model-not-found bug, all fixes attempted, codebase architecture, outstanding issues

---

## 1. Project Architecture

Modular9 is a visual AI workflow builder. Users wire specialist nodes on a React Flow canvas; each node is an AI agent with a plugin, skill, and model. Workflows execute as DAGs.

### Deployment Stack

```
Browser (Next.js 15 on Vercel)
  ↓  POST /api/executions
Vercel API Route (executions/route.ts)
  ↓  enqueues BullMQ job via Upstash Redis
Render Worker (BullMQ, free tier, Oregon)
  ↓  agent-runner.ts per node
NVIDIA NIM API (direct fetch, not AI SDK)
  ↓  SSE events via Redis pub/sub back to browser
```

### Key Files

| File | Role |
|------|------|
| `src/app/api/executions/route.ts` | Enqueue endpoint — Vercel-side sanitization, creates `executionHistory` record |
| `src/lib/execution/agent-runner.ts` | Per-node runner — model resolution, system prompt assembly, calls LLM gateway |
| `src/lib/execution/llm-gateway.ts` | Direct fetch to NVIDIA NIM; AI SDK for OpenAI/Anthropic |
| `src/lib/execution/error-normalizer.ts` | Maps raw API errors to user-readable messages |
| `src/actions/credentials.ts` | `getDefaultModel()` — reads + migrates user's DB default; **never called from worker** |
| `src/components/canvas/nodes/specialist-node.tsx` | Node UI — plugin/skill/model tabs, `SUPPORTED_MODEL_GROUPS` |

---

## 2. The Core Bug: NVIDIA Model Not Found

### Error chain

```
agent-runner.ts resolves model string
  → callLLM() in llm-gateway.ts
    → direct fetch to https://integrate.api.nvidia.com/v1/chat/completions
      → HTTP 404 response
        → Error object: { status: 404, provider: "nvidia" }
          → error-normalizer.ts line 162:
            "NVIDIA model not found. The selected model may be unavailable — try a different model in Settings."
```

### Original root cause

On `7c1dd79`, the default model was switched to `nemotron-3-super-120b-a12b`. This model does not exist on NVIDIA NIM (returns 404). It was immediately reverted on `79b01d1`, but nodes and user DB rows persisted with the broken string. Every subsequent run involving a node that had this string saved — or a user whose DB default was this string — would fail.

---

## 3. All Fixes Attempted (Chronological)

### Fix 1 — `79b01d1` — Revert default model
**What:** Changed `DEFAULT_MODEL` back to `nvidia/llama-3.1-nemotron-70b-instruct`.  
**Why it didn't fully fix it:** Nodes already persisted with `nemotron-3-super-120b-a12b` in their `selectedModel` field continued to fail. DB rows for users still had the bad string.

---

### Fix 2 — `2b1cc21` — Model sanitization at enqueue
**What:** Added `BROKEN_MODELS` set in `executions/route.ts`. At enqueue time, if a node's `selectedModel` is in the set, it's nulled out before the job is pushed.

```ts
const BROKEN_MODELS = new Set(["nemotron-3-super-120b-a12b"])
// nodes.map: if selectedModel in BROKEN_MODELS → set to null
```

**Why it didn't fully fix it:**  
- Only catches `nemotron-3-super-120b-a12b` — no other bad strings.
- Doesn't fix nodes that have any other broken model persisted.
- Doesn't fix the user's DB `defaultModel` — if the DB default is bad, the worker still resolves it after the null is passed through.

---

### Fix 3 — `635a04a` — KNOWN_VALID_MODELS + credentials.ts migration
**What:**  
1. Added `KNOWN_VALID_MODELS` Set in `agent-runner.ts` — if `selectedModel` is truthy but not in the set, treat it as missing and fall back to DB default.  
2. Added `OUTDATED_DEFAULTS` in `credentials.ts` → migrates `nemotron-3-super-120b-a12b` DB rows to `nvidia/llama-3.1-nemotron-70b-instruct`.

**Why it didn't fully fix it:**  
- `credentials.ts` `getDefaultModel()` is a Next.js server action. **It requires an HTTP session and is never called from the BullMQ worker.** The worker does its own raw DB query — it bypasses the migration entirely.
- If the user's DB `defaultModel` was `nemotron-3-super-120b-a12b`, the worker read it raw and sent it to NVIDIA.

---

### Fix 4 — `3e8b1aa` — Worker-side DB defaultModel migration
**What:** Added `OUTDATED_DB_DEFAULTS` inline in `agent-runner.ts` fallback block. When the raw DB value is in the set, remap to `DEFAULT_MODEL` and persist the fix back to the DB.

```ts
const OUTDATED_DB_DEFAULTS = new Set([
  "gpt-4o-mini",
  "meta/llama-3.3-70b-instruct",
  "nemotron-3-super-120b-a12b",
])
// if resolvedDefault in set → DEFAULT_MODEL, persist back
```

**Why it didn't fully fix it:**  
- `DEFAULT_MODEL` was still `nvidia/llama-3.1-nemotron-70b-instruct`.
- That model **also appears to be 404ing on NVIDIA NIM** as of this session.
- So the migration ran (or will run on redeploy) and set the model to something that also fails.
- Additionally, `nvidia/llama-3.1-nemotron-70b-instruct` is **still in `KNOWN_VALID_MODELS`** — meaning any node with this string persisted SKIPS the fallback block entirely and goes straight to NVIDIA as-is.

---

### Fix 5 — `ec19ef8` — Change DEFAULT_MODEL to nemotron-super-49b
**What:**  
- `DEFAULT_MODEL` = `nvidia/llama-3.3-nemotron-super-49b-v1` in `agent-runner.ts`  
- `nvidia/llama-3.1-nemotron-70b-instruct` added to `OUTDATED_DB_DEFAULTS` in `agent-runner.ts`  
- Same changes mirrored in `credentials.ts`

**Current status:** Pushed to GitHub (`ec19ef8`). Render has `autoDeploy: true` on branch `main` — redeploy should be in progress or pending.

**Why it may still not fix it:**  
1. **Render hasn't redeployed yet** — free tier deploys can lag. The running worker is still on old code.
2. **`KNOWN_VALID_MODELS` still includes `nvidia/llama-3.1-nemotron-70b-instruct`** — nodes persisted with this string bypass ALL migration logic. They match the `KNOWN_VALID_MODELS` check, skip the fallback block, and go directly to NVIDIA NIM.
3. **`executions/route.ts` BROKEN_MODELS is still only `["nemotron-3-super-120b-a12b"]`** — `nvidia/llama-3.1-nemotron-70b-instruct` is not caught at enqueue time.

---

## 4. Structural Problem: Three Sanitization Layers Out of Sync

There are now THREE separate places model validation happens, maintained independently:

```
Layer 1: executions/route.ts — BROKEN_MODELS (enqueue, Vercel)
  Contains: ["nemotron-3-super-120b-a12b"]
  Missing: "nvidia/llama-3.1-nemotron-70b-instruct"

Layer 2: agent-runner.ts — KNOWN_VALID_MODELS (worker, node selectedModel check)
  Contains: ~45 models INCLUDING "nvidia/llama-3.1-nemotron-70b-instruct"
  Problem: nemotron-70b is in this set → passes through → 404s

Layer 3: agent-runner.ts — OUTDATED_DB_DEFAULTS (worker, DB fallback only)
  Contains: nemotron-3-super-120b-a12b, nemotron-70b (as of ec19ef8)
  Problem: only reached when selectedModel is null/invalid; nodes with 
           nemotron-70b persisted never reach this block

Layer 0: credentials.ts — OUTDATED_DEFAULTS (API routes only, never called from worker)
  Irrelevant to the actual failure path
```

**The smoking gun:** `nvidia/llama-3.1-nemotron-70b-instruct` is simultaneously:
- In `KNOWN_VALID_MODELS` (treated as valid, bypasses migration)
- In `OUTDATED_DB_DEFAULTS` (treated as outdated, should be migrated)

These two sets are logically contradicting each other. A model cannot be both valid and outdated.

---

## 5. The Exact Failure Path Right Now

**Scenario A: nodes on "Use default model" (selectedModel = null)**

```
selectedModel = null
→ enters fallback block (condition: !selectedModel)
→ raw DB query → returns users.defaultModel
  → if DB has "nvidia/llama-3.1-nemotron-70b-instruct":
      → in OUTDATED_DB_DEFAULTS (ec19ef8) → remap to nemotron-super-49b ✓
      → BUT: only if Render has redeployed ec19ef8
  → if Render is still on old code (3e8b1aa):
      → nemotron-70b NOT in OUTDATED_DB_DEFAULTS
      → resolvedDefault = "nvidia/llama-3.1-nemotron-70b-instruct"
      → NVIDIA NIM → 404 → "NVIDIA model not found" ✗
```

**Scenario B: nodes have "nvidia/llama-3.1-nemotron-70b-instruct" persisted**

```
selectedModel = "nvidia/llama-3.1-nemotron-70b-instruct"
→ truthy? YES
→ in KNOWN_VALID_MODELS? YES (nemotron-70b is still in the set)
→ condition (!selectedModel || !KNOWN_VALID_MODELS.has(selectedModel)) = FALSE
→ SKIPS fallback block entirely
→ passes "nvidia/llama-3.1-nemotron-70b-instruct" to callLLM()
→ NVIDIA NIM → 404 → "NVIDIA model not found" ✗
```

**This is almost certainly Scenario B.** The YouTube Scripts node (and possibly others) likely have `nvidia/llama-3.1-nemotron-70b-instruct` persisted in the workflow's canvas JSON in the DB, left over from when that was the active default. The "Use default model" feature was only added today — existing nodes that were never explicitly touched still carry the old persisted value.

---

## 6. Why the Render Worker Adds Complexity

The BullMQ worker on Render free tier introduces a deployment gap:
- Code pushed to GitHub does not instantly run in the worker
- Render auto-deploys on push to `main`, but free tier can take 2–5 minutes or more
- During that window, the old worker code is still processing jobs
- Every fix requires a Render redeploy to take effect — there's no hot reload

This means even a correct fix can appear broken for several minutes after commit. The current session has seen this multiple times: fix committed, user immediately retests, still fails.

---

## 7. What the LLM Gateway Actually Does

`llm-gateway.ts` uses direct `fetch` (not AI SDK) for NVIDIA NIM:

```ts
const response = await fetch("https://integrate.api.nvidia.com/v1/chat/completions", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "Authorization": `Bearer ${apiKey}`,
  },
  body: JSON.stringify({
    model: model,  // ← whatever string agent-runner resolved
    messages: [...],
    max_tokens: maxOutputTokens,
    temperature: 0.1,
    stream: false,
  }),
})

if (!response.ok) {
  const err = new Error(`NVIDIA API Error (${response.status}): ${errorText}`)
  err.status = response.status
  err.provider = "nvidia"
  throw err  // ← propagates to error-normalizer
}
```

There is no model validation at the gateway level — it sends whatever string it receives. A 404 means the model string was not recognized by NVIDIA NIM's API.

---

## 8. Provider Routing

`inferProvider()` in `llm-gateway.ts`:
- `claude*` → anthropic
- `gpt*`, `o1`, `o3` → openai
- `nvidia/*`, `deepseek*`, `meta/*`, `mistralai/*`, `qwen/*`, `*nemotron*` → **nvidia**
- Fallback → openai

Note: `google/gemma-*` models in the UI list route to `nvidia` (via NVIDIA NIM hosting), not Google directly. `gemini-*` would fall through to openai (likely broken — no Gemini provider configured).

---

## 9. Other Observed Issues (This Session)

### Data Analyst outputting video scripts

The Data Analyst node is producing fully formed video scripts with visualization specs — work that belongs to the YouTube Scripts node two hops downstream. Root cause: the user's workflow input prompt says "create a 2 minute video on..." and the Data Analyst's plugin system prompt / skill does not strongly constrain it to analysis-only output. The node is completing the user's request literally rather than interpreting it through its domain role.

Fix direction: tighten the Data Analyst plugin's `plugin.json` `systemPrompt` to explicitly forbid output formats that belong to other node types (scripts, narrative, finalized deliverables) and restrict it to structured data, statistics, and insights only.

### Sidebar white block regression

Code-heavy outputs in the right-hand sidebar output panel render as a white block. This has been fixed twice (commits `9eaec35` and `d46fee8`) and regressed both times. The fix is fragile — likely a Tailwind dark mode / iframe background interaction. Tracked in project memory.

### Enqueue-side BROKEN_MODELS list stale

`executions/route.ts` only lists `["nemotron-3-super-120b-a12b"]`. As additional models become defunct, this list must be manually updated. It is a second maintenance surface alongside `KNOWN_VALID_MODELS` and `OUTDATED_DB_DEFAULTS` in `agent-runner.ts`.

---

## 10. Complete Fix Required (Not Applied — Awaiting Instruction)

The following changes are needed to fully close the model bug:

**1. Remove `nvidia/llama-3.1-nemotron-70b-instruct` from `KNOWN_VALID_MODELS` in `agent-runner.ts`**  
It cannot be both valid and outdated. Removing it ensures any node with this persisted string enters the fallback block and gets remapped.

**2. Add `nvidia/llama-3.1-nemotron-70b-instruct` to `BROKEN_MODELS` in `executions/route.ts`**  
Catch it at enqueue time so the worker sees `null` and falls back cleanly, even before the `OUTDATED_DB_DEFAULTS` logic runs.

**3. Verify `nvidia/llama-3.3-nemotron-super-49b-v1` actually responds on NVIDIA NIM**  
Every previous "default model" fix has assumed the target model is available. If `nemotron-super-49b-v1` is also 404ing, the bug will persist regardless of migration logic. This needs a live test against the NVIDIA NIM API.

**4. Consider a single source of truth for bad models**  
All four sanitization layers (BROKEN_MODELS, KNOWN_VALID_MODELS, OUTDATED_DB_DEFAULTS, OUTDATED_DEFAULTS) should derive from one shared constant or at minimum be a single file — `src/lib/execution/model-registry.ts` or similar. The current distributed maintenance is how bugs persist.

---

## 11. Summary of Commits This Session

| Commit | Change | Outcome |
|--------|--------|---------|
| `d620cb7` | Expanded NIM model list in UI (~45 models) | UI only, no execution fix |
| `2b1cc21` | Enqueue sanitization + white iframe + NIM models | Partial — only `nemotron-3-super-120b-a12b` caught |
| `635a04a` | KNOWN_VALID_MODELS + credentials.ts migration | Missed worker DB path |
| `e3cbf33` | Docs | — |
| `20eb3e2` | Error double-wrap fix | Unrelated — error display bug |
| `79b01d1` | Revert default model | First attempt, incomplete |
| `3e8b1aa` | Worker DB defaultModel migration | Correct mechanism, wrong target model |
| `2815034` | "Use default model" sentinel + dropdown height | UI improvement |
| `ec19ef8` | Change DEFAULT_MODEL to nemotron-super-49b | Correct — pending Render redeploy; KNOWN_VALID_MODELS still wrong |
| `e7b88b3` | CLAUDE.md rules + project memory | Process improvement |

---

## 12. Current Deployed State

| Layer | What's running |
|-------|---------------|
| Vercel (Next.js) | `ec19ef8` — latest |
| Render worker | Unknown — auto-deploy triggered but may not have completed |
| User DB `defaultModel` | Unknown — may be `nemotron-3-super-120b-a12b` (original), `nvidia/llama-3.1-nemotron-70b-instruct` (migrated by a previous fix run), or something else |
| Node canvas data in DB | Likely has `nvidia/llama-3.1-nemotron-70b-instruct` persisted on YouTube Scripts and possibly other nodes from when that was the active default |
