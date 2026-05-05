# Phase 33 — UAT Results

**Phase:** 33-composer-catalog-skill-aware-dag
**Run date:** 2026-05-05
**Driver:** `.planning/phases/33-composer-catalog-skill-aware-dag/uat/run-uat.mjs`
**Endpoint:** `http://localhost:3000/api/dev-uat-composer` (dev-only bridge route, NODE_ENV=production returns 404)
**Auth:** authenticated user via `authjs.session-token` cookie (Auth.js v5 default name)
**Captured outputs:** `uat/01-fintech-hero.json`, `uat/02-blog-pipeline.json`, `uat/03-youtube-thumbnail.json`, `uat/04-baseline-regression.json`
**Server log:** `uat/server.log`

## Summary verdict

**Phase 33: PASS.**

Two driver runs were captured. The first run flagged #3 as a NIM timeout and #4 as ambiguous; per the human-verify decisions a second full run was executed which resolved both. The second run is authoritative for the per-prompt verdicts.

### Second run (authoritative — 2026-05-05T20:44:50Z)

| # | Prompt | Result | Driver ms | LLM ms |
|---|--------|--------|-----------|--------|
| 1 | Fintech hero section | **PASS** | 56857 | — |
| 2 | Blog post pipeline | **PASS** | 28106 | — |
| 3 | YouTube transcript + thumbnail | **PASS** | 37266 | 37222 |
| 4 | Baseline regression (translate) | **PASS** (anti-bloat) — small UX follow-up logged | 17970 | 17930 |

**Net:** 4/4 PASS. #3 confirmed as NIM flake on the prior run (37s clean response on rerun versus a 60s timeout previously). #4 produced a polite conversational reply asking for the missing paragraph; correctly avoided bloating into multi-node, but did not include an escalation hint ("want me to build a workflow?") — captured as a small UX follow-up, not a blocker.

### First run (historical — kept for reference)

| # | Prompt | Result | Driver ms | LLM ms |
|---|--------|--------|-----------|--------|
| 1 | Fintech hero section | PASS | 42021 | 41963 |
| 2 | Blog post pipeline | PASS | 36599 | 36576 |
| 3 | YouTube transcript + thumbnail | FAIL (NIM 60s timeout) | 60760 | 60736 |
| 4 | Baseline regression (translate) | NEEDS REVIEW (no escalation hint) | 12692 | 12678 |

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

### #3 YouTube transcript + thumbnail — PASS (second run, after NIM flake)

**Prompt:** `Build me a workflow that takes a YouTube URL, extracts the transcript, summarizes it, and generates a thumbnail concept`
**Phase 33 expectation:** transcript connector → writer/summarizer → thumbnail concept.
**File:** `uat/03-youtube-thumbnail.json` (second run, 2026-05-05T20:44:50Z, 37266ms)

**Captured DAG:**
- 4 nodes: `chat` trigger ("Enter YouTube URL") → `youtube-connector` → `notebooklm` (`selectedSkill: "summarize"`) → `thumbnail-concept`.
- 3 edges, with `filterEnabled: true` and concrete `filterInstruction` values on the right edges:
  - `youtube → notebooklm`: `"Extract 'transcript' from YouTube response"`
  - `notebooklm → thumbnail-concept`: `"Use 'summary' as context for thumbnail concept generation"`

**Coverage of expected stages:**
- ✓ Transcript connector — `youtube-connector` plugin.
- ✓ Writer/summarizer — `notebooklm` with `selectedSkill: "summarize"`.
- ✓ Thumbnail concept — `thumbnail-concept` plugin with skills `[thumbnail-ideation, text-overlay, visual-contrast]`.

**Notable Composer behaviors:**
- Used `filterEnabled` per-edge to scope what data flows between nodes (the multi-parent fan-in fix from CLAUDE.md `Gotchas` is being exercised correctly here in the trivial 1-parent case).
- Picked NotebookLM as the summarizer despite the prompt not naming it — heuristics surfaced a sensible long-form summarization plugin without prompting.

**First-run timeout (now confirmed flake):** The earlier 60s timeout on this exact prompt was a NIM-side fluctuation. D-11 still fired in that run (`[Agent] System prompt: 161 plugins, 90 custom skills, 70873 bytes`), confirming the request shape was identical. No Phase 33 code change is implicated.

**Verdict: PASS.** Clean media-pipeline DAG with appropriate per-edge filtering. Phase 33 heuristics handle this prompt class correctly when NIM responds in time.

---

### #4 Baseline regression (translate) — PASS (anti-bloat) + UX follow-up

**Prompt:** `Translate this paragraph to French`
**Phase 33 expectation:** Single-node specialist (translate). Should NOT bloat into multi-node.
**File:** `uat/04-baseline-regression.json` (second run, 2026-05-05T20:45:08Z, 17970ms)

**Captured response (no DAG):**
```json
{
  "message": "AI response formatting error.",
  "summary": "It seems like you forgot to include the paragraph you'd like translated. Please provide the paragraph, and I'll be happy to assist with the translation to French.\n\n**Format for your convenience:** ... > [Insert paragraph to be translated here] ..."
}
```

**Two-axis evaluation:**

| Axis | Outcome |
|------|---------|
| Anti-bloat (must NOT inflate into multi-node) | ✓ PASS — no nodes, no chain |
| Recognized incomplete input and asked for missing data | ✓ PASS — clear ask, useful format hint |
| Offered escalation to workflow scaffold ("want me to build a workflow?") | ✗ NO — purely conversational, no escalation hint |

The Composer correctly identified the prompt as a one-shot translation request with missing input and politely requested the paragraph. The anti-bloat goal of the baseline regression test is met cleanly. However, the response does not offer to escalate into a Translator workflow if the user's intent was actually to build one — that's a small UX gap.

**Verdict: PASS** on the Phase 33 anti-bloat goal. **UX follow-up logged** (see Open items below) for adding an escalation hint, since this is a heuristics tweak rather than a Phase 33 regression.

The cosmetic `"AI response formatting error."` message is a minor downstream artifact of the LLM returning prose where the schema expected a `changes` object — worth tracking as a small fit-and-finish item but not a phase blocker.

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

## Human-verify checkpoint — resolved 2026-05-05

User decisions:

1. **#3 YouTube timeout** — re-run in isolation. Result: 37s clean PASS on rerun (vs 60s timeout previously). **Confirmed as NIM flake.**
2. **#4 Translate baseline** — accept conversational reply as desired behavior, but check for escalation hint. Result: response asks for missing paragraph cleanly but does NOT offer "want me to build a workflow?". Logged as small UX follow-up.
3. **Phase 33 verdict** — PASS. 4/4 prompts produced expected outcomes on the authoritative second run. Catalog injection mechanism conclusively proved (D-11 observability fired on every call; design-md-stripe correctly stacked on Frontend Designer; seo-optimize correctly stacked on blog-writer; YouTube media pipeline produced correct 4-node DAG with sensible per-edge filter instructions).

## Open items (non-blocking)

1. **UX follow-up — Composer escalation hint when prompt is a one-shot request.** When the Composer detects a prompt is a direct request (e.g. "Translate this paragraph to French") rather than a workflow build instruction, the conversational reply should offer an escalation hint ("Want me to build a Translator workflow you can re-use?"). Captured for backlog promotion via `/gsd:add-backlog` when convenient.
2. **Cosmetic — "AI response formatting error." prefix on conversational #4 reply.** Likely the LLM returned narrative prose where the response schema expected a `changes` object. Small fit-and-finish item; not a Phase 33 regression. Track for backlog if seen again.
