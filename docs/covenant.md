# Plugin Contracts (COVENANT.md)

Every plugin in `src/plugins/` carries a `COVENANT.md`: its public design
contract. Where `plugin.json` is the runtime loader contract and `LOGIC.md`
describes reasoning flow, the covenant declares the *boundary*: operations,
typed I/O, invariants, dependencies, and fixtures. It is validated in CI and
by a pre-commit hook.

## Why covenants exist

Callers, sibling plugins, and agents need a contract they can depend on. Without
one, interface drift is discovered at runtime. The covenant makes the contract
declared, parseable, versioned, and gated. We consume `@covenant-md/core` as the
canonical validator/linter/test-runner; we do not re-implement it.

## Authoring a minimal COVENANT.md

Required: `covenant_version` and `name`. Recommended minimum (what the scaffold
emits): `version`, `stability`, `domain.purpose`, `domain.depth`.

```yaml
---
covenant_version: "1.0"
name: my-plugin
version: 1.0.0
stability: stable          # stable | experimental | deprecated
domain:
  purpose: "one-line problem statement"
  depth: deep              # deep (<=3 ops) | shallow (>=2 ops)
---
```

New plugins: run `pnpm covenant:generate` for the interactive blueprint, or copy
the skeleton above. Bulk (re)generation from `plugin.json` metadata:
`pnpm covenant:scaffold` (use `--force` to overwrite).

## Recommended fields per category

Plugins with typed I/O (data, integrations, knowledge-work, content,
code-quality) should add `interface.surface`, `contracts.inputs/outputs`, and at
least one `quality.fixtures` entry. See `src/plugins/data-analyst/COVENANT.md`
for a worked example whose fixture exercises the deterministic simulator.

## Local validation workflow

- `pnpm covenant:validate` — validates every covenant; exit 1 on any failure.
- `pnpm covenant:validate src/plugins/<id>/COVENANT.md` — validate one file.
- `pnpm covenant:test` — runs fixtures for every plugin that declares them.
- `pnpm covenant:lint src/plugins/<id>` — design-quality heuristics (advisory).
- A pre-commit hook validates any staged `COVENANT.md` automatically.

> Note: the upstream `covenant validate` CLI command does not set a failure exit
> code (it ignores the validator result). Always use `pnpm covenant:validate`,
> which imports the core validator and gates correctly. Tracked in
> `docs/adr/0001-covenant-md-adoption.md`.

## Fixtures and the simulator

Fixtures run against a deterministic simulator by default (no network, no API
key): string→`""`, number→`1`, boolean→`true`. Declare a fixture's expected
output in `expect` for documentation and forward-compatibility, and set
`expect_failure: true` for fixtures whose operation is expected to fail.

> Note: the upstream `@covenant-md/core@1.0.0` test runner does not currently
> compare `expect` against the simulator output (`test.js:377` gates on an
> unset instance property). Today `covenant test` verifies that the covenant
> parses, the skill runner constructs, and each fixture's run outcome matches
> `expect_failure`. Keep `expect` accurate anyway — it is the contract intent
> and will be enforced once the runner is fixed. Tracked in ADR 0001.

The `process` runner strategy (spawning a real command) is opt-in via a
top-level `runner` block; not used in Phase 1.

## Dependency declaration

Declare cross-skill dependencies under `dependencies.skills[]` with a `covenant`
path to the peer. The dependency-graph view (a later phase) consumes these.

## Lint heuristics

`covenant lint` emits five design heuristics (advisory in CI today). Address
them where they apply; they become enforcing in a later phase.

## Anti-patterns

- Deep modules with too many operations (prefer `depth: shallow` then).
- `stability: experimental` paired with breaking-change rules implying stability.
- Undeclared side effects or dependencies.
