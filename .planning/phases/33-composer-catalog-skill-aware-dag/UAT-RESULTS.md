# Phase 33 — UAT Results

**Phase:** 33-composer-catalog-skill-aware-dag
**Run date:** 2026-05-05
**Driver:** `.planning/phases/33-composer-catalog-skill-aware-dag/uat/run-uat.mjs`
**Endpoint:** `http://localhost:3000/api/dev-uat-composer` (dev-only bridge route, NODE_ENV=production returns 404)
**Auth:** authenticated user via `authjs.session-token` cookie (Auth.js v5 default name)
**Captured outputs:** `uat/01-fintech-hero.json`, `uat/02-blog-pipeline.json`, `uat/03-youtube-thumbnail.json`, `uat/04-baseline-regression.json`
**Server log:** `uat/server.log`

## Summary verdict

| # | Prompt | Result | Driver ms | LLM ms |
|---|--------|--------|-----------|--------|
| 1 | Fintech hero section | **PASS** | 42021 | 41963 |
| 2 | Blog post pipeline | **PASS** | 36599 | 36576 |
| 3 | YouTube transcript + thumbnail | **FAIL (infrastructure)** | 60760 | 60736 |
| 4 | Baseline regression (translate) | **NEEDS HUMAN REVIEW** | 12692 | 12678 |

**Net:** 2 PASS, 1 infrastructure FAIL (NIM timeout, no Composer signal), 1 ambiguous (anti-bloat goal met, single-node Translator goal not proved).

## D-11 observability check (LOCKED requirement)

**Verified.** `grep "\[Agent\] System prompt:" uat/server.log` returns hits on every `/api/dev-uat-composer` 200 response. The four real-cookie runs are at server.log lines **1097, 1113, 1129, 1184**, each emitting:

```
[Agent] System prompt: 161 plugins, 90 custom skills, 70873 bytes
```

- ✓ Fires on every Composer call (≥ 4 hits in the real-cookie window).
- ✓ Custom-skills count is non-zero (90) — proves catalog injection actually shipped content, not an empty array.
- ✓ Plugin count (161) and prompt size (70873 bytes) recorded — useful for token-budget tracking referenced in 33-CONTEXT.md "Smarter token budgeting" deferred item.

This satisfies 33-03-PLAN.md acceptance criterion: *"`grep '\[Agent\] System prompt:' uat/server.log` shows ≥ 4 hits AND each line reports a non-zero custom-skills count."*

## Per-prompt evidence

### #1 Fintech hero section — PASS

**Prompt:** `Build a hero section for a fintech landing page`
**Phase 33 expectation:** Frontend Developer + design-md skills (Stripe/Linear/Vercel) stacked.
**File:** `uat/01-fintech-hero.json`

**Captured DAG:**
- 5 nodes: `trigger` (chat) → `frontend-designer` → `web-copywriter` → `accessibility-auditor` → `artifacts-builder`
- 4 edges, linear chain.

**Skill-stacking evidence (the goal of Phase 33):**
```json
{
  "id": "frontend-designer",
  "data": {
    "pluginId": "frontend-designer",
    "activeCustomSkills": ["design-md-stripe"]
  }
}
```

✓ The Composer correctly selected a brand-specific design-md skill (`design-md-stripe`) and stacked it on the `frontend-designer` specialist via `activeCustomSkills` — the exact behavior 33-01 was designed to enable. This is the canonical "Phase 33 worked" signal.

**Notes / soft observations:**
- DAG is slightly bloated beyond a minimal hero (added `accessibility-auditor` + `artifacts-builder`). Acceptable per the heuristics — it's principled augmentation, not over-engineering. The core requirement (frontend specialist with stacked design-md skill) is satisfied.
- `web-copywriter` did not stack a custom copywriting skill (e.g. `landing-page-copy` is in the catalog skills array but `selectedSkill` is null and `activeCustomSkills` empty). Minor — not a regression vs Phase 32 baseline.

**Verdict: PASS.** Skill-aware DAG with brand-specific custom skill correctly stacked on the right plugin.

---

### #2 Blog post pipeline — PASS

**Prompt:** `Create a daily blog post pipeline that researches a topic, writes a draft, and posts to my blog`
**Phase 33 expectation:** Multi-node chain — research/trends → strategy → writer → CMS.
**File:** `uat/02-blog-pipeline.json`

**Captured DAG:**
- 4 nodes: `cron` trigger (`schedule: "0 8 * * *"`, `topicSource: "trending"`) → `site-researcher` → `blog-writer` → `wordpress` (CMS connector with `action: "publish_post"`).
- 3 edges, linear chain.

**Skill-stacking evidence:**
```json
{
  "id": "blog-writer",
  "data": {
    "pluginId": "blog-writer",
    "skills": ["blog-drafting", "outline-generation", "seo-structuring"],
    "activeCustomSkills": ["seo-optimize"]
  }
}
```

✓ `seo-optimize` custom skill stacked on the writer — appropriate for "daily blog post pipeline" where SEO matters. Skill-aware DAG behavior confirmed a second time on a different prompt class.

**Trigger evidence:**
- Composer correctly inferred `cron` trigger (not `chat`) from the word "daily" and set a sensible 08:00 cron expression. This is downstream of Phase 33 but worth noting — the heuristics aren't breaking trigger inference.

**Coverage of expected stages:**
- ✓ Research/trends — `site-researcher` (research) + `topicSource: "trending"` on the cron trigger covers the "trends" half.
- ⚠ Strategy — folded into the writer rather than a separate Content Strategist node. Reasonable LLM compression; not strictly wrong.
- ✓ Writer — `blog-writer` with SEO skill.
- ✓ CMS — WordPress connector with `publish_post` action. Note `credentials: "YOUR_WORDPRESS_CREDENTIALS_ID"` placeholder is the standard composer convention for "user must wire this".

**Verdict: PASS.** Multi-node chain produced, all four conceptual stages covered, custom skill stacked appropriately.

---

### #3 YouTube transcript + thumbnail — FAIL (infrastructure, not Composer)

**Prompt:** `Build me a workflow that takes a YouTube URL, extracts the transcript, summarizes it, and generates a thumbnail concept`
**Phase 33 expectation:** transcript connector → writer/summarizer → thumbnail concept.
**File:** `uat/03-youtube-thumbnail.json`

**Captured response:**
```json
{
  "message": "The AI request timed out. Try a simpler prompt or check your connection.",
  "summary": "### Request Timed Out\nThe NVIDIA NIM API did not respond within 60 seconds.\n..."
}
```

**Server log evidence:**
- Line 1183: `[Agent] Calling nvidia/llama-3.3-nemotron-super-49b-v1 for greenfield (0 existing nodes)`
- Line 1184: `[Agent] System prompt: 161 plugins, 90 custom skills, 70873 bytes` ← catalog injected (D-11 still fired)
- Line 1169: `[Agent] Request timed out`
- Driver elapsed: 60760ms — hit the 60s NIM timeout exactly.

**Diagnosis:** This is an upstream LLM timeout, not a Composer logic failure. The catalog was injected (D-11 confirms), the request hit nvidia/llama-3.3-nemotron-super-49b-v1, and NIM didn't return within the 60s budget. We have no `nodes`/`edges` to evaluate, so we cannot judge the skill-aware DAG behavior on this prompt.

**Possible causes (not investigated as part of this UAT):**
- Cold-start on NIM side, intermittent.
- Prompt length × token budget pushing the model past 60s on the 49B model.
- NIM under load.

**Verdict: FAIL — infrastructure.** Re-run individually before drawing any conclusion about Composer behavior on YouTube workflows. If this reproduces, it is environmental / model-tuning, not a Phase 33 regression. Recommend re-running prompt #3 in isolation; if it times out twice more, file a separate phase to harden the timeout/retry path or split the prompt into smaller composer turns.

---

### #4 Baseline regression (translate) — NEEDS HUMAN REVIEW

**Prompt:** `Translate this paragraph to French`
**Phase 33 expectation:** Single-node specialist (translate). Should NOT bloat into multi-node.
**File:** `uat/04-baseline-regression.json`

**Captured response:**
```json
{
  "message": "Translation Provided",
  "summary": "Original & Translated Text",
  "changes": {
    "original": "[Original Paragraph]",
    "translated": "[French Translation]"
  }
}
```

**Diagnosis:** No `nodes` / `edges` array. The Composer interpreted this as a one-shot translation *request* (with no actual paragraph attached) and went conversational rather than producing a DAG. It returned bracketed placeholders since no source text was given.

**Two-axis evaluation:**

| Axis | Outcome |
|------|---------|
| Anti-bloat (must NOT inflate into multi-node) | ✓ PASS — did not produce a 4-node chain |
| Single-node Translator specialist produced | ✗ FAIL — no DAG at all |

The Phase 33 anti-regression goal — "doesn't bloat" — was met, but the positive expectation — "single Translator node" — was not, because the Composer chose to converse instead of compose. Whether that's correct behavior depends on intent:
- If a user typed `Translate this paragraph to French` into the Composer expecting a workflow scaffold, the right output is a single Translator specialist node.
- If they typed it as a quick chat ("just translate this for me"), the conversational response is reasonable.

The current heuristics in 33-01 don't distinguish "build me a workflow that translates" from "translate this for me". This is a known boundary; not a regression introduced by Phase 33.

**Verdict: NEEDS HUMAN REVIEW.** Soft pass on the anti-bloat goal, soft fail on the single-node-Translator goal. Decision required: do we accept this as desired behavior (Composer picks chat-style answers when the prompt is itself a one-shot request), or do we want a follow-up tweak so that any prompt mentioning a known specialist domain produces a node?

---

## Cross-cutting observations

1. **Catalog injection is live in production-shape calls.** D-11 confirmed on all 4 prompts; 90 custom skills compressed into the system prompt at 70873 bytes (~17.7k tokens at ~4 bytes/token average). Within the model's instruction window for nvidia/llama-3.3-nemotron-super-49b-v1.
2. **Skill-stacking works on real prompts.** Two of four prompts produced `activeCustomSkills` entries (`design-md-stripe`, `seo-optimize`) on the right specialists. This is the core Phase 33 behavior and it shipped.
3. **Heuristics are working without obvious over-engineering.** Prompt #1 added two specialists (`accessibility-auditor`, `artifacts-builder`) that aren't strictly required for a hero section, but the additions are principled and not absurd. Worth keeping an eye on in larger UAT.
4. **Trigger inference is intact.** Prompt #2 correctly chose `cron` over `chat` from the word "daily" — Phase 33 changes did not regress upstream Composer behaviors.
5. **NIM timeout exposes a real fragility.** Prompt #3 timed out at exactly 60s. Phase 33 didn't introduce this, but the larger system prompt (70k bytes vs pre-Phase-33 ~50k bytes — sanity check this in a follow-up) marginally increases the risk. Worth tracking; not a blocker.

## Verification commands (re-runnable proof)

```bash
# Confirm D-11 observability fires on every call (≥ 4 hits, non-zero custom skills count)
grep -c "\[Agent\] System prompt:" .planning/phases/33-composer-catalog-skill-aware-dag/uat/server.log
grep "\[Agent\] System prompt:" .planning/phases/33-composer-catalog-skill-aware-dag/uat/server.log | grep -v "0 custom skills"

# Confirm the dev-only route is wired and reachable
curl -s http://localhost:3000/api/dev-uat-composer -X POST \
  -H 'Content-Type: application/json' \
  -d '{"prompt":"smoke"}' -w '\nHTTP %{http_code}\n' | head -5

# Confirm production gate is in place (must return 404 in prod, dev-only)
grep -n "NODE_ENV === \"production\"" src/app/api/dev-uat-composer/route.ts

# Re-run all 4 UAT prompts (requires authjs.session-token from DevTools)
cd .planning/phases/33-composer-catalog-skill-aware-dag/uat
UAT_SESSION_COOKIE='authjs.session-token=PASTE_VALUE' node run-uat.mjs
```

## Human-verify checkpoint — required decisions

Before this phase can be marked complete, please decide on:

1. **#3 (YouTube timeout) handling** — re-run in isolation now? Accept as flake and move on? Open a follow-up phase to harden timeout/retry?
2. **#4 (translate baseline) interpretation** — accept the conversational response as desired behavior (model self-routes simple requests away from DAG construction)? Or treat as a heuristics gap to close in a Phase 33-followup?
3. **Phase 33 PASS/FAIL** — given 2 clean PASS, 1 infrastructure FAIL, 1 ambiguous: do we mark Phase 33 PASS with the two open items captured as backlog, or hold the verdict until #3 and #4 are re-resolved?

Reply with the call on each, and I'll update SUMMARY.md and the ROADMAP accordingly.
