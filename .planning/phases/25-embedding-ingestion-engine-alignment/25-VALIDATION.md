---
phase: 25
slug: embedding-ingestion-engine-alignment
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-04-19
---

# Phase 25 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | vitest 3.2.4 |
| **Config file** | `vitest.config.ts` (root) |
| **Quick run command** | `pnpm test src/__tests__/knowledge-base --run --reporter=dot` |
| **Full suite command** | `pnpm test src/__tests__/knowledge-base --run` |
| **Estimated runtime** | ~30 seconds (knowledge-base subset); ~2 min full `pnpm test` |

---

## Sampling Rate

- **After every task commit:** Run `pnpm test src/__tests__/knowledge-base --run --reporter=dot`
- **After every plan wave:** Run `pnpm test src/__tests__/knowledge-base --run`
- **Before `/gsd-verify-work`:** `pnpm test` (full suite) + `pnpm lint` must be green
- **Max feedback latency:** 30 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 25-01-01 | 01 | 1 | KB-INGEST-01 | — | N/A | integration (psql) | `psql $DATABASE_URL -c "\d knowledge_chunks"` then grep `vector(1024)` | ❌ W0 | ⬜ pending |
| 25-01-02 | 01 | 1 | KB-INGEST-02 | — | N/A | integration (psql) | `psql $DATABASE_URL -c "\d knowledge_bases"` then grep `document_count`, `last_ingested_at` | ❌ W0 | ⬜ pending |
| 25-02-01 | 02 | 2 | KB-INGEST-03 | T-25-01 | `embed()` throws `MissingCredentialError` without NVIDIA key (not silent empty) | unit (mocked NIM) | `pnpm test src/__tests__/knowledge-base/embed.test.ts --run` | ❌ W0 | ⬜ pending |
| 25-02-02 | 02 | 2 | KB-INGEST-03 | — | N/A | unit (mocked NIM, 1024-dim assertion) | `pnpm test src/__tests__/knowledge-base/embed.test.ts --run` | ❌ W0 | ⬜ pending |
| 25-02-03 | 02 | 2 | KB-INGEST-03 | — | 429 retry bounded at 3 attempts, then throws | unit (fake timers) | `pnpm test src/__tests__/knowledge-base/embed.test.ts --run` | ❌ W0 | ⬜ pending |
| 25-03-01 | 03 | 2 | KB-INGEST-04 | — | N/A | unit (regression) | `pnpm test src/__tests__/knowledge-base/chunk.test.ts --run` | ❌ W0 | ⬜ pending |
| 25-04-01 | 04 | 2 | KB-INGEST-05 | T-25-02 | `extractPdf()` throws `DocumentExtractionError` on corrupt buffer (no panic) | unit (fixture) | `pnpm test src/__tests__/knowledge-base/extract.pdf.test.ts --run` | ❌ W0 | ⬜ pending |
| 25-04-02 | 04 | 2 | KB-INGEST-05 | T-25-02 | `extractDocx()` throws `DocumentExtractionError` on corrupt buffer | unit (fixture) | `pnpm test src/__tests__/knowledge-base/extract.docx.test.ts --run` | ❌ W0 | ⬜ pending |
| 25-04-03 | 04 | 2 | KB-INGEST-05 | — | N/A | unit (fixture) | `pnpm test src/__tests__/knowledge-base/extract.markdown.test.ts --run` | ❌ W0 | ⬜ pending |
| 25-04-04 | 04 | 2 | KB-INGEST-05 | — | N/A | unit (fixture) | `pnpm test src/__tests__/knowledge-base/extract.text.test.ts --run` | ❌ W0 | ⬜ pending |
| 25-05-01 | 05 | 3 | KB-INGEST-06 | T-25-03 | `ingestDocument` verifies `kbId` belongs to `userId` inside tx (IDOR guard) | integration (real DB, NIM mocked) | `pnpm test src/__tests__/knowledge-base/ingest.test.ts --run` | ❌ W0 | ⬜ pending |
| 25-05-02 | 05 | 3 | KB-INGEST-06 | — | Tx rollback on embed/insert failure — no chunk rows remain | integration (fake failure) | `pnpm test src/__tests__/knowledge-base/ingest.test.ts --run` | ❌ W0 | ⬜ pending |
| 25-05-03 | 05 | 3 | KB-INGEST-06 | — | Counter updates on success: `chunkCount`, `documentCount`, `lastIngestedAt` | integration | `pnpm test src/__tests__/knowledge-base/ingest.test.ts --run` | ❌ W0 | ⬜ pending |
| 25-06-01 | 06 | 3 | KB-INGEST-07 | — | Full suite green | smoke | `pnpm test src/__tests__/knowledge-base --run` | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

*Final Task IDs to be assigned by planner; rows above reflect the expected shape.*

---

## Wave 0 Requirements

- [ ] `src/__tests__/knowledge-base/embed.test.ts` — covers KB-INGEST-03 (happy path, missing credential, 429 retry × 3)
- [ ] `src/__tests__/knowledge-base/chunk.test.ts` — covers KB-INGEST-04 (regression: `chunkText()` output unchanged)
- [ ] `src/__tests__/knowledge-base/extract.pdf.test.ts` — covers KB-INGEST-05 PDF (plain, unicode, empty, corrupt)
- [ ] `src/__tests__/knowledge-base/extract.docx.test.ts` — covers KB-INGEST-05 DOCX (plain, unicode, empty, corrupt)
- [ ] `src/__tests__/knowledge-base/extract.markdown.test.ts` — covers KB-INGEST-05 MD passthrough
- [ ] `src/__tests__/knowledge-base/extract.text.test.ts` — covers KB-INGEST-05 TXT passthrough
- [ ] `src/__tests__/knowledge-base/ingest.test.ts` — covers KB-INGEST-06 (happy path, rollback, counter updates)
- [ ] `src/__tests__/knowledge-base/_helpers.ts` — shared NIM fetch mock + `readFixture(name): Buffer` helper
- [ ] `tests/fixtures/kb/plain.pdf`, `unicode.pdf`, `empty.pdf`, `corrupt.pdf` — real small sample PDFs (<50KB each)
- [ ] `tests/fixtures/kb/plain.docx`, `unicode.docx`, `empty.docx`, `corrupt.docx` — real small sample DOCXs
- [ ] `tests/fixtures/kb/plain.md`, `tests/fixtures/kb/plain.txt` — UTF-8 strings
- [ ] `pdf-parse@^2` + `mammoth@^1.12` installed via `pnpm add`

*All test files and fixtures are MISSING → every row in the Per-Task Verification Map depends on Wave 0.*

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| pgvector extension enabled on target DB | KB-INGEST-01 | Infrastructure pre-flight; cannot be asserted by app-level test without credentials | `psql $DATABASE_URL -c "SELECT * FROM pg_extension WHERE extname='vector';"` — expect 1 row |
| Migration 0007 applied in target env | KB-INGEST-01, KB-INGEST-02 | `pnpm db:migrate` is an operational step (destructive: DELETE FROM knowledge_chunks). Requires human gate. | Run `pnpm db:migrate` against dev/staging; confirm via `\d knowledge_chunks` showing `vector(1024)` and zero rows |
| NVIDIA NIM live smoke (real API key) | KB-INGEST-03 (A4 assumption) | Unit tests mock NIM; real 1024-dim verification needs live key | One-off test: `embed(["hello"], <user-with-nvidia-key>)` and assert `vectors[0].length === 1024` |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags (all commands use `--run`)
- [ ] Feedback latency < 30s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
