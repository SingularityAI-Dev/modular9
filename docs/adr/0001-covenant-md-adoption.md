# ADR 0001: Adopt COVENANT.md as the plugin design contract

- Status: Accepted
- Date: 2026-05-28
- Deciders: Rainier (Geez), Claude (Opus 4.8)

## Context

Modular9 ships 162 filesystem plugins validated by an in-house Zod schema. Each
plugin has an informal contract (`plugin.json`, `SKILL.md`, optional `LOGIC.md`)
but no enforceable, versioned design contract callers and agents can depend on.
`@covenant-md/core@1.0.0` (sibling to `@logic-md/core`, same author) provides a
validator, test runner, linter, differ, and dependency grapher for exactly this.

## Decision

Adopt COVENANT.md as the public design contract for every plugin, consuming
`@covenant-md/core` and `@covenant-md/cli` as-is. Phase 1 is governance-only:
publish a covenant per plugin, gate validation and fixtures in CI and pre-commit,
keep lint advisory. The runtime canvas is untouched until Phase 2.

## Alternatives considered

1. **Re-implement a contract validator in Modular9.** Rejected: duplicates a
   tested, versioned upstream; ongoing maintenance cost; divergence risk.
2. **Status quo (Zod-only).** Rejected: no public per-skill contract; drift
   surfaces at runtime.
3. **Adopt covenant-md (chosen).** Wrap, do not rebuild.

## Versioning

Pin `@covenant-md/core` and `@covenant-md/cli` to `^1.0.0`. Minor/major bumps
require a deliberate PR with a verification block. COVENANT.md `covenant_version`
tracks the spec major (`1.0`).

## Known upstream issues (worked around)

1. **`covenant validate` never gates.** `@covenant-md/cli@1.0.0`'s
   `covenant validate <file>` ignores the validator's return value and always
   exits 0 (`src/cli.js:25-27`; `@covenant-md/core` `src/validator.js` returns
   `{valid, errors}` and never throws/exits). Our gate is
   `scripts/covenant-validate.ts`, which imports `validateCovenant` directly and
   owns the exit code. `lint` and `test` CLI commands exit correctly and are
   used as shipped.
2. **Fixture `expect` output is never compared.** `@covenant-md/core`
   `src/test.js:377` gates output validation on `this.expect` (an instance
   property never populated from per-fixture data); `executeFixture` does not
   destructure `expect`. So `covenant test` checks only `success === expectedPass`,
   not output equality. A fixture's `expect` block documents intent and is
   forward-compatible with a fixed runner, but today the gate verifies that the
   covenant parses, the skill runner constructs, and each fixture's run outcome
   matches `expect_failure`. The reliable failure lever is `expect_failure: true`
   (the deterministic simulator always returns `success: true`).

File both upstream; revisit the validate wrapper if a fixed CLI ships.

## Migration path

Phase 1: optional + advisory (covenants scaffolded from `plugin.json`).
Phase 2: covenant surfaced on Specialist nodes; lint becomes enforcing.
Phase 3: dependency-graph view consuming `dependencies.skills[]`.
