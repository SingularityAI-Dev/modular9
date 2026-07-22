---
name: plugin-authoring
description: Author, validate, or register a Modular9 specialist plugin under src/plugins/. Use when adding a new specialist node, editing a plugin manifest or skill, or wiring a plugin into a pack. Covers the two manifest formats, the packs.ts registration step, COVENANT.md, and the validation commands.
---

## Ask before starting

Unless the user's request already answers them, ask these with the AskUserQuestion tool (one call, skip any already answered):

1. New specialist plugin or edit existing (which)?
2. Which manifest format?
3. Wire into a pack now or leave unregistered?
Proceed with defaults only if the user says "defaults" or dismisses the questions.

# Authoring a Modular9 plugin

A specialist plugin is a directory under `src/plugins/<id>/`. The registry loader
`src/lib/plugins/registry.ts` walks every directory at startup and Zod-validates
each manifest. An invalid plugin is logged and skipped, it does not crash the
registry, so a broken plugin fails silently. Always run the validators.

## Two manifest formats (both supported)

- NEW (Anthropic-aligned): `.claude-plugin/plugin.json` + `modular9.json` +
  optional `.mcp.json` + `skills/<name>/SKILL.md` + optional `commands/*.md`.
  `plugin.json` holds name/version/description/author; `modular9.json` holds
  id/icon/color/category. See `src/plugins/code-review/` for a reference.
- LEGACY (flat): a single `plugin.json` with all fields plus `skills/<name>.md`.

Skills and commands are auto-discovered from the `skills/` and `commands/`
subdirectories, do not hand-list them. Schemas live in `src/types/plugin.ts`.

## Registration gotcha (not obvious)

A plugin directory on disk is loaded but will NOT appear in any pack unless its
`id` is added to a pack's `pluginIds` array in `src/lib/plugins/packs.ts`. Adding
the directory alone is not enough for pack visibility. Two plugins
(`critique-synthesizer`, `tournament-judge`) are intentionally unpacked because
they are template internals for the adversarial-verification and tournament
templates.

## COVENANT.md

Every plugin publishes a `COVENANT.md` design contract. A pre-commit hook
(`.husky/pre-commit`) validates staged `COVENANT.md` files. Bulk-scaffold missing
ones with `pnpm covenant:scaffold`; validate with `pnpm covenant:validate`.

## LOGIC.md (optional)

A plugin may declare a `logic:` path in its manifest pointing at a LOGIC.md
reasoning contract, parsed via `@logic-md/core`. A missing or malformed file is
skipped with a warning, not fatal.

## Reference docs (read before authoring)

- `docs/plugins/PLUGIN_FORMAT.md`: manifest field reference
- `docs/plugins/PLUGIN-ABILITIES.md`, `docs/plugins/PLUGIN-SKILLS.md`
- `docs/covenant.md` and `docs/adr/0001-covenant-md-adoption.md`

## Validate your work

```
pnpm covenant:validate      # COVENANT.md contracts
pnpm lint                   # eslint, zero-warning gate
pnpm test src/__tests__/covenant   # covenant fixtures
```
