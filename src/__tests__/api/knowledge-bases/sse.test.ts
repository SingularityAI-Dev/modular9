import { describe, it } from "vitest"
import * as helpers from "./_helpers"
void helpers
describe("GET /api/knowledge-bases/[id]/events (SSE)", () => {
  it.todo("returns 404 when KB not owned by user (IDOR before stream open)")
  it.todo("returns 401 when unauthenticated")
  it.todo("Vercel path uses kb:<kbId>:events list key")
  it.todo("self-host path subscribes to kb:<kbId>:progress channel")
})
