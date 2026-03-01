import fs from "fs"
import path from "path"
import { PluginManifestSchema, type PluginManifest, type SkillDefinition } from "@/types/plugin"

const PLUGINS_DIR = path.join(process.cwd(), "src/plugins")

/**
 * Reads all plugin directories and returns validated plugin manifests.
 * Invalid plugins are logged and skipped — they do not crash the registry.
 *
 * NOTE: Server-only module. Never import in 'use client' files.
 */
export async function loadPlugins(): Promise<PluginManifest[]> {
  let entries: fs.Dirent[]

  try {
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- PLUGINS_DIR is a server-side constant derived from process.cwd(), not user input
    entries = await fs.promises.readdir(PLUGINS_DIR, { withFileTypes: true })
  } catch (err) {
    console.error("[registry] Failed to read plugins directory:", err)
    return []
  }

  const plugins: PluginManifest[] = []

  for (const entry of entries) {
    if (!entry.isDirectory()) continue

    const pluginDir = path.join(PLUGINS_DIR, entry.name)
    const manifestPath = path.join(pluginDir, "plugin.json")

    let raw: string
    try {
      // eslint-disable-next-line security/detect-non-literal-fs-filename -- path built from fs.Dirent.name (filesystem listing, not user input)
      raw = await fs.promises.readFile(manifestPath, "utf-8")
    } catch (err) {
      console.error(`[registry] Could not read plugin.json for "${entry.name}":`, err)
      continue
    }

    let parsed: unknown
    try {
      parsed = JSON.parse(raw)
    } catch (err) {
      console.error(`[registry] Invalid JSON in plugin.json for "${entry.name}":`, err)
      continue
    }

    const result = PluginManifestSchema.safeParse(parsed)
    if (!result.success) {
      console.error(
        `[registry] Plugin "${entry.name}" failed Zod validation:`,
        result.error.issues
      )
      continue
    }

    plugins.push(result.data)
  }

  return plugins
}

/**
 * Reads and parses a single skill markdown file, extracting YAML frontmatter
 * and the markdown body as the system prompt content.
 *
 * For Phase 3 agent runner use. Frontmatter parsing uses a regex split on ---
 * with no external dependency.
 */
export async function loadSkillContent(
  pluginId: string,
  skillName: string
): Promise<SkillDefinition> {
  // Sanitize inputs to prevent path traversal attacks (../../etc/passwd style)
  const safePluginId = path.basename(pluginId)
  const safeSkillName = path.basename(skillName)
  const skillPath = path.join(PLUGINS_DIR, safePluginId, "skills", `${safeSkillName}.md`)
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- sanitized via path.basename above
  const raw = await fs.promises.readFile(skillPath, "utf-8")

  // Split on --- frontmatter delimiters
  const parts = raw.split(/^---\s*$/m)

  // parts[0] = empty string before first ---, parts[1] = frontmatter, parts[2+] = body
  const frontmatter = parts.length >= 3 ? parts[1] : ""
  const content = parts.length >= 3 ? parts.slice(2).join("---").trim() : raw.trim()

  // Parse simple key: value YAML frontmatter (no nested structures needed)
  const nameMatch = frontmatter.match(/^name:\s*(.+)$/m)
  const descriptionMatch = frontmatter.match(/^description:\s*(.+)$/m)

  // Extract optional inputSchema field — a JSON string literal in YAML
  // Format: inputSchema: '{"field": "type"}' or inputSchema: "{\"field\": \"type\"}"
  // We accept both single-quoted and double-quoted YAML string values.
  // On invalid JSON, we silently set null — inputSchema is optional (LOOK-05)
  let inputSchema: string | null = null
  const inputSchemaMatch = frontmatter.match(/^inputSchema:\s*['"]?(.*?)['"]?\s*$/m)
  if (inputSchemaMatch) {
    const rawSchema = inputSchemaMatch[1].trim()
    // Validate it is parseable JSON before accepting
    try {
      JSON.parse(rawSchema)
      inputSchema = rawSchema
    } catch {
      console.warn(
        `[registry] inputSchema for skill "${skillName}" is not valid JSON — ignoring`
      )
      inputSchema = null
    }
  }

  return {
    name: nameMatch ? nameMatch[1].trim() : skillName,
    description: descriptionMatch ? descriptionMatch[1].trim() : "",
    content,
    inputSchema,
  }
}
