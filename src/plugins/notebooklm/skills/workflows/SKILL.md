# NotebookLM Workflow Patterns

Automated workflows for common NotebookLM tasks using the CLI. These patterns support both interactive and fully automated (subagent) execution.

## Research to Podcast (Interactive)

**Time:** 5-10 minutes total

1. `notebooklm create "Research: [topic]"` — create notebook
2. `notebooklm source add "https://..."` for each URL/document
3. Wait for sources: `notebooklm source list --json` until all status=READY
4. `notebooklm generate audio "Focus on [specific angle]"` — start generation
5. Note the artifact ID returned
6. Check `notebooklm artifact list` later for status
7. `notebooklm download audio ./podcast.mp3` when complete

## Research to Podcast (Automated / Subagent)

**Time:** 5-10 minutes, runs in background

1. Create notebook and add sources as usual
2. Wait for sources to be ready (`source wait` or check `source list --json`)
3. Run `notebooklm generate audio "..." --json` → parse `artifact_id`
4. Spawn a background agent to wait and download:
   ```
   Wait for artifact {artifact_id} in notebook {notebook_id} to complete.
   Use: notebooklm artifact wait {artifact_id} -n {notebook_id} --timeout 600
   Then: notebooklm download audio ./podcast.mp3 -a {artifact_id} -n {notebook_id}
   ```
5. Main conversation continues while agent waits

## Document Analysis

**Time:** 1-2 minutes

1. `notebooklm create "Analysis: [project]"`
2. `notebooklm source add ./doc.pdf` (or URLs)
3. `notebooklm ask "Summarize the key points"`
4. `notebooklm ask "What are the main arguments?"`
5. Continue chatting as needed

## Bulk Import with Source Waiting

**Time:** Varies by source count

1. Add sources with `--json` to capture IDs:
   ```bash
   notebooklm source add "https://url1.com" --json  # → {"source_id": "abc..."}
   notebooklm source add "https://url2.com" --json  # → {"source_id": "def..."}
   ```
2. Spawn a background agent to wait for all sources:
   ```
   Wait for sources {source_ids} in notebook {notebook_id} to be ready.
   For each: notebooklm source wait {id} -n {notebook_id} --timeout 120
   Report when all ready or if any fail.
   ```
3. Once sources are ready, proceed with chat or generation

**Why wait?** Sources must be indexed before chat or generation. Takes 10-60s per source.

## Deep Research Pipeline

**Time:** 2-5 minutes, runs in background

1. Create notebook: `notebooklm create "Research: [topic]"`
2. Start deep research (non-blocking):
   ```bash
   notebooklm source add-research "topic query" --mode deep --no-wait
   ```
3. Spawn a background agent to wait and import:
   ```
   Wait for research in notebook {notebook_id} to complete and import sources.
   Use: notebooklm research wait -n {notebook_id} --import-all --timeout 300
   Report how many sources were imported.
   ```
4. Main conversation continues while agent waits

**Research modes:**
- `--mode fast` — specific topic, quick overview (5-10 sources, seconds)
- `--mode deep` — broad topic, comprehensive analysis (20+ sources, 2-5 min)
- `--from web` — search the web (default)
- `--from drive` — search Google Drive

## Multi-Format Output Pipeline

Generate multiple artifact types from the same notebook:

1. Create notebook and add sources
2. Wait for sources to be ready
3. Generate in parallel (each is independent):
   ```bash
   notebooklm generate audio "Key findings" --json
   notebooklm generate report --format briefing-doc --json
   notebooklm generate quiz --json
   notebooklm generate mind-map  # instant, no wait needed
   ```
4. Download each when complete:
   ```bash
   notebooklm download audio ./podcast.mp3
   notebooklm download report ./report.md
   notebooklm download quiz --format markdown ./quiz.md
   notebooklm download mind-map ./map.json
   ```

## JSON Output for Automation

All commands support `--json` for machine-readable output:

```bash
notebooklm list --json
# {"notebooks": [{"id": "...", "title": "...", "created_at": "..."}]}

notebooklm source add "https://..." --json
# {"source_id": "def456...", "title": "Example", "status": "processing"}

notebooklm generate audio "..." --json
# {"task_id": "xyz789...", "status": "pending"}

notebooklm ask "question" --json
# {"answer": "...", "conversation_id": "...", "references": [...]}
```

## Autonomy Rules

**Run automatically (no confirmation needed):**
- status, auth check, list, source list, artifact list
- language list/get/set, use, create, ask, history
- source add, profile operations, doctor

**Ask before running:**
- delete (destructive)
- generate * (long-running, may fail)
- download * (writes to filesystem)
- ask --save-as-note (writes a note)
