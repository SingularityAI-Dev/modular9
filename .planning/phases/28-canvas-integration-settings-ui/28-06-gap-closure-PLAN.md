---
phase: 28
plan: "28-06"
name: gap-closure
wave: 3
depends_on: ["28-01", "28-02", "28-05"]
files_modified:
  - src/plugins/knowledge-base/plugin.json
  - src/app/(platform)/settings/knowledge-bases/page.tsx
  - src/app/(platform)/settings/knowledge-bases/[id]/page.tsx
  - src/app/(platform)/settings/page.tsx
  - .planning/phases/28-canvas-integration-settings-ui/28-HUMAN-UAT.md
autonomous: true
gap_closure: true
requirements_addressed: [KB-UI-01, KB-UI-02, KB-UI-05]
---

<objective>
Close two Phase 28 UAT gaps caught during live browser testing:

- **GAP-28-01:** KB plugin manifest fails Zod validation because the required `version` field is absent. Effect: `registry.ts:152 safeParse` fails, `registry.ts:55–57` catches and skips the plugin. `/api/plugins` returns 161 plugins instead of 162. `connectors-panel.tsx:115` filters out the Knowledge category because `g.connectors.length === 0`. The KB connector is invisible in the canvas sidebar → UAT items #3 (canvas drag-drop) and #4 (KB node config panel) cannot pass.

- **GAP-28-02:** All three `/settings/*` redirects target `/auth/signin`, which returns 404 in production. The canonical login route is `/login` (used by `src/app/page.tsx:4` and `src/app/(setup)/setup/page.tsx:12`). Phase 28 propagated a pre-existing wrong pattern from `settings/page.tsx`; fix all three call sites in one commit, including the pre-existing `settings/page.tsx:23`.
</objective>

<tasks>

<task id="1">
  <action>
Add the required `version` field to `src/plugins/knowledge-base/plugin.json`. Insert `"version": "1.0.0"` as a top-level key. Pick a placement that matches the manifest convention used by the other plugins (most place `version` immediately after `id`). The exact value MUST be the semver string `1.0.0` — `PluginManifestSchema` at `src/types/plugin.ts:92` requires `z.string().regex(/^\d+\.\d+\.\d+/)`.

After editing, run the dev server and hit `/api/plugins` to confirm the plugin count rises by exactly 1 (from 161 → 162) and that one of the entries has `id === "knowledge-base"`.
  </action>
  <read_first>
    - src/plugins/knowledge-base/plugin.json (current manifest — see what's there)
    - src/types/plugin.ts (PluginManifestSchema — confirms the required fields and the semver regex)
    - src/lib/plugins/registry.ts (lines 55–57 catch/skip behavior, line 152 safeParse)
    - src/plugins/agent/plugin.json (peer manifest — confirms where `version` is placed in the JSON)
  </read_first>
  <acceptance_criteria>
    - `grep -q '"version"' src/plugins/knowledge-base/plugin.json` exits 0
    - `node -e "console.log(JSON.parse(require('fs').readFileSync('src/plugins/knowledge-base/plugin.json','utf8')).version)"` prints `1.0.0`
    - Manual: `curl -s http://localhost:3000/api/plugins | jq '[.[] | select(.id == "knowledge-base")] | length'` returns `1`
    - Manual: Open `/canvas` → connectors panel shows the "Knowledge" category with a "Knowledge Base" tile
    - Manual: Drag the tile onto the canvas → node renders with `type === "knowledgeBase"` (not `"specialist"`)
  </acceptance_criteria>
</task>

<task id="2">
  <action>
Replace `redirect("/auth/signin")` with `redirect("/login")` at exactly three call sites:

1. `src/app/(platform)/settings/knowledge-bases/page.tsx` line 13
2. `src/app/(platform)/settings/knowledge-bases/[id]/page.tsx` line 18
3. `src/app/(platform)/settings/page.tsx` line 23 (pre-existing bug — clean up in the same commit so the whole `/settings/*` subtree is consistent)

No other changes — exact-string replacement only. Do NOT touch other files that might have the same string elsewhere; only these three lines are in scope.
  </action>
  <read_first>
    - src/app/(platform)/settings/knowledge-bases/page.tsx (line 13 site)
    - src/app/(platform)/settings/knowledge-bases/[id]/page.tsx (line 18 site)
    - src/app/(platform)/settings/page.tsx (line 23 site)
    - src/app/page.tsx (confirms `/login` is the canonical route — line 4 reference)
    - src/app/(setup)/setup/page.tsx (confirms `/login` redirect pattern — line 12 reference)
  </read_first>
  <acceptance_criteria>
    - `grep -n 'redirect("/auth/signin")' src/app/\(platform\)/settings/knowledge-bases/page.tsx` exits 1 (no match)
    - `grep -n 'redirect("/auth/signin")' 'src/app/(platform)/settings/knowledge-bases/[id]/page.tsx'` exits 1
    - `grep -n 'redirect("/auth/signin")' src/app/\(platform\)/settings/page.tsx` exits 1
    - `grep -cE 'redirect\("/login"\)' src/app/\(platform\)/settings/knowledge-bases/page.tsx 'src/app/(platform)/settings/knowledge-bases/[id]/page.tsx' src/app/\(platform\)/settings/page.tsx` returns 3 (one per file)
    - `npx tsc --noEmit` exits 0 (no new type errors in the changed files)
    - Manual: signed-out request to `/settings/knowledge-bases` returns 307/308 to `/login` (200), not `/auth/signin` (404)
  </acceptance_criteria>
</task>

<task id="3">
  <action>
Update `.planning/phases/28-canvas-integration-settings-ui/28-HUMAN-UAT.md`:

1. Update frontmatter `updated:` to today's date `2026-05-11`.
2. Change `result: [pending]` to `result: resolved (pending re-verify on prod after deploy)` for tests #3, #4, and #11.
3. Update `## Summary` block:
   - `pending: 12` → `pending: 9`
   - Add `passed_pending_reverify: 3`
4. Append a `## Gaps` entry documenting GAP-28-01 and GAP-28-02 with their root cause + the commit hashes of the fixes (leave commit hashes as `<pending>` for the executor to fill in after the fix commits land).
  </action>
  <read_first>
    - .planning/phases/28-canvas-integration-settings-ui/28-HUMAN-UAT.md (entire file — see current state)
  </read_first>
  <acceptance_criteria>
    - `grep -F "resolved (pending re-verify" .planning/phases/28-canvas-integration-settings-ui/28-HUMAN-UAT.md` returns exactly 3 lines
    - `grep "^pending:" .planning/phases/28-canvas-integration-settings-ui/28-HUMAN-UAT.md` shows `pending: 9`
    - `grep "passed_pending_reverify:" .planning/phases/28-canvas-integration-settings-ui/28-HUMAN-UAT.md` shows `passed_pending_reverify: 3`
    - `grep "GAP-28-01\|GAP-28-02" .planning/phases/28-canvas-integration-settings-ui/28-HUMAN-UAT.md` returns ≥ 2 lines
  </acceptance_criteria>
</task>

</tasks>

<verification>
After all three tasks:
- `grep -F '"version": "1.0.0"' src/plugins/knowledge-base/plugin.json` exits 0
- `grep -rE 'redirect\("/auth/signin"\)' src/app/\(platform\)/settings/ | wc -l` returns `0`
- `grep -rE 'redirect\("/login"\)' src/app/\(platform\)/settings/ | wc -l` returns `3`
- `npx tsc --noEmit` exits 0 (no new type errors)
- HUMAN-UAT.md reflects the 3-of-12 resolution status
</verification>

<must_haves>
  <truth>KB plugin manifest passes `PluginManifestSchema.safeParse` (version field present + semver-valid). `/api/plugins` returns 162 plugins including `id="knowledge-base"`.</truth>
  <truth>Canvas connectors panel shows the "Knowledge" category with a "Knowledge Base" tile. Dragging it onto the canvas creates a node with `type === "knowledgeBase"`.</truth>
  <truth>All three `/settings/*` redirect call sites send unauthenticated requests to `/login` (200), not `/auth/signin` (404).</truth>
  <truth>28-HUMAN-UAT.md reflects partial resolution (3/12 resolved pending re-verify, 9/12 still pending live testing).</truth>
</must_haves>

<threat_model>
- **XSS / IDOR / CSRF:** Out of scope — neither fix touches user input or auth boundaries. The redirect change merely points to the correct existing login route. The plugin.json change adds a static constant.
- **Auth bypass risk:** None. The redirect destination changes from a 404 page to a 200 page; both are unauthenticated routes. There is no path that authorizes a previously-blocked request.
- **Manifest tampering:** The plugin.json file is bundled at build time; `1.0.0` is a static semver string with no runtime computation.
- **Regression risk:** Low — both changes are textual replacements with explicit grep-checkable acceptance. The `version` field is required by the schema; adding it can only INCREASE the set of valid plugins. The redirect change can only DECREASE 404 hits.
</threat_model>

<scope_note>
This is a gap-closure plan (Wave 3), explicitly out of normal Phase 28 wave structure. It exists to close UAT items #3, #4, #11 from `28-HUMAN-UAT.md`. The remaining UAT items (#1, #2, #5–#10, #12) are not blocked by either gap and remain pending live re-verification.

Deferred (seeded as backlog, not part of this plan):
- **Doc count discrepancy** — KB card shows "3 docs · 21 chunks" but detail page shows "Documents (1)" with 7 chunks. Likely failed docs counted on card but filtered from detail view. Cross-phase issue (Phase 27 list query vs Phase 28 detail query divergence). File as Phase 28.1 or as a Phase 27 follow-up.
- **Intermittent 503s on RSC prefetches** — ~25% rate on `_rsc=*` GETs. Deployment health / Render service issue, not phase-scoped. May be exacerbated by 12 stale `UAT-Phase26-*` KBs amplifying load.
- **Stale UAT-Phase26-* KB cleanup** — 12 dead test KBs in prod adding noise to RSC queries.
</scope_note>
