---
phase: 28-canvas-integration-settings-ui
plan: 03
name: Composer example prompt
type: execute
wave: 1
depends_on: []
files_modified:
  - src/lib/composer/constants.ts
autonomous: true
requirements: [KB-UI-08]
requirements_addressed: [KB-UI-08]
decisions_implemented: [D-22]
must_haves:
  truths:
    - "Composer renders the new example prompt 'Build me a Q&A workflow that answers from my uploaded PDF' alongside the existing 6 examples"
  artifacts:
    - path: "src/lib/composer/constants.ts"
      provides: "COMPOSER_EXAMPLES with the locked KB prompt appended"
      contains: "Build me a Q&A workflow that answers from my uploaded PDF"
  key_links:
    - from: "COMPOSER_EXAMPLES array"
      to: "Composer view example chips"
      via: "module import at composer-view render time"
      pattern: "Build me a Q&A workflow"
---

<objective>
Append the locked KB example prompt — *"Build me a Q&A workflow that answers from my uploaded PDF"* — verbatim to `src/lib/composer/constants.ts` `COMPOSER_EXAMPLES`. One-line addition, no other changes.

Purpose: Surface the KB feature in the Composer's discoverability surface so vibe coders see it as a first-class workflow archetype (D-22).

Output: One edit to one file. Smallest plan in the phase.

Implements D-22. Addresses requirement KB-UI-08.
</objective>

<execution_context>
@/Users/rainierpotgieter/.claude/get-shit-done/workflows/execute-plan.md
@/Users/rainierpotgieter/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/phases/28-canvas-integration-settings-ui/28-CONTEXT.md
@src/lib/composer/constants.ts

<interfaces>
From src/lib/composer/constants.ts (current):
```typescript
export const COMPOSER_EXAMPLES = [
  'Repurpose my blog post into LinkedIn, X, and Instagram — enforce platform character limits with quality gates',
  'Build a 4-email nurture sequence with A/B subject lines, score each variant, and push the winner to Mailchimp',
  'Run a full security audit — OWASP scan, dependency CVEs, secret detection — escalate if any critical findings',
  'Plan a product launch: PRD → engineering feasibility → go-to-market plan → legal claims check → Slack notify',
  'Design an ETL pipeline with schema validation contracts, data quality gates, and downstream analytics models',
  'Review a contract for risk clauses, score RED/YELLOW/GREEN, auto-escalate RED to legal team via email',
] as const
```

Locked prompt (verbatim from D-22 + ROADMAP Phase 28 SC #5 + KB-UI-08):
`Build me a Q&A workflow that answers from my uploaded PDF`
</interfaces>
</context>

<tasks>

<task type="auto" tdd="false">
  <id>28-03-T1</id>
  <name>Task 1: Append the locked KB prompt to COMPOSER_EXAMPLES</name>
  <files>src/lib/composer/constants.ts</files>
  <read_first>
    - .planning/phases/28-canvas-integration-settings-ui/28-CONTEXT.md (D-22 + specifics §Composer prompt copy — verbatim)
    - src/lib/composer/constants.ts (full file — confirm the array literal + as const trailing)
    - ./CLAUDE.md (surgical changes only — do NOT renumber, do NOT reorder existing examples)
  </read_first>
  <action>
    Edit `src/lib/composer/constants.ts`. Append ONE new line to the `COMPOSER_EXAMPLES` array, as the LAST element BEFORE the closing `] as const`. The exact string MUST be the verbatim locked copy (no smart quotes, ASCII apostrophe, ampersand `&`):

    ```
    'Build me a Q&A workflow that answers from my uploaded PDF',
    ```

    Resulting array tail (for clarity):
    ```typescript
      'Review a contract for risk clauses, score RED/YELLOW/GREEN, auto-escalate RED to legal team via email',
      'Build me a Q&A workflow that answers from my uploaded PDF',
    ] as const
    ```

    Do NOT modify any other element. Do NOT rename `COMPOSER_EXAMPLES`. Do NOT remove `as const`. Do NOT modify `COMPOSER_HEADLINE` or `COMPOSER_SUBTEXT`. Single-line addition.
  </action>
  <verify>
    <automated>grep -q "Build me a Q&amp;A workflow that answers from my uploaded PDF" src/lib/composer/constants.ts &amp;&amp; grep -q "as const" src/lib/composer/constants.ts &amp;&amp; npx tsc --noEmit &amp;&amp; npm run lint</automated>
  </verify>
  <acceptance_criteria>
    - `src/lib/composer/constants.ts` contains the exact substring `Build me a Q&A workflow that answers from my uploaded PDF`
    - `src/lib/composer/constants.ts` still contains `as const` (assertion preserved)
    - `src/lib/composer/constants.ts` still contains all 6 original example strings (no element removed/reordered)
    - `git diff --stat src/lib/composer/constants.ts` shows exactly +1 line, 0 lines removed
    - `npx tsc --noEmit` exits 0
    - `npm run lint` exits 0
  </acceptance_criteria>
  <done>Composer prompt list contains the verbatim KB example as the 7th entry; no other changes.</done>
</task>

</tasks>

<threat_model>
## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| build-time const → client bundle | Static string literal; no untrusted input |

## STRIDE Threat Register

| Threat ID | Category | Component | Disposition | Mitigation Plan |
|-----------|----------|-----------|-------------|-----------------|
| T-28-03-01 | All categories | Static string literal append | accept | Build-time constant from a planning document; no user input, no execution context, no rendering as HTML; React JSX will auto-escape if ever rendered. No attack surface. |
</threat_model>

<verification>
- `npx tsc --noEmit` exits 0
- `npm run lint` exits 0
- Manual smoke: open Composer view, confirm new prompt appears in the example chip list (exact wording match).
</verification>

<success_criteria>
- KB-UI-08: Composer surfaces the locked example prompt — full
- D-22: implemented
- Zero collateral changes
</success_criteria>

<output>
After completion, create `.planning/phases/28-canvas-integration-settings-ui/28-03-SUMMARY.md`. SUMMARY notes the verbatim string added and confirms the array length grew from 6 to 7.
</output>

## Plan Ships
- **Decisions:** D-22
- **Requirements:** KB-UI-08 (full)
