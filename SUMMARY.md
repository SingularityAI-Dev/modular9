# Connector-terminal fix: greenfield delivery must end in the real connector

Date: 2026-06-10
Commits: `2c530df` (implementation + tests), `9595618` (review fixes: precompiled alias regexes, drift-guard tests)

## What changed

All in `src/lib/composer/system-prompt.ts` plus `src/__tests__/correctness/system-prompt.test.ts`:

1. The single `AVAILABLE PLUGINS` catalog is partitioned into `AVAILABLE SPECIALISTS (content / analysis nodes, LLM-powered)` and `AVAILABLE CONNECTORS (delivery / integration nodes)`, by membership in `CONNECTOR_PLUGIN_IDS` imported from `src/lib/execution/connector-executor.ts` (existing SSOT, no second list).
2. DESTINATION rule hardened: delivery steps MUST be a node from AVAILABLE CONNECTORS, never a content specialist; `*-copy` / caption-writer plugins write content and feed the connector, never replace it or duplicate alongside it as the terminal node; social connector ids named explicitly (twitter, instagram, youtube-connector, linkedin-connector, facebook-pages).
3. `detectPlatformConnectors`: deterministic platform-alias force-include in `selectRelevantPlugins`, case-insensitive word-boundary regex on the RAW prompt (bypasses the 3-char tokenizer floor so single-char "X" matches). Aliases: x|tweet|tweets|twitter, instagram|insta, youtube, linkedin, facebook, discord, telegram, whatsapp. Matched connectors bypass MAX_PLUGINS/HARD_CAP, same mechanism as `detectNamedPacks`. Patterns precompiled at module level.

Review trail: spec-compliance review PASSED (scope, SSOT, rule copy, aliases, em-dash scan on added lines, no model strings). Code-quality review APPROVED; its four actionable minors (precompiled regexes, alphanumeric-alias comment, alias-to-SSOT drift-guard test, filter:false coverage) shipped in `9595618`.

## Verification

Unit tests: `pnpm test` green for the change. `system-prompt.test.ts` 12/12 pass (TDD: 7 observed failing before implementation). Full suite 340 passed, 2 todo; the only failures are pre-existing on clean main (4 in `security/access-control.test.ts`, 1 in `correctness/token-limit.test.ts`, plus known sse/redis-budget fake-timer flakiness under full-suite parallelism), confirmed by stash-and-rerun.

Build gate: `pnpm build` exit 0 (both commits).

Live deterministic checks against the dev server on :3001 (Next 16.2.4, local Postgres/Redis up):

```
curl -s "http://localhost:3001/api/dev-prompt?prompt=write%20a%20post%20about%20Modular9%20and%20publish%20it%20to%20X"
# HTTP 200. Assertions on the response:
#   twitter in selectedPluginIds: True (32 plugins selected; alias force-include working,
#     previously impossible: "x" was dropped by the 3-char tokenizer floor)
#   section order AVAILABLE SPECIALISTS < AVAILABLE CONNECTORS < AVAILABLE CUSTOM SKILLS: True
#   "id":"twitter-copy" serialized under SPECIALISTS only: True
#   "id":"twitter" serialized under CONNECTORS only: True
#   DESTINATION rule contains the hardened copy naming
#     twitter, instagram, youtube-connector, linkedin-connector, facebook-pages: True
```

```
curl -s -X POST http://localhost:3001/api/dev-uat-composer \
  -H "Content-Type: application/json" \
  -d '{"prompt":"write a post about Modular9 and publish it to X"}'
# HTTP 200. Server log confirms the new prompt reached the model path:
#   [Agent] System prompt: 32/162 plugins, 7/90 custom skills, 11273 bytes
#   [Agent] Selected plugins: ..., twitter, twitter-copy, ...
# LLM call itself failed with "No API key stored for nvidia": the guest user used by
# the dev-UAT harness has no seeded NIM key in the local DB.
```

## Model-output UAT: PASSED (browser Composer, authed Anthropic path)

Run by Rainier in the browser Composer on :3001 against the authed Anthropic path (credential-aware resolver routed to Sonnet 4.6). The guest-harness NIM seeding was skipped as unnecessary.

Greenfield prompt: "Write a short post about Modular9 and publish it to X"

### Node list (generated graph)

1. Chat Trigger (`type: "trigger"`, `data.type: "chat"`)
2. Twitter Copy specialist (`pluginId: "twitter-copy"`) receiving the trigger output
3. Twitter / X connector (`pluginId: "twitter"`) as the TERMINAL node, `connectorConfig.action` pre-selected ("Post Tweet"), fed by the copy specialist

Result: the graph terminates in the real `twitter` connector fed by the content specialist; it does not terminate in `twitter-copy` and does not duplicate it alongside the connector. This is exactly the behavior the fix targets. Task COMPLETE.
