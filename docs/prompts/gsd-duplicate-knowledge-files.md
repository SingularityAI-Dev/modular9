/gsd:quick

# TASK: Duplicate Modular9 knowledge-base files to mod-project/ for Claude.ai upload

## Context
I need to upload a curated set of source files to my Claude.ai project's knowledge base. Rather than move or symlink files, create a **copy** of each one into a new top-level folder `mod-project/` at the repo root. Originals must remain untouched. Preserve directory structure inside `mod-project/` so I can identify where each file lives in the real codebase.

## Rules
- **COPY only, never move.** Use `cp`, not `mv`.
- Preserve the relative path inside `mod-project/` (e.g. `src/lib/plugins/packs.ts` → `mod-project/src/lib/plugins/packs.ts`).
- Create parent directories as needed (`mkdir -p`).
- If a file does not exist at the expected path, log it to `mod-project/_MISSING.txt` with the expected path — do NOT fail the whole operation.
- After copying, print a summary: total files copied, total missing, final folder size.
- Do NOT add `mod-project/` to `.gitignore` — I'll delete it manually after upload.
- Do NOT commit anything.

## Files to copy (19 files)

### Single sources of truth
1. `src/lib/plugins/packs.ts`
2. `src/lib/plugins/custom-skills.ts`
3. `src/lib/templates/index.ts`
4. `src/lib/composer-constants.ts` *(or wherever COMPOSER_HEADLINE/SUBTEXT/EXAMPLE_PROMPTS live — search if path differs)*

### Execution engine
5. `src/lib/execution/default-model.ts`
6. `src/lib/execution/agent-runner.ts`
7. `src/lib/execution/logic-middleware.ts`
8. `src/lib/execution/error-normalizer.ts`
9. `src/lib/execution/llm-gateway.ts`
10. `src/lib/execution/look-ahead-filter.ts`
11. `src/lib/execution/queue.ts`
12. `src/lib/execution/errors.ts`

### Worker
13. `src/workers/execution.worker.ts`

### Auth
14. `src/lib/auth/auth-helpers.ts`

### DB / schema
15. `src/lib/db/schema.ts`

### Server actions
16. `src/actions/agent.ts`

### Deployment
17. `render.yaml`

### MCP + Claude Code integration
18. `.claude/skills/modular9/SKILL.md`
19. `.claude/commands/modular9/` *(copy the whole directory — all 5 slash command files)*

### Bonus (if present)
- `packages/modular9-mcp/src/index.ts` *(or equivalent entry file — the 8-tool MCP server)*
- `packages/modular9-mcp/package.json`

## Execution

```bash
# From repo root
mkdir -p mod-project

# Helper: copy with path preservation, log if missing
copy_file() {
  local src="$1"
  if [ -e "$src" ]; then
    mkdir -p "mod-project/$(dirname "$src")"
    cp -r "$src" "mod-project/$src"
    echo "✓ $src"
  else
    echo "✗ MISSING: $src" | tee -a mod-project/_MISSING.txt
  fi
}

# Run for every path in the list above
copy_file "src/lib/plugins/packs.ts"
copy_file "src/lib/plugins/custom-skills.ts"
copy_file "src/lib/templates/index.ts"
copy_file "src/lib/composer-constants.ts"
copy_file "src/lib/execution/default-model.ts"
copy_file "src/lib/execution/agent-runner.ts"
copy_file "src/lib/execution/logic-middleware.ts"
copy_file "src/lib/execution/error-normalizer.ts"
copy_file "src/lib/execution/llm-gateway.ts"
copy_file "src/lib/execution/look-ahead-filter.ts"
copy_file "src/lib/execution/queue.ts"
copy_file "src/lib/execution/errors.ts"
copy_file "src/workers/execution.worker.ts"
copy_file "src/lib/auth/auth-helpers.ts"
copy_file "src/lib/db/schema.ts"
copy_file "src/actions/agent.ts"
copy_file "render.yaml"
copy_file ".claude/skills/modular9/SKILL.md"
copy_file ".claude/commands/modular9"
copy_file "packages/modular9-mcp/src/index.ts"
copy_file "packages/modular9-mcp/package.json"

# If composer-constants path is wrong, try to find it
if [ ! -e "mod-project/src/lib/composer-constants.ts" ]; then
  echo "Searching for composer constants file..."
  found=$(grep -rl "COMPOSER_HEADLINE\|EXAMPLE_PROMPTS" src/ 2>/dev/null | head -1)
  if [ -n "$found" ]; then
    copy_file "$found"
    echo "→ Found composer constants at: $found"
  fi
fi

# Summary
echo ""
echo "=== SUMMARY ==="
echo "Files copied: $(find mod-project -type f ! -name '_MISSING.txt' | wc -l)"
echo "Files missing: $([ -f mod-project/_MISSING.txt ] && wc -l < mod-project/_MISSING.txt || echo 0)"
echo "Folder size: $(du -sh mod-project | cut -f1)"
echo ""
echo "Done. Review mod-project/_MISSING.txt for any gaps, then upload mod-project/ to Claude.ai."
```

## Acceptance criteria
- `mod-project/` exists at repo root
- All listed files copied with preserved structure
- `_MISSING.txt` lists any paths that didn't resolve (so I can find them manually)
- Original files unchanged (git status should show only the new `mod-project/` untracked folder)
- No commits made

## After completion
Print: "Ready to upload. Run `tree mod-project/ -L 4` to review structure."
