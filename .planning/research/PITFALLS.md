# Pitfalls Research

**Domain:** CLI developer tool added to existing ESM-only monorepo (@logic-md/core)
**Researched:** 2026-04-03
**Confidence:** HIGH (multi-source, verified against official docs, production issue trackers, and Node.js core team blog posts)

---

## Critical Pitfalls

### Pitfall 1: ERR_REQUIRE_ESM — CLI Consuming ESM-Only Core

**What goes wrong:**
The CLI package (`packages/cli/`) imports `@logic-md/core`, which is declared `"type": "module"` with no CJS export. If the CLI is scaffolded, bundled, or tested in a CJS context — which is still the default for many TypeScript configurations, Jest runners, and older toolchain defaults — every `import` of `@logic-md/core` throws `ERR_REQUIRE_ESM` at runtime. This is the most common failure mode when adding a CLI to an existing ESM-only library. The error only surfaces at runtime, not at TypeScript compile time, so CI can pass green while the shipped binary crashes on first run.

**Why it happens:**
TypeScript emits valid JavaScript with `import`/`export`, but the *module system* Node.js uses depends on `"type"` in `package.json`, not on whether the source uses `import`. A `tsconfig.json` targeting `"module": "commonjs"` produces `.js` files that Node.js loads as CJS. Those CJS files then call `require('@logic-md/core')` which fails because `@logic-md/core` only publishes an `import` conditional export. The TypeScript compiler does not warn about this mismatch.

Additionally, `gray-matter` (v4) and `yaml` (v2+) are consumed by `@logic-md/core` — `yaml` v2 is ESM-only. If a hypothetical future CJS wrapper tries to bundle or re-export core, these transitive ESM-only deps create a secondary ERR_REQUIRE_ESM chain.

**How to avoid:**
- Set `"type": "module"` in `packages/cli/package.json` from day one.
- Set `"module": "NodeNext"` and `"moduleResolution": "NodeNext"` in `packages/cli/tsconfig.json`. This is the only `tsconfig` combination that correctly enforces ESM import semantics end-to-end.
- Write the `bin` entry as `"./dist/cli.js"` (not `.cjs`), with the compiled file being a true `.js` ES module.
- Do not use Jest without `--experimental-vm-modules` or without an ESM-aware preset. Use Vitest instead — it handles ESM natively.
- Verify with `node --input-type=module --eval "import('@logic-md/core')"` before shipping.

**Warning signs:**
- `"module": "CommonJS"` or `"module": "ES2020"` in `packages/cli/tsconfig.json`
- Jest configured as the test runner without `"extensionsToTreatAsEsm"` or `transform` stub for ESM
- Build output is `.cjs` files rather than `.js` with `"type": "module"` in package.json
- `require('@logic-md/core')` anywhere in the codebase

**Phase to address:** Package setup — first commit of `packages/cli/`. This is a foundational constraint that cannot be retrofitted.

---

### Pitfall 2: Shebang Line Breaks ESM Execution on Older Node Versions

**What goes wrong:**
The CLI binary needs `#!/usr/bin/env node` as line 1 of the entry file. With `"type": "module"`, the compiled `dist/cli.js` is loaded as ESM by Node.js because of `package.json`. This works correctly in Node.js v20.19.0+, v22.12.0+, and v23+. On Node.js v18 LTS (still in common use as of 2026), `require(esm)` is not available, and certain edge cases (extension-less bin files, `#!/usr/bin/env node` with no `.mjs` extension) cause silent fallback to CJS loading, which then fails with ERR_REQUIRE_ESM when it hits the first `import` statement.

**Why it happens:**
Node.js used file extension and `"type"` field to determine module mode. The `.js` extension is ambiguous — it inherits from the nearest `package.json`'s `"type"`. A bin file that is installed globally or symlinked via `npm link` may be resolved outside the package directory, losing the `package.json` context that declares `"type": "module"`.

`require(esm)` was only stabilized in Node.js v20.19.0 and v22.12.0 (December 2025). Any older Node.js version in the target environment will not handle synchronous require of ESM modules.

**How to avoid:**
- Set a minimum Node.js engine constraint in `package.json`: `"engines": { "node": ">=20.19.0" }`.
- Use the `.mjs` extension for the CLI entry point (`dist/cli.mjs`) to force ESM mode regardless of context, OR rely on `"type": "module"` in the package.json — do not rely on both.
- Test with `node --version` gate: if the CLI is invoked on Node < 20.19.0, print a human-readable error and exit 1 rather than crashing with a module resolution stack trace.
- Configure TypeScript `outExtension` to emit `.mjs` for the bin entry if targeting the extension-based approach.

**Warning signs:**
- `"engines"` field missing from `packages/cli/package.json`
- No CI matrix testing against Node 20 and Node 22
- The bin file is extension-less (e.g., `bin/logic-md` with no extension and no compile step renaming it)

**Phase to address:** Package setup and CI configuration — before the first published release.

---

### Pitfall 3: Chokidar v4 Glob Removal Breaks Watch Mode Patterns

**What goes wrong:**
Chokidar v4 (September 2024) removed built-in glob support. Any watch pattern like `chokidar.watch('**/*.md')` silently watches the string literal `'**/*.md'` as a file path rather than expanding the glob, resulting in the watcher listening to a non-existent path and never firing change events. The `watch` command appears to start successfully — no errors — but does nothing. This is especially insidious in the `logic-md watch` command, where the developer saves a file and sees no validation output, assuming validation passed silently rather than suspecting the watcher is broken.

Chokidar v5 (November 2025) goes further: it is ESM-only and requires Node.js v20+.

**Why it happens:**
The v3→v4 migration guide covers glob removal, but most CLI scaffolding tutorials and copy-paste examples from StackOverflow still show glob patterns. The failure mode is silent — no thrown error, no warning — because the string is a valid path that simply doesn't exist on disk.

**How to avoid:**
- Never pass glob patterns to `chokidar.watch()` directly. Use `tinyglobby` or `fast-glob` to resolve the glob to an array of absolute paths first, then pass the array to chokidar.
- Alternatively, use the `ignored` option with a filter function: watch the root directory and filter unwanted files with `ignored: (p) => !p.endsWith('.md')`.
- Pin to chokidar v4 (not v5) if needing CJS compatibility; use v5 if the CLI is fully ESM on Node 20+.
- Write an integration test that creates a temporary `.md` file, starts the watcher, modifies the file, and asserts the change event fired within 2 seconds.

**Warning signs:**
- `chokidar.watch('**/*.md')` or any glob string passed as the first argument
- No test that verifies the watcher fires on an actual file change
- Using `usePolling: true` everywhere (performance anti-pattern — see Performance Traps)

**Phase to address:** `logic-md watch` implementation phase.

---

### Pitfall 4: Template File Distribution — Dotfiles Stripped by npm Publish

**What goes wrong:**
The `logic-md init` command ships 10+ built-in templates. Templates for AI agent archetypes likely include files like `.gitignore`, `.env.example`, `.npmrc`, and LOGIC.md scaffolds with dotfile names. The npm publish pipeline strips all dotfiles from the published package by default — `npm publish` treats `.gitignore`, `.npmrc`, and any file starting with `.` as configuration artifacts, not package content. Users who run `logic-md init` get a template directory missing critical files with no error message, just silently absent dotfiles.

The `pnpm pack` behavior differs from `npm pack` for dotfiles, adding a second source of inconsistency in a monorepo that may use either.

**Why it happens:**
npm's file stripping behavior is documented but widely misunderstood. The `"files"` field in `package.json` does NOT override dotfile stripping — you can list `"templates/**"` in `"files"` and npm will still strip `.gitignore` inside that directory.

**How to avoid:**
- Rename dotfile templates during distribution: store them as `_gitignore`, `_env.example`, `_npmrc` in the package, and have the `init` command rename them to their dotfile form during scaffolding. This is the same pattern used by `create-react-app`, `create-next-app`, and most scaffolding CLIs.
- Always verify the published contents with `npm pack --dry-run` before every release and audit the file list for expected templates.
- Do not use `prepare`/`postinstall` zip/unzip workarounds — they require a `postinstall` script which npm installs globally may not execute.

**Warning signs:**
- Template files named with a leading `.` inside the `templates/` directory
- No `npm pack --dry-run` in the release pipeline
- `create-*` test missing from integration test suite (scaffold → verify all expected files exist)

**Phase to address:** `logic-md init` templates phase — template file structure must be decided before writing any templates.

---

### Pitfall 5: Monorepo Build Order — CLI Importing Unbuilt Core

**What goes wrong:**
In a monorepo with `packages/logic-md-core/` and `packages/cli/`, the CLI imports `@logic-md/core`. During development, `npm workspaces` symlinks the package. If `@logic-md/core`'s `dist/` is not built or is stale, the CLI import resolves to either an empty directory (ENOENT on `dist/index.js`) or an outdated compiled output. TypeScript type-checks succeed because `tsconfig` may resolve types from `src/` via project references, masking the missing `dist/` at runtime. This causes the CI pipeline to show passing TypeScript compilation but failing runtime.

**Why it happens:**
TypeScript project references and `tsconfig` `paths` resolve at compile time from source files. Node.js at runtime resolves from `package.json` `exports`, which points to `dist/`. The two resolution systems are independent. If `@logic-md/core` is not pre-built, type-checking passes but `node packages/cli/dist/cli.js` crashes with `Cannot find module '...dist/index.js'`.

**How to avoid:**
- Define a root-level build script that compiles packages in dependency order: `"build": "npm run build -w packages/logic-md-core && npm run build -w packages/cli"`.
- Add a `pretest` hook in `packages/cli/package.json` that asserts `packages/logic-md-core/dist/index.js` exists, or runs the core build.
- In CI, cache `packages/logic-md-core/dist/` between jobs to avoid rebuilding on every run.
- Use TypeScript project references (`"references"` in `tsconfig.json`) so `tsc --build` handles dependency ordering automatically.

**Warning signs:**
- CI job for the CLI does not depend on a prior "build core" step
- `packages/logic-md-core/dist/` is gitignored but no CI step rebuilds it before testing
- `tsconfig.json` in `packages/cli/` uses `"paths"` aliasing `@logic-md/core` to `../logic-md-core/src/` — works in dev, breaks in production

**Phase to address:** Monorepo/CI setup — before any test suite is written for the CLI.

---

### Pitfall 6: Bin Executable Permission Not Set — Silent Install Failure

**What goes wrong:**
After `npm install -g logic-md`, users get `permission denied` when running `logic-md`. The published binary is missing the executable bit (`chmod +x`). This is a known issue tracked in the npm CLI repository (issues #4149, #6906). The file publishes correctly, but on some platforms and with some package manager versions (Yarn Berry, pnpm), the executable permission is not preserved or applied. The symptom is indistinguishable from the CLI not being in PATH.

**Why it happens:**
npm is supposed to set executable bits on files declared in the `"bin"` field automatically, but this relies on the Unix permission bits being present in the tarballed file. If the CLI entry file was created on Windows (no Unix permission bits) or checked into git without execute permission, npm cannot infer it should be executable. The bug is intermittent — works locally, fails for users on different OSes or package managers.

**How to avoid:**
- Ensure the compiled bin file is committed (or generated) with `chmod +x dist/cli.js`.
- Add a `prepare` script to the CLI package: `"prepare": "chmod +x dist/cli.js || true"` — the `|| true` prevents failure on Windows where chmod is unavailable.
- Verify with `npm pack && tar -tvf *.tgz | grep cli.js` — look for `-rwxr-xr-x` in the permissions column.
- Test global install in CI using a fresh npm environment.

**Warning signs:**
- CLI source generated on Windows and committed to git
- No `chmod +x` in any build or prepare script
- No CI step testing `npm install -g` followed by running the binary

**Phase to address:** CLI packaging and release setup phase.

---

### Pitfall 7: Shell Completion Breaks for Paths with Spaces and Special Characters

**What goes wrong:**
The `logic-md completion` feature registers tab completions in bash, zsh, or fish. Completions that suggest file paths (e.g., completing `logic-md validate <TAB>` with LOGIC.md files in the current directory) break when the path contains spaces, parentheses, or `$` characters. In bash, unquoted path completions with spaces cause the shell to split on the space and pass two separate incomplete arguments. In zsh, `compsys` handles quoting automatically but the completion function must be written to use `_files` or `compadd` with proper escaping rather than echoing raw strings to stdout.

The most common failure: the completion script echo-prints raw file paths to stdout (the Node.js-side completion handler), and the shell receives `./workflows/my agent/LOGIC.md` as `./workflows/my` and `agent/LOGIC.md` as two tokens.

**Why it happens:**
Shell completion libraries (tabtab, omelette) handle the shell-side quoting differently per shell. Bash's `COMP_LINE` and `COMP_WORDS` differ from zsh's `$words` and fish's tokenization. Library authors frequently test only with simple paths. The fish shell does not split on spaces within quoted arguments, but its tokenization during completion is distinct from bash. Most Node.js completion tutorials show only the happy path with simple filenames.

**How to avoid:**
- Use `omelette` or the completion system built into `commander` v12+ (which uses `@commander-js/extra-typings` and handles escaping). Avoid writing raw completion scripts by hand.
- Always test completion with: a directory containing spaces (`~/My Projects/`), a file with a `$` in the name, and a deep path (4+ levels). This is the completion test matrix.
- For file path completions, delegate to the shell's native file completion (`compopt -o filenames` in bash, `_files` in zsh, `__fish_complete_path` in fish) rather than returning a list of paths from Node.js. Let the shell handle quoting.
- Do not register global completion that modifies `~/.zshrc`, `~/.bashrc`, or `~/.config/fish/config.fish` without asking for user confirmation and backing up the existing file.

**Warning signs:**
- Completion handler returns `console.log(filePath)` for each path candidate without quoting
- No test with a temp directory containing a space
- Completion scripts modify shell init files during `npm install` without a prompt

**Phase to address:** Shell completion implementation phase — write the test matrix before writing the completion handler.

---

## Technical Debt Patterns

Shortcuts that seem reasonable but create long-term problems.

| Shortcut | Immediate Benefit | Long-term Cost | When Acceptable |
|----------|-------------------|----------------|-----------------|
| CJS output for CLI to avoid ESM setup cost | Works immediately, familiar patterns | Cannot import ESM-only `@logic-md/core`; entire build must be migrated later | Never — ESM is the non-negotiable constraint given the core |
| `chokidar.watch('**/*.md')` glob syntax | Copy from v3 examples, works in dev if v3 is still installed | Silently broken when chokidar v4 is resolved; fires no events | Never — glob removal is a hard break |
| Template dotfiles named as `.gitignore` etc | Mirrors the intended final filename | Stripped by npm publish; ships broken | Never — rename to `_gitignore` convention from day one |
| Skip `engines` field in package.json | Less friction to publish | Users on Node 18 get cryptic ESM errors; support burden increases | Only for internal-only tools; never for public npm packages |
| Hardcode template paths relative to `__dirname` | Simple string concat | `__dirname` is not available in ESM; crashes on first run | Never in ESM — use `import.meta.url` and `fileURLToPath` |
| Mock `process.exit` in unit tests instead of testing real exit behavior | Fast unit test | Masks cases where exit is called with wrong code; integration tests needed | Acceptable in unit tests if integration tests also exist |
| `usePolling: true` globally in chokidar | Fixes WSL/Docker watching | 100%+ CPU on large codebases; kills battery on laptops | Only as explicit user opt-in via `--polling` flag, never as default |
| Semantic diff as line diff of YAML output | Ships in one sprint | YAML serialization order differs between runs; false positives on every diff | Never — key-order normalization is required before diffing |

---

## Integration Gotchas

Common mistakes when connecting CLI to `@logic-md/core`.

| Integration | Common Mistake | Correct Approach |
|-------------|----------------|------------------|
| `@logic-md/core` import | `import core from '@logic-md/core'` (default import on named exports) | `import { parse, validate, compileWorkflow } from '@logic-md/core'` — core exports named functions only, no default export |
| `@logic-md/core` `parse()` | Assuming parse is synchronous and always returns a spec | `parse()` returns `ParseResult` — check `result.success` before accessing `result.data`; `result.error` is a `ParseError` with line info |
| `@logic-md/core` `validate()` | Calling validate without prior parse; passing raw string | `validate()` takes a `LogicSpec` (the parsed object), not a raw YAML string — parse first, validate second |
| `@logic-md/core` `compileWorkflow()` | Ignoring `WorkflowContext` parameter | `compileWorkflow()` requires an `ExecutionContext` / `WorkflowContext` — CLI dry-run must construct a mock context that satisfies the type |
| `gray-matter` (via core) | Directly importing `gray-matter` in CLI as a shortcut | CLI should use `@logic-md/core`'s `parse()` to parse LOGIC.md files — do not duplicate the parsing logic or gray-matter dependency in the CLI package |
| `getSchema()` from core | Assuming the schema JSON is resolvable at runtime via a relative path | `getSchema()` exports the schema object directly; use that, do not attempt to `fs.readFile('schema.json')` from the core dist directory |
| chokidar watch + core validate | Calling `validate()` synchronously in the `change` event before `parse()` completes | Parse is synchronous but file I/O is not — always `await fs.readFile()` before calling parse+validate; do not pass a Buffer |

---

## Performance Traps

Patterns that work at small scale but fail as usage grows.

| Trap | Symptoms | Prevention | When It Breaks |
|------|----------|------------|----------------|
| `usePolling: true` as default in watch mode | CPU pegged at 100% on developer's machine; battery drain; entire system sluggish | Use native fs.watch (default); add `--poll` flag for users who need it (WSL, Docker volumes, NFS) | Immediately on any codebase with 100+ files |
| Re-parsing all LOGIC.md files on every file save in watch mode | Watch mode slows from instant to 500ms+ on medium codebases | Cache parse results keyed by file path + mtime; only re-parse changed files | At ~20 LOGIC.md files in a workspace |
| Calling `compileWorkflow()` in watch mode for every file | Compilation includes DAG resolution — O(n²) steps for complex workflows | Only validate on save (cheap); only compile on explicit `logic-md compile` command (expensive) | Any workflow with 15+ steps |
| Loading all templates into memory at CLI startup | Startup time > 500ms; noticeable on every invocation | Lazy-load templates — only read template files when `logic-md init` is invoked, not on every CLI startup | After 10+ templates are shipped |
| Recursive directory watching without depth limit | `chokidar.watch('.')` with no `depth` option in a repo with `node_modules/` | Always pass `ignored: /node_modules/` to chokidar; add `depth: 5` as a sensible default | Immediately in any project with node_modules |
| `logic-md diff` loading both files and building full AST trees synchronously on large files | CLI hangs for 2-3 seconds on LOGIC.md files with 50+ steps | Stream/chunk large files; bail early if file exceeds a size threshold (suggest pagination) | LOGIC.md files with 50+ steps |

---

## Security Mistakes

Domain-specific security issues for a CLI developer tool.

| Mistake | Risk | Prevention |
|---------|------|------------|
| `logic-md init` writing files without checking for existing files | Overwrites user's existing LOGIC.md spec without warning, data loss | Always check if target file exists; prompt for overwrite confirmation or use `--force` flag |
| Shell completion registration modifying `~/.zshrc` without confirmation | Unexpected modification of shell config; potential breakage of user's shell | Always show what will be written and require explicit opt-in (`logic-md completion install`) |
| Template files containing placeholder API keys or secrets | Users accidentally commit real secrets if they don't notice placeholder format | Use obviously fake placeholders (`your-api-key-here`, not `sk-...`); add `# DO NOT COMMIT` comments |
| `logic-md watch --exec` (hypothetical future feature) | Command injection if user-supplied exec string is passed to `child_process.exec()` | Use `execFile()` with array args, never `exec()` with string interpolation; sandbox the execution |
| CLI reading files from paths supplied as arguments without sanitization | Path traversal — `logic-md validate ../../../../etc/passwd` | Resolve paths with `path.resolve()` and verify they are within the CWD or explicitly allowed directories; reject absolute paths outside project root |

---

## UX Pitfalls

Common user experience mistakes in this domain.

| Pitfall | User Impact | Better Approach |
|---------|-------------|-----------------|
| Validation errors showing only line numbers without file context | User must manually open file to find the error; confusing in multi-file watch mode | Show `file:line:column: error message` format (same as TypeScript compiler output) |
| `logic-md fmt` silently reformatting files | User loses custom YAML formatting without knowing | Show a diff preview by default; require `--write` flag to actually write changes (same as Prettier) |
| Watch mode outputting a wall of text on every save | Terminal flooded; errors hard to spot | Clear terminal on each save cycle (like `tsc --watch`) or use diff output showing only what changed |
| `logic-md diff` outputting raw JSON for semantic changes | Unreadable for humans | Format diff as human-readable text: `step "analyze" → added gate "quality_check"` |
| Crashing with a stack trace on invalid LOGIC.md input | User sees internal implementation details; frightening | Always catch errors at the top-level CLI handler; print friendly error message + suggestion |
| Interactive `logic-md init` with no `--yes` flag for non-interactive use | Cannot be used in CI scripts or `npx` pipelines | Support `--yes` / `-y` to accept all defaults non-interactively |
| `logic-md validate` exiting 0 even when validation errors exist | CI pipelines do not fail on invalid specs | Validation with errors must exit non-zero; document exit codes in `--help` output |

---

## "Looks Done But Isn't" Checklist

Things that appear complete but are missing critical pieces.

- [ ] **ESM setup:** Appears done when TypeScript compiles — verify `node dist/cli.js` (not `ts-node`) runs without ERR_REQUIRE_ESM on Node 20 and Node 22
- [ ] **Watch mode:** Appears done when watcher starts — verify a file save *actually fires* the validate callback by checking the event handler, not just that chokidar doesn't throw
- [ ] **Template init:** Appears done when files are written locally — verify with `npm pack --dry-run` that dotfile-named templates are not stripped; run on a fresh machine
- [ ] **Shell completion:** Appears done when `<TAB>` works for simple paths — test with a directory containing a space and a filename containing `$`
- [ ] **Semantic diff:** Appears done when two different LOGIC.md files show changes — verify that two semantically *identical* specs with different YAML key ordering show no diff (YAML is order-insensitive)
- [ ] **Bin permissions:** Appears done when `npm link` works locally — test `npm pack && npm install -g *.tgz` on a fresh environment and verify `logic-md --version` executes without `permission denied`
- [ ] **Exit codes:** Appears done when commands run — verify `logic-md validate invalid.md; echo $?` returns non-zero; CI gate depends on this
- [ ] **Non-interactive mode:** Appears done when prompts work in terminal — verify `echo "" | logic-md init` or `logic-md init --yes` completes without hanging for TTY input
- [ ] **Core build dependency:** Appears done in local dev — verify CI job for CLI fails gracefully (not with a cryptic ENOENT) when core is not pre-built

---

## Recovery Strategies

When pitfalls occur despite prevention, how to recover.

| Pitfall | Recovery Cost | Recovery Steps |
|---------|---------------|----------------|
| ERR_REQUIRE_ESM shipped to users | HIGH | Patch release converting CLI to `"type": "module"`; re-publish; add engine constraint; post changelog with upgrade instructions |
| Dotfiles missing from published templates | MEDIUM | Rename dotfiles to `_gitignore` convention, rebuild templates, patch release; users re-run `logic-md init` with `--force` |
| Chokidar glob silently broken | LOW | Replace glob string with filter function or tinyglobby pre-resolution; patch release same day |
| Bin permission denied at install | LOW | Add `chmod +x` to prepare script, re-publish patch; affected users run `chmod +x $(which logic-md)` as workaround |
| Semantic diff false positives from key ordering | MEDIUM | Add YAML key-order normalization before diff; patch release; diff output changes so warn users in changelog |
| Shell completion corrupted user's `.zshrc` | HIGH | Provide a `logic-md completion uninstall` command immediately; document manual revert steps; never auto-install completion on `npm install` |
| CLI startup time >1 second | LOW | Profile with `node --prof`; lazy-load heavy imports; patch release |

---

## Pitfall-to-Phase Mapping

How roadmap phases should address these pitfalls.

| Pitfall | Prevention Phase | Verification |
|---------|------------------|--------------|
| ERR_REQUIRE_ESM — CLI consuming ESM core | Phase 1: Package scaffold | `node dist/cli.js` executes on Node 20 without module errors |
| Shebang / Node version compatibility | Phase 1: Package scaffold | CI matrix includes Node 20.19+ and Node 22; `engines` field set |
| Chokidar v4 glob removal | Phase 3: `logic-md watch` | Integration test: create temp file, save it, assert change event fires |
| Template dotfile stripping | Phase 2: `logic-md init` + templates | `npm pack --dry-run` audit before every template PR; dotfiles renamed to `_*` convention |
| Monorepo build order | Phase 1: CI setup | CI pipeline builds core before CLI; pre-test hook verifies `dist/index.js` exists |
| Bin executable permissions | Phase 5: Packaging + release | `npm install -g *.tgz` test in CI; `prepare` script sets `chmod +x` |
| Shell completion edge cases | Phase 4: Shell completion | Completion test matrix: paths with spaces, `$`, deep nesting, 3 shells |
| Interactive prompt testing difficulty | Phase 2: `logic-md init` | Use `mock-stdin` + `--yes` flag; integration tests in addition to unit tests |
| Semantic diff YAML ordering false positives | Phase 6: `logic-md diff` | Test: two logically identical specs with different key order → zero diff output |
| Watch mode CPU from polling | Phase 3: `logic-md watch` | Default uses native fs.watch; `usePolling` only via explicit `--poll` flag |

---

## Sources

- [require(esm) in Node.js: from experiment to stability — Joyee Cheung](https://joyeecheung.github.io/blog/2025/12/30/require-esm-in-node-js-from-experiment-to-stability/) — HIGH confidence, Node.js core team blog post
- [TypeScript in 2025 with ESM and CJS npm publishing is still a mess — Liran Tal](https://lirantal.com/blog/typescript-in-2025-with-esm-and-cjs-npm-publishing) — HIGH confidence, detailed practitioner analysis
- [Migrating from chokidar 3.x to 4.x — DEV Community](https://dev.to/43081j/migrating-from-chokidar-3x-to-4x-5ab5) — HIGH confidence, migration guide from v4 author
- [chokidar GitHub — paulmillr/chokidar](https://github.com/paulmillr/chokidar) — HIGH confidence, official repository
- [Smuggling .gitignore, .npmrc and friends in npm packages — johnnyreilly](https://johnnyreilly.com/smuggling-gitignore-npmrc-in-npm-packages) — HIGH confidence, documented production issue with workaround
- [Files & Ignores — npm/cli Wiki](https://github.com/npm/cli/wiki/Files-&-Ignores) — HIGH confidence, official npm documentation
- [npm publish and pack leaving out files — npm/npm Issue #13106](https://github.com/npm/npm/issues/13106) — HIGH confidence, official issue tracker
- [bin executable permissions not set — npm/cli Issue #4149](https://github.com/npm/cli/issues/4149) — HIGH confidence, official issue tracker
- [bin/codex.js missing execute permission — openai/codex Issue #9520](https://github.com/openai/codex/issues/9520) — HIGH confidence, real production case from 2024
- [Building an npm package compatible with ESM and CJS in 2024 — Snyk](https://snyk.io/blog/building-npm-package-compatible-with-esm-and-cjs-2024/) — MEDIUM confidence, practitioner guide
- [Integration Testing Interactive CLIs — Infinite Red](https://shift.infinite.red/integration-testing-interactive-clis-93af3cc0d56f) — MEDIUM confidence, practitioner guide
- [Vitest should not eat stdin while running non-interactively — vitest-dev/vitest Issue #3928](https://github.com/vitest-dev/vitest/issues/3928) — HIGH confidence, official issue tracker
- [File system watch does not work with mounted volumes — Docker Community Forums](https://forums.docker.com/t/file-system-watch-does-not-work-with-mounted-volumes/12038?page=2) — MEDIUM confidence, community verified
- [chokidar very slow on large network drives — paulmillr/chokidar Issue #970](https://github.com/paulmillr/chokidar/issues/970) — HIGH confidence, official issue tracker
- [Node.js ESM documentation — nodejs.org](https://nodejs.org/api/esm.html) — HIGH confidence, official documentation

---
*Pitfalls research for: CLI developer tool added to @logic-md/core ESM monorepo*
*Researched: 2026-04-03*
