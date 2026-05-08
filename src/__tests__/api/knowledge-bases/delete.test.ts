import { describe, it } from "vitest"
import * as helpers from "./_helpers"
void helpers
describe("DELETE /api/knowledge-bases/[id]", () => {
  it.todo("returns 400 when ?confirm=true missing")
  it.todo("deletes KB when ?confirm=true present")
  it.todo("returns 404 when KB not owned (IDOR)")
  it.todo("returns 401 when unauthenticated")
})
