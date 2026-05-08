import { describe, it } from "vitest"
import * as helpers from "./_helpers"
void helpers
describe("POST /api/knowledge-bases/[id]/documents (multipart)", () => {
  it.todo("3MB pdf upload returns {documentId, status: 'queued'} 202")
  it.todo("5MB upload returns 413 with 4MB Vercel Hobby cap message")
  it.todo("Content-Length > 4MB rejected before formData parse")
  it.todo(".exe upload returns 415")
  it.todo("missing 'file' field returns 400")
  it.todo("returns 404 when KB not owned by user")
  it.todo("returns 401 when unauthenticated")
})
