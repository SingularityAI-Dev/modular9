---
status: investigating
trigger: "Composer (workflow builder LLM) producing wrong workflows — single Artifacts Builder node, no skill stacking, unaware of Phase 32 design-md skills"
created: 2026-05-05T00:00:00Z
updated: 2026-05-05T00:01:00Z
---

## Current Focus

hypothesis: CONFIRMED — Multi-cause root cause: (1) Composer has zero knowledge of custom skills (31 design-md-* + Stitch); (2) system prompt gives no guidance on plugin selection heuristics or when to use which plugin type; (3) artifacts-builder wins by description overlap for "build" tasks
test: Read agent.ts, custom-skills.ts, agent-chat-input.tsx, registry.ts, plugin.json files
expecting: Evidence of missing catalog injection for custom skills
next_action: DONE — write diagnosis

## Symptoms

expected: "Build a hero section for a fintech landing page" → Frontend Developer node + design-md skills (Stripe, Linear) stacked
actual: Single "Artifacts Builder" node, no skill stacking, no design-md awareness
errors: No runtime errors — semantically wrong output
reproduction:
  1. Open Composer
  2. Enter "Build a hero section for a fintech landing page"
  3. Observe single Artifacts Builder node, no skills
started: After Phase 32 shipped 32 new design-md skills. Unknown if pre-existing drift.

## Eliminated

- hypothesis: composer-constants.ts has a hardcoded stale plugin list
  evidence: composer-constants.ts only contains UI copy (COMPOSER_HEADLINE, COMPOSER_SUBTEXT, COMPOSER_EXAMPLES) — no plugin catalog at all
  timestamp: 2026-05-05T00:01:00Z

- hypothesis: loadPlugins() fails to return design-md-specialist plugin
  evidence: registry.ts reads all dirs in src/plugins/; design-md-specialist/ exists with valid plugin.json; it is included in PLUGIN_PACKS (build-pack); the plugin IS in the catalog sent to the LLM
  timestamp: 2026-05-05T00:01:00Z

- hypothesis: parse failure falls back to Artifacts Builder
  evidence: agent-chat-input.tsx lines 104-122 spread `node.data` over a default struct — it does NOT hardcode artifacts-builder; a malformed response would result in a generic 'New Specialist' node, not artifacts-builder specifically
  timestamp: 2026-05-05T00:01:00Z

## Evidence

- timestamp: 2026-05-05T00:01:00Z
  checked: src/actions/agent.ts — full system prompt
  found: Plugin catalog IS injected dynamically via loadPlugins() (line 51). pluginContexts includes id, name, description, color, icon, skills (string slugs). No custom skills. No plugin selection guidance. No examples of design workflows. RULE 4 says "Leave selectedSkill: null" — this refers to plugin.json skills[], NOT to custom skills.
  implication: The LLM receives 162 plugins but has NO guidance on when to use Frontend Developer vs Artifacts Builder. Both have "build" in their descriptions. The LLM is guessing.

- timestamp: 2026-05-05T00:01:00Z
  checked: src/lib/custom-skills.ts — CUSTOM_SKILLS array (31 design-md-* + 1 Stitch + ~50 other skills)
  found: Custom skills are a completely separate system from plugin.json skills[]. They are stored as activeCustomSkills on node.data. agent.ts has ZERO import of custom-skills.ts. The system prompt never mentions their existence.
  implication: Composer cannot stack design-md-stripe, design-md-linear-app, or any other custom skill — it doesn't know they exist.

- timestamp: 2026-05-05T00:01:00Z
  checked: src/components/canvas/agent-chat-input.tsx — compressedNodes() function (lines 39-57)
  found: compressedNodes() strips activeCustomSkills entirely. Only pluginId, pluginName, pluginColor, pluginIcon, selectedSkill, connectorConfig are sent. So even in refinement mode, the LLM doesn't know which custom skills are already active on existing nodes.
  implication: Custom skill state is invisible to Composer in both greenfield and refinement modes.

- timestamp: 2026-05-05T00:01:00Z
  checked: Artifacts Builder description vs Frontend Developer description
  found: artifacts-builder description: "Generate rich interactive artifacts — HTML apps, visualizations, and embeddable components". frontend-developer description: "Frontend development — build components, implement designs, and optimize web applications". For "Build a hero section for a fintech landing page", both match semantically — "build", "components", "HTML". Artifacts Builder has "HTML apps" which directly matches the prompt. LLM is making a reasonable but wrong guess.
  implication: Without explicit guidance ("for landing pages and UI sections, prefer frontend-developer or senior-frontend"), the LLM picks the first plausible match.

- timestamp: 2026-05-05T00:01:00Z
  checked: src/lib/execution/default-model.ts + agent.ts line 18
  found: AGENT_MODEL = DEFAULT_NVIDIA_MODEL = "nvidia/llama-3.3-nemotron-super-49b-v1". Not a reasoning model (DeepSeek-R1 was removed in commit 1631471). Model choice is not the cause.
  implication: Model issue eliminated.

- timestamp: 2026-05-05T00:01:00Z
  checked: maxOutputTokens in llm-gateway.ts and agent.ts callLLM invocation
  found: Default is 4096 tokens. agent.ts does not override. No truncation for a 1-2 node response.
  implication: Token limit / output truncation eliminated.

- timestamp: 2026-05-05T00:01:00Z
  checked: src/lib/composer/constants.ts — COMPOSER_EXAMPLES
  found: 6 example prompts — all are devops/content/ops workflows. Zero design/frontend examples. Examples appear on the Composer landing screen but are NOT injected into the LLM system prompt — they are UI-only.
  implication: The LLM has never been shown a correct fintech/frontend workflow example. The COMPOSER_EXAMPLES are UI affordances only.

- timestamp: 2026-05-05T00:01:00Z
  checked: agent.ts NODE STRUCTURES section (lines 105-108)
  found: Specialist node data shape specified as: { pluginId, pluginName, pluginColor, pluginIcon, skills, selectedSkill, status: "idle" }. No activeCustomSkills field. So even if the LLM somehow knew about custom skills, it has no JSON key to put them in.
  implication: The Composer output schema structurally cannot express custom skill stacking — the field is absent from the NODE STRUCTURES template.

## Resolution

root_cause: Multi-cause. Primary: Composer system prompt (src/actions/agent.ts) is completely unaware of the custom skills system (src/lib/custom-skills.ts). The 31 design-md-* skills + Stitch skill added in Phase 32 are never injected into the system prompt, and the node output schema has no activeCustomSkills field. Secondary: no plugin-selection heuristics guide the LLM — it picks by description-matching alone, which produces artifacts-builder for "build + HTML" prompts instead of the correct frontend-developer/senior-frontend. Tertiary: compressedNodes() strips activeCustomSkills in refinement mode too, so the gap is permanent not just greenfield.
fix: (not yet applied — diagnosis-only mode)
verification: (not yet applied)
files_changed: []
