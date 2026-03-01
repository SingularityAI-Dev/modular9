import { z } from "zod"

export const PluginManifestSchema = z.strictObject({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  version: z.string().regex(/^\d+\.\d+\.\d+$/, "Version must follow semver format (e.g. 1.0.0)"),
  icon: z.string(),
  color: z.string(),
  skills: z.array(z.string()),
  mcp: z
    .array(
      z.strictObject({
        name: z.string(),
        server: z.string(),
      })
    )
    .optional(),
})

export type PluginManifest = z.infer<typeof PluginManifestSchema>

export type SkillDefinition = {
  name: string
  description: string
  content: string
  /** Optional JSON string declaring the expected input shape for this skill.
   *  Extracted from skill frontmatter (inputSchema field).
   *  Used by the look-ahead filter for schema normalization (LOOK-05).
   *  null when absent from frontmatter or when frontmatter value is invalid JSON. */
  inputSchema?: string | null
}
