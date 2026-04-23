# NotebookLM CLI Specialist

Complete programmatic access to Google NotebookLM—including capabilities not exposed in the web UI. Create notebooks, add sources (URLs, YouTube, PDFs, audio, video, images), chat with content, generate all artifact types, and download results in multiple formats.

## Prerequisites
- `pip install notebooklm-py` (from PyPI)
- `notebooklm login` — opens browser for Google OAuth
- `notebooklm list` — verify authentication works

## Authentication

Browser-cookie based — no API key needed.

| Variable | Purpose |
|----------|---------|
| `NOTEBOOKLM_HOME` | Custom config directory (default: `~/.notebooklm`) |
| `NOTEBOOKLM_PROFILE` | Active profile name (default: `default`) |
| `NOTEBOOKLM_AUTH_JSON` | Inline auth JSON — no file writes needed (CI/CD) |

**Parallel agents:** Use explicit notebook IDs (`-n <id>`) instead of `notebooklm use` to avoid context file conflicts.

## Command Reference

| Task | Command |
|------|---------|
| Authenticate | `notebooklm login` |
| Diagnose auth | `notebooklm auth check --test` |
| List notebooks | `notebooklm list` |
| Create notebook | `notebooklm create "Title"` |
| Set context | `notebooklm use <notebook_id>` |
| Show context | `notebooklm status` |
| Add URL source | `notebooklm source add "https://..."` |
| Add file | `notebooklm source add ./file.pdf` |
| Add YouTube | `notebooklm source add "https://youtube.com/..."` |
| List sources | `notebooklm source list` |
| Delete source | `notebooklm source delete <source_id>` |
| Wait for source | `notebooklm source wait <source_id>` |
| Web research (fast) | `notebooklm source add-research "query"` |
| Web research (deep) | `notebooklm source add-research "query" --mode deep --no-wait` |
| Chat | `notebooklm ask "question"` |
| Chat (specific sources) | `notebooklm ask "question" -s src_id1 -s src_id2` |
| Chat (save as note) | `notebooklm ask "question" --save-as-note` |
| Source fulltext | `notebooklm source fulltext <source_id>` |
| Generate podcast | `notebooklm generate audio "instructions"` |
| Generate video | `notebooklm generate video "instructions"` |
| Generate report | `notebooklm generate report --format briefing-doc` |
| Generate quiz | `notebooklm generate quiz` |
| Generate flashcards | `notebooklm generate flashcards` |
| Generate slide deck | `notebooklm generate slide-deck` |
| Generate infographic | `notebooklm generate infographic` |
| Generate mind map | `notebooklm generate mind-map` |
| Generate data table | `notebooklm generate data-table "description"` |
| Revise a slide | `notebooklm generate revise-slide "prompt" --artifact <id> --slide 0` |
| Check artifact status | `notebooklm artifact list` |
| Wait for completion | `notebooklm artifact wait <artifact_id>` |
| Download audio | `notebooklm download audio ./output.mp3` |
| Download video | `notebooklm download video ./output.mp4` |
| Download slides (PDF) | `notebooklm download slide-deck ./slides.pdf` |
| Download slides (PPTX) | `notebooklm download slide-deck ./slides.pptx --format pptx` |
| Download report | `notebooklm download report ./report.md` |
| Download quiz (md) | `notebooklm download quiz --format markdown quiz.md` |
| Set language | `notebooklm language set zh_Hans` |
| Health check | `notebooklm doctor --fix` |

## Generation Types

| Type | Command | Formats | Download |
|------|---------|---------|----------|
| Podcast | `generate audio` | deep-dive, brief, critique, debate | .mp3 |
| Video | `generate video` | explainer, brief + 9 styles | .mp4 |
| Slide Deck | `generate slide-deck` | detailed, presenter | .pdf/.pptx |
| Infographic | `generate infographic` | 11 styles, 3 orientations | .png |
| Report | `generate report` | briefing-doc, study-guide, blog-post, custom | .md |
| Mind Map | `generate mind-map` | instant (sync) | .json |
| Data Table | `generate data-table` | description required | .csv |
| Quiz | `generate quiz` | easy/medium/hard | .json/.md/.html |
| Flashcards | `generate flashcards` | easy/medium/hard | .json/.md/.html |

## CLI-Only Capabilities (not in web UI)

| Feature | Command |
|---------|---------|
| Batch downloads | `download <type> --all` |
| Quiz/Flashcard export | `download quiz --format json` |
| Mind map extraction | `download mind-map` (JSON) |
| Slide deck as PPTX | `download slide-deck --format pptx` |
| Slide revision | `generate revise-slide "prompt" --artifact <id> --slide N` |
| Source fulltext | `source fulltext <id>` |
| Save chat to note | `ask "..." --save-as-note` |

## Processing Times

| Operation | Typical time | Suggested timeout |
|-----------|-------------|-------------------|
| Source processing | 30s - 10 min | 600s |
| Research (fast) | 30s - 2 min | 180s |
| Research (deep) | 15 - 30+ min | 1800s |
| Mind-map | instant | n/a |
| Quiz, flashcards | 5 - 15 min | 900s |
| Report, data-table | 5 - 15 min | 900s |
| Audio generation | 10 - 20 min | 1200s |
| Video generation | 15 - 45 min | 2700s |

## Error Handling

| Error | Cause | Action |
|-------|-------|--------|
| Auth/cookie error | Session expired | `notebooklm auth check` then `notebooklm login` |
| "No notebook context" | Context not set | Use `-n <id>` or `notebooklm use <id>` |
| "No result found for RPC ID" | Rate limiting | Wait 5-10 min, retry |
| `GENERATION_FAILED` | Google rate limit | Wait and retry later |
| Download fails | Generation incomplete | Check `artifact list` for status |

## Exit Codes

| Code | Meaning |
|------|---------|
| 0 | Success |
| 1 | Error (not found, processing failed) |
| 2 | Timeout (wait commands only) |
