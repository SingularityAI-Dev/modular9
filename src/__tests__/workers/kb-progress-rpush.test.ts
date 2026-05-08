import { describe, it } from "vitest"

describe("Worker KB progress publisher (D-20 patch)", () => {
  it.todo("publishKBProgress calls publish on kb:<kbId>:progress channel")
  it.todo("publishKBProgress also calls rpush on kb:<kbId>:events list (NEW)")
  it.todo("publishKBProgress calls expire on kb:<kbId>:events with 600s TTL (NEW)")
  it.todo("rpush failure does not throw (publish path remains primary)")
})

describe("Worker handler documentId pass-through", () => {
  it.todo("ingestDocument is called with documentId from job.data")
  it.todo("retry cleanup deletes chunks by documentId FK (not metadata source)")
})
