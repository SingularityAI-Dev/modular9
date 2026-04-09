---
status: awaiting_human_verify
trigger: "YouTube Scripts node throws NVIDIA model not found error on every run"
created: 2026-04-09T00:00:00Z
updated: 2026-04-09T00:00:00Z
---

## Current Focus

hypothesis: CONFIRMED — agent-runner.ts fallback reads `users.defaultModel` via raw DB query (line 198-200), bypassing `getDefaultModel()`'s OUTDATED_DEFAULTS migration. When all nodes are set to "Use default model" (selectedModel=null), the raw DB value `nemotron-3-super-120b-a12b` is loaded and used directly. The fix must inline the OUTDATED_DEFAULTS check in agent-runner.ts since getDefaultModel() cannot be called in a worker context (it requires a session via getSessionUserId()).
test: Read agent-runner.ts lines 197-203 — confirmed raw DB read with no OUTDATED_DEFAULTS guard
expecting: Fix: add OUTDATED_DEFAULTS Set to agent-runner.ts fallback block; when raw defaultModel is in the set, replace it with DEFAULT_MODEL and persist the update.
next_action: Apply fix to agent-runner.ts lines 197-203

## Symptoms

expected: YouTube Scripts node runs successfully using the default NVIDIA model
actual: Run Error — "NVIDIA model not found. The selected model may be unavailable — try a different model in Settings." shown both as a run-level error and a node-level error
errors: "NVIDIA model not found. The selected model may be unavailable — try a different model in Settings."
reproduction: Open the canvas, run the YouTube Scripts node
started: After model was changed from nvidia/llama-3.1-nemotron-70b-instruct to nemotron-3-super-120b-a12b (which returns 404). Default reverted in code but nodes saved with broken model still have it in persisted state.

## Eliminated

(none yet)

## Evidence

- timestamp: 2026-04-09T00:01:00Z
  checked: agent-runner.ts lines 105-113
  found: Model fallback only triggers when `!nodeData.selectedModel` (falsy). A persisted string like `nemotron-3-super-120b-a12b` is truthy so fallback never runs.
  implication: Nodes saved with the bad default bypass the fallback entirely and pass the invalid model string to the LLM gateway.

- timestamp: 2026-04-09T00:01:30Z
  checked: llm-gateway.ts lines 93-133
  found: NVIDIA path sends the model string as-is to the API. A 404 response creates an Error with `err.status = 404` and `err.provider = "nvidia"`.
  implication: The 404 error surfaces to error-normalizer with status=404 and provider=nvidia, matching line 162 which returns "NVIDIA model not found..." message.

- timestamp: 2026-04-09T00:02:00Z
  checked: error-normalizer.ts line 162
  found: `if (status === 404 && provider === "nvidia")` → returns the user-visible "NVIDIA model not found" error.
  implication: This is the exact error path observed by the user. Confirms the chain: bad persisted model → truthy → no fallback → NVIDIA 404 → normalizer → user message.

- timestamp: 2026-04-09T00:02:30Z
  checked: credentials.ts lines 232-242
  found: `getDefaultModel()` already does silent migration for `gpt-4o-mini` and `meta/llama-3.3-70b-instruct` but does NOT migrate `nemotron-3-super-120b-a12b`. The user's DB defaultModel might still be the bad value if they had it set.
  implication: Two-layer fix needed: (1) agent-runner.ts must validate selectedModel against supported list; (2) credentials.ts migration must also cover `nemotron-3-super-120b-a12b`.

- timestamp: 2026-04-09T00:03:00Z
  checked: specialist-node.tsx SUPPORTED_MODELS constant (lines 59-73)
  found: SUPPORTED_MODELS in the UI component is a const array of objects with `value` and `label`. agent-runner.ts defines its own `DEFAULT_MODEL` but has no reference to the UI's supported list.
  implication: Fix in agent-runner.ts should use a simple inline list of known-valid model values or just check against the specific bad model string. The cleanest approach is to define a KNOWN_VALID_MODELS set in agent-runner or check if model is in the supported set.

- timestamp: 2026-04-09T00:03:30Z
  checked: inferProvider() in llm-gateway.ts line 33
  found: `model.includes("nemotron")` → routes to NVIDIA. So `nemotron-3-super-120b-a12b` is routed to NVIDIA correctly — it just doesn't exist there.
  implication: The model string is syntactically "valid" enough to be routed, it just 404s. This confirms the fix must be a semantic validation against a known-good list.

- timestamp: 2026-04-09T01:00:00Z
  checked: agent-runner.ts lines 191-203 (the fallback block) and getDefaultModel() in credentials.ts
  found: When selectedModel is null, agent-runner does a raw DB query `db.select({ defaultModel: users.defaultModel })`. This bypasses getDefaultModel() entirely. getDefaultModel() has the OUTDATED_DEFAULTS migration but requires a session via getSessionUserId() — it CANNOT be called from a worker. The route.ts sanitizer clears the persisted bad model string to null on enqueue, but the DB default is still `nemotron-3-super-120b-a12b`, so the raw fallback read returns the same bad model.
  implication: The actual root cause is the raw DB read in agent-runner.ts not applying OUTDATED_DEFAULTS logic. The fix already applied (KNOWN_VALID_MODELS check) covers stale persisted selectedModel values, but DOES NOT cover the case where the DB defaultModel itself is bad. Fix needed: inline an OUTDATED_DEFAULTS guard in the fallback block.

## Resolution

root_cause: >
  When all nodes are set to "Use default model" (selectedModel=null), agent-runner.ts
  falls back to a raw DB query for users.defaultModel (lines 207-208). This raw query
  bypasses getDefaultModel() in credentials.ts, which contains the OUTDATED_DEFAULTS
  migration for "nemotron-3-super-120b-a12b". getDefaultModel() cannot be called from
  the BullMQ worker context because it requires an HTTP session via getSessionUserId().
  
  The flow: route.ts sanitizes persisted bad model string → null. agent-runner sees
  null → reads DB directly → DB still has "nemotron-3-super-120b-a12b" → bad model
  passed to NVIDIA NIM → 404 → error-normalizer → "NVIDIA model not found" error.

fix: >
  Added OUTDATED_DB_DEFAULTS Set inline in agent-runner.ts fallback block (lines 201-205).
  When the raw DB defaultModel is in this set, it is remapped to DEFAULT_MODEL
  ("nvidia/llama-3.1-nemotron-70b-instruct") and the correction is persisted back to the
  DB so subsequent runs don't re-trigger the same path.

verification: pending human verification
files_changed:
  - src/lib/execution/agent-runner.ts
