import { describe, it } from "vitest"
import * as helpers from "./_helpers"
void helpers
describe("POST /api/knowledge-bases/[id]/documents/url", () => {
  it.todo("URL ingest happy path returns {documentId, status: 'queued'}")
  it.todo("Firecrawl 502 surfaces upstream error message")
  it.todo("private IP (10.0.0.1) URL rejected with 400")
  it.todo("localhost URL rejected with 400")
  it.todo("169.254.169.254 (AWS metadata) URL rejected with 400")
  it.todo("missing Firecrawl credential returns 400")
  it.todo("returns 401 when unauthenticated")
})
