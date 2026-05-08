import { describe, it } from "vitest"
import * as helpers from "./_helpers"
void helpers
describe("GET /api/knowledge-bases/[id]", () => {
  it.todo("returns KB with embedded documents ordered by createdAt DESC")
  it.todo("returns 404 when KB not owned by user (IDOR)")
  it.todo("returns 401 when unauthenticated")
})
