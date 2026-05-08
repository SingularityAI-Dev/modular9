import { describe, it } from "vitest"
import * as helpers from "./_helpers"
void helpers
describe("Auth matrix across all KB routes", () => {
  it.todo("GET /api/knowledge-bases returns 401 unauth")
  it.todo("POST /api/knowledge-bases returns 401 unauth")
  it.todo("GET /api/knowledge-bases/[id] returns 401 unauth")
  it.todo("PATCH /api/knowledge-bases/[id] returns 401 unauth")
  it.todo("DELETE /api/knowledge-bases/[id] returns 401 unauth")
  it.todo("POST /api/knowledge-bases/[id]/documents returns 401 unauth")
  it.todo("POST /api/knowledge-bases/[id]/documents/url returns 401 unauth")
  it.todo("DELETE /api/knowledge-bases/[id]/documents/[docId] returns 401 unauth")
  it.todo("GET /api/knowledge-bases/[id]/documents/[docId]/status returns 401 unauth")
  it.todo("POST /api/knowledge-bases/[id]/documents/[docId]/reindex returns 401 unauth")
  it.todo("GET /api/knowledge-bases/[id]/events returns 401 unauth")
  it.todo("sentinel userId rejected on POST /api/knowledge-bases")
  it.todo("sentinel userId rejected on POST /api/knowledge-bases/[id]/documents")
})
