import { describe, it } from "vitest"
import * as helpers from "./_helpers"
void helpers
describe("GET /api/knowledge-bases/[id]/documents/[docId]/status", () => {
  it.todo("returns {documentId, status, chunkCount, errorMessage, indexedAt, createdAt}")
  it.todo("returns 404 when document not owned by user")
  it.todo("returns 401 when unauthenticated")
})
