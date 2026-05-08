import { describe, it } from "vitest"
import * as helpers from "./_helpers"
void helpers
describe("POST /api/knowledge-bases/[id]/documents/[docId]/reindex", () => {
  it.todo("URL source: re-fetches and re-enqueues with same documentId")
  it.todo("file source: returns 400 'Reindex requires re-upload for file sources'")
  it.todo("returns 404 when document not owned by user")
  it.todo("returns 401 when unauthenticated")
})
