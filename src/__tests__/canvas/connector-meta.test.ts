import { describe, it, expect } from "vitest"
import { CONNECTOR_META } from "@/lib/canvas/connector-meta"
import { CONNECTOR_PLUGIN_IDS } from "@/lib/execution/connectors/types"

// Characterization tests for the connector metadata table (remediation plan
// Phase 1). Written before the extraction from advanced-settings-dialog.tsx;
// they pin the invariants the UI relies on so the move is provably lossless.

describe("CONNECTOR_META", () => {
  const metaKeys = Object.keys(CONNECTOR_META)
  // The exported view is string-keyed with undefined-aware indexing; every
  // key present in the object is definitionally populated.
  const entries = Object.entries(CONNECTOR_META).map(
    ([id, meta]) => [id, meta!] as const,
  )

  it("covers exactly the CONNECTOR_PLUGIN_IDS SSOT (no drift in either direction)", () => {
    expect(metaKeys.sort()).toEqual([...CONNECTOR_PLUGIN_IDS].sort())
  })

  it("every entry has a non-empty label and a color", () => {
    for (const [id, meta] of entries) {
      expect(meta.label, `${id} label`).toBeTruthy()
      expect(meta.color, `${id} color`).toMatch(/^#/)
    }
  })

  it("authFields keys are unique per connector and every field has label + type", () => {
    for (const [id, meta] of entries) {
      const keys = meta.authFields.map((f) => f.key)
      expect(new Set(keys).size, `${id} duplicate authField keys`).toBe(keys.length)
      for (const f of meta.authFields) {
        expect(f.label, `${id}.${f.key} label`).toBeTruthy()
        expect(["text", "password", "textarea"], `${id}.${f.key} type`).toContain(f.type)
      }
    }
  })

  it("action values are unique per connector and every action has a label", () => {
    for (const [id, meta] of entries) {
      const values = meta.actions.map((a) => a.value)
      expect(new Set(values).size, `${id} duplicate action values`).toBe(values.length)
      for (const a of meta.actions) {
        expect(a.label, `${id} action ${a.value} label`).toBeTruthy()
      }
    }
  })
})
