import { describe, it, expect } from "vitest"
import { PluginManifestSchema } from "@/types/plugin"

const base = {
  id: "demo",
  icon: "box",
  color: "#fff",
  name: "Demo",
  version: "1.0.0",
  description: "demo plugin",
  skills: [],
}

describe("PluginManifestSchema covenant field", () => {
  it("accepts a manifest with no covenant field", () => {
    const parsed = PluginManifestSchema.parse(base)
    expect(parsed.covenant).toBeUndefined()
  })

  it("accepts a relative covenant path string", () => {
    const parsed = PluginManifestSchema.parse({ ...base, covenant: "./COVENANT.md" })
    expect(parsed.covenant).toBe("./COVENANT.md")
  })

  it("rejects a non-string covenant value", () => {
    expect(() => PluginManifestSchema.parse({ ...base, covenant: 42 })).toThrow()
  })
})
