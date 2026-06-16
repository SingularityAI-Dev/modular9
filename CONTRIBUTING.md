# Contributing

Thanks for your interest in Modular9. Open an issue before submitting a pull request for any significant change, so the approach can be agreed before code is written.

## Workflow

1. Fork the repository and create a feature branch: `git checkout -b feat/your-feature`.
2. Make the change with a test where behaviour changes.
3. Commit using Conventional Commits: `git commit -m "feat: add X"`.
4. Run the build gate (below) before opening the PR.
5. Push and open a pull request describing what changed and how you verified it.

## Build gate

`pnpm build` is the pre-merge gate. Run it and confirm it is green before opening a PR. Type-check, unit tests, and lint are necessary but not sufficient: they do not catch React Server Component boundary violations, which only the Next.js build surfaces. A PR is not ready until `pnpm build` passes.

```bash
pnpm build      # the gate
pnpm test       # unit tests
pnpm lint       # biome
```

## Authoring a plugin

A plugin is a directory under `src/plugins/`. At minimum it needs a `plugin.json`:

```json
{
  "id": "my-specialist",
  "name": "My Specialist",
  "version": "1.0.0",
  "description": "What this specialist does",
  "icon": "sparkles",
  "color": "#3b82f6",
  "category": "knowledge-work",
  "skills": [],
  "systemPrompt": "You are ... Your output IS the deliverable."
}
```

`plugin.json` is validated against a Zod schema on load; an invalid manifest fails the build. The system prompt is the plugin's identity and the primary driver of its runtime behaviour. Optionally add a `COVENANT.md` (the plugin's public design contract: operations, typed I/O, invariants, dependencies, fixtures) and `SKILL.md` files for stackable domain knowledge. Adding a plugin is adding a directory; no registry edit is required.

## Non-negotiables

These are enforced conventions, not preferences. PRs that violate them will be asked to change.

- **No hardcoded model strings** outside `src/lib/execution/default-model.ts`. Import `DEFAULT_MODEL` and the provider model sets from there. Hardcoded strings scattered across files caused a multi-day debugging saga; do not reintroduce them.
- **Classify errors by HTTP status, never by response body text.** Map status in `error-normalizer.ts`. Reading the message string to decide what an error means is fragile and forbidden.
- **Fan-in keys by edge id, never by target node id.** Any per-edge data structure in DAG traversal must key on the edge, or converging parents silently overwrite each other.
- **No em-dashes** in code, comments, docs, or commit messages. Use commas, semicolons, colons, or full stops.

## Reasoning contracts

If your plugin or template involves multi-step reasoning, consider attaching a `LogicSpec` so the reasoning strategy, contracts, and quality gates are declared rather than implied. See [docs/logic.md](docs/logic.md) and the [LOGIC.md project](https://github.com/SingularityAI-Dev/logic-md).

## License

Contributions are published under the MIT license. By submitting a pull request you agree your contribution is licensed under the same terms.
