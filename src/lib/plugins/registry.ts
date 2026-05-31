import fs from "fs"
import path from "path"
import { parse, type LogicSpec } from "@logic-md/core"
import {
  ClaudePluginSchema,
  Modular9ExtensionsSchema,
  McpConfigSchema,
  PluginManifestSchema,
  type PluginManifest,
  type SkillDefinition,
  type CommandDefinition,
} from "@/types/plugin"
import { isKnowledgeBaseEnabled } from "@/lib/feature-flags"

const PLUGINS_DIR = path.join(process.cwd(), "src/plugins")

// ---------------------------------------------------------------------------
// Registry cache
// ---------------------------------------------------------------------------
//
// loadPluginsUncached() walks all plugin dirs (Zod validation + LOGIC.md +
// command markdown parsing), ~60-80s in dev. The validated result is
// deterministic per process, so cache it in a module-level singleton: the first
// call pays the cost, later calls are near-instant. A process restart reloads
// (module state resets). In dev, adding or removing a plugin directory bumps
// PLUGINS_DIR's mtime and busts the cache automatically; resetPluginCache()
// busts it explicitly (tests, programmatic reloads).

let pluginCache: Promise<PluginManifest[]> | null = null
let pluginCacheMtimeMs: number | null = null

async function pluginsDirMtimeMs(): Promise<number> {
  try {
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- PLUGINS_DIR is a server-side constant
    return (await fs.promises.stat(PLUGINS_DIR)).mtimeMs
  } catch {
    return 0
  }
}

/** Clears the cached registry so the next loadPlugins() rebuilds from disk. */
export function resetPluginCache(): void {
  pluginCache = null
  pluginCacheMtimeMs = null
}

// ---------------------------------------------------------------------------
// Plugin loading — supports both new (Anthropic-aligned) and legacy formats
// ---------------------------------------------------------------------------

/**
 * Reads all plugin directories and returns validated plugin manifests.
 * Supports two layouts:
 *   NEW:    .claude-plugin/plugin.json + modular9.json + .mcp.json + skills/x/SKILL.md + commands/*.md
 *   LEGACY: plugin.json (flat, all-in-one) + skills/*.md
 *
 * Invalid plugins are logged and skipped — they do not crash the registry.
 *
 * Cached: returns the module-level singleton after the first call.
 * See resetPluginCache() to force a rebuild.
 *
 * NOTE: Server-only module. Never import in 'use client' files.
 */
export async function loadPlugins(): Promise<PluginManifest[]> {
  // Dev-only: rebuild when a plugin dir is added/removed (changes PLUGINS_DIR
  // mtime). In production the registry is immutable at runtime, so always serve
  // the cache and skip the stat.
  if (pluginCache && process.env.NODE_ENV !== "production") {
    if ((await pluginsDirMtimeMs()) !== pluginCacheMtimeMs) pluginCache = null
  }

  if (!pluginCache) {
    pluginCacheMtimeMs = await pluginsDirMtimeMs()
    pluginCache = loadPluginsUncached().catch((err) => {
      pluginCache = null // never cache a failed load
      throw err
    })
  }

  return pluginCache
}

/** Uncached worker: walks and validates every plugin directory from disk. */
async function loadPluginsUncached(): Promise<PluginManifest[]> {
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
    const isNewFormat = await fileExists(path.join(pluginDir, ".claude-plugin", "plugin.json"))

    try {
      const manifest = isNewFormat
        ? await loadNewFormatPlugin(pluginDir)
        : await loadLegacyPlugin(pluginDir, entry.name)

      plugins.push(manifest)
    } catch (err) {
      console.error(`[registry] Failed to load plugin "${entry.name}":`, err)
    }
  }

  return plugins
}

/**
 * Returns the validated plugin manifests with the Knowledge Base feature-flag
 * filter applied. When ENABLE_KNOWLEDGE_BASE=false, the `knowledge-base` plugin
 * is excluded from the returned array.
 *
 * Future loadPlugins() consumers should use loadEnabledPlugins() to inherit the
 * feature-flag filter (D-17.3 — registry-level filter, not per-call-site).
 */
export async function loadEnabledPlugins(): Promise<PluginManifest[]> {
  const all = await loadPlugins()
  if (isKnowledgeBaseEnabled()) return all
  return all.filter((p) => p.id !== "knowledge-base")
}

// ---------------------------------------------------------------------------
// New format loader (.claude-plugin/plugin.json + modular9.json + .mcp.json)
// ---------------------------------------------------------------------------

async function loadNewFormatPlugin(pluginDir: string): Promise<PluginManifest> {
  // 1. Read Anthropic manifest
  const claudeRaw = await readJSON(path.join(pluginDir, ".claude-plugin", "plugin.json"))
  const claude = ClaudePluginSchema.parse(claudeRaw)

  // 2. Read Modular9 extensions
  const modular9Raw = await readJSON(path.join(pluginDir, "modular9.json"))
  const modular9 = Modular9ExtensionsSchema.parse(modular9Raw)

  // 3. Read MCP config (optional)
  let mcp: PluginManifest["mcp"]
  const mcpPath = path.join(pluginDir, ".mcp.json")
  if (await fileExists(mcpPath)) {
    const mcpRaw = await readJSON(mcpPath)
    const mcpConfig = McpConfigSchema.parse(mcpRaw)
    mcp = mcpConfig.mcpServers
  }

  // 4. Auto-discover skills from skills/*/SKILL.md
  const skills = await discoverSkills(pluginDir)

  // 5. Auto-discover commands from commands/*.md
  const commands = await discoverCommands(pluginDir)

  const merged: PluginManifest = {
    id: modular9.id,
    icon: modular9.icon,
    color: modular9.color,
    category: modular9.category,
    name: claude.name,
    version: claude.version,
    description: claude.description,
    author: claude.author?.name,
    skills,
    mcp,
    commands: commands.length > 0 ? commands : undefined,
  }

  const validated = PluginManifestSchema.parse(merged)

  // Load LOGIC.md if the manifest declares one (SDK-01)
  if (validated.logic) {
    const logicFilePath = path.join(pluginDir, validated.logic)
    if (await fileExists(logicFilePath)) {
      // eslint-disable-next-line security/detect-non-literal-fs-filename
      const content = await fs.promises.readFile(logicFilePath, "utf-8")
      const result = parse(content)
      if (result.ok) {
        validated.logicSpec = result.data
      } else {
        console.warn(
          `[registry] Failed to parse LOGIC.md for plugin "${modular9.id}":`,
          result.errors.map((e) => e.message).join("; ")
        )
      }
    } else {
      console.warn(
        `[registry] Plugin "${modular9.id}" declares logic: "${validated.logic}" but file not found`
      )
    }
  }

  return validated
}

// ---------------------------------------------------------------------------
// Legacy format loader (single plugin.json with all fields)
// ---------------------------------------------------------------------------

async function loadLegacyPlugin(pluginDir: string, dirName: string): Promise<PluginManifest> {
  const manifestPath = path.join(pluginDir, "plugin.json")
  const raw = await readJSON(manifestPath)

  // Legacy plugin.json may have mcp as array [{name, server}] — normalise to record
  const legacy = raw as Record<string, unknown>
  if (Array.isArray(legacy.mcp)) {
    const mcpRecord: Record<string, { type?: string; url?: string }> = {}
    for (const item of legacy.mcp as Array<{ name?: string; server?: string }>) {
      if (item.name && item.server) {
        mcpRecord[item.name] = { type: "stdio" }
      }
    }
    legacy.mcp = Object.keys(mcpRecord).length > 0 ? mcpRecord : undefined
  }

  const result = PluginManifestSchema.safeParse(legacy)
  if (!result.success) {
    throw new Error(
      `Plugin "${dirName}" failed Zod validation: ${JSON.stringify(result.error.issues)}`
    )
  }

  const manifest = result.data

  // Load LOGIC.md if the manifest declares one (SDK-01)
  if (manifest.logic) {
    const logicFilePath = path.join(pluginDir, manifest.logic)
    if (await fileExists(logicFilePath)) {
      // eslint-disable-next-line security/detect-non-literal-fs-filename
      const content = await fs.promises.readFile(logicFilePath, "utf-8")
      const parseResult = parse(content)
      if (parseResult.ok) {
        manifest.logicSpec = parseResult.data
      } else {
        console.warn(
          `[registry] Failed to parse LOGIC.md for plugin "${dirName}":`,
          parseResult.errors.map((e) => e.message).join("; ")
        )
      }
    } else {
      console.warn(
        `[registry] Plugin "${dirName}" declares logic: "${manifest.logic}" but file not found`
      )
    }
  }

  return manifest
}

// ---------------------------------------------------------------------------
// Skill / command auto-discovery
// ---------------------------------------------------------------------------

/** Discovers skill slugs from skills/{name}/SKILL.md (new) or skills/{name}.md (legacy) */
async function discoverSkills(pluginDir: string): Promise<string[]> {
  const skillsDir = path.join(pluginDir, "skills")
  if (!(await fileExists(skillsDir))) return []

  // eslint-disable-next-line security/detect-non-literal-fs-filename
  const entries = await fs.promises.readdir(skillsDir, { withFileTypes: true })
  const skills: string[] = []

  for (const entry of entries) {
    if (entry.isDirectory()) {
      // New format: skills/skill-name/SKILL.md
      const skillMd = path.join(skillsDir, entry.name, "SKILL.md")
      if (await fileExists(skillMd)) {
        skills.push(entry.name)
      }
    } else if (entry.isFile() && entry.name.endsWith(".md")) {
      // Legacy format: skills/skill-name.md
      skills.push(entry.name.replace(/\.md$/, ""))
    }
  }

  return skills
}

/** Discovers commands from commands/*.md */
async function discoverCommands(pluginDir: string): Promise<CommandDefinition[]> {
  const commandsDir = path.join(pluginDir, "commands")
  if (!(await fileExists(commandsDir))) return []

  // eslint-disable-next-line security/detect-non-literal-fs-filename
  const entries = await fs.promises.readdir(commandsDir, { withFileTypes: true })
  const commands: CommandDefinition[] = []

  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith(".md")) continue

    const filePath = path.join(commandsDir, entry.name)
    // eslint-disable-next-line security/detect-non-literal-fs-filename
    const raw = await fs.promises.readFile(filePath, "utf-8")
    const parsed = parseSkillMarkdown(raw, entry.name.replace(/\.md$/, ""))

    commands.push({
      name: parsed.name,
      description: parsed.description,
      argumentHint: parsed.argumentHint ?? undefined,
      content: parsed.content,
    })
  }

  return commands
}

// ---------------------------------------------------------------------------
// Skill content loading
// ---------------------------------------------------------------------------

/**
 * Reads and parses a single skill markdown file, extracting YAML frontmatter
 * and the markdown body as the system prompt content.
 *
 * Tries new path (skills/{name}/SKILL.md) first, falls back to legacy (skills/{name}.md).
 */
export async function loadSkillContent(
  pluginId: string,
  skillName: string
): Promise<SkillDefinition> {
  const safePluginId = path.basename(pluginId)
  const safeSkillName = path.basename(skillName)

  // Try new format first, then legacy
  const newPath = path.join(PLUGINS_DIR, safePluginId, "skills", safeSkillName, "SKILL.md")
  const legacyPath = path.join(PLUGINS_DIR, safePluginId, "skills", `${safeSkillName}.md`)

  let raw: string
  if (await fileExists(newPath)) {
    // eslint-disable-next-line security/detect-non-literal-fs-filename
    raw = await fs.promises.readFile(newPath, "utf-8")
  } else {
    // eslint-disable-next-line security/detect-non-literal-fs-filename
    raw = await fs.promises.readFile(legacyPath, "utf-8")
  }

  const parsed = parseSkillMarkdown(raw, safeSkillName)

  return {
    name: parsed.name,
    description: parsed.description,
    content: parsed.content,
    inputSchema: parsed.inputSchema,
  }
}

/**
 * Loads ALL skills for a plugin and combines them into a single SkillDefinition.
 * Used when no specific skill is selected — the plugin operates with its full
 * knowledge base (matching Anthropic's auto-activation behaviour).
 */
export async function loadAllSkillsContent(
  pluginId: string
): Promise<SkillDefinition> {
  const safePluginId = path.basename(pluginId)
  const skillsDir = path.join(PLUGINS_DIR, safePluginId, "skills")

  if (!(await fileExists(skillsDir))) {
    return { name: pluginId, description: "All skills", content: "" }
  }

  // eslint-disable-next-line security/detect-non-literal-fs-filename
  const entries = await fs.promises.readdir(skillsDir, { withFileTypes: true })
  const sections: string[] = []

  for (const entry of entries) {
    let raw: string | null = null
    let slug: string

    if (entry.isDirectory()) {
      const skillMd = path.join(skillsDir, entry.name, "SKILL.md")
      if (await fileExists(skillMd)) {
        // eslint-disable-next-line security/detect-non-literal-fs-filename
        raw = await fs.promises.readFile(skillMd, "utf-8")
      }
      slug = entry.name
    } else if (entry.isFile() && entry.name.endsWith(".md")) {
      // eslint-disable-next-line security/detect-non-literal-fs-filename
      raw = await fs.promises.readFile(path.join(skillsDir, entry.name), "utf-8")
      slug = entry.name.replace(/\.md$/, "")
    } else {
      continue
    }

    if (!raw) continue
    const parsed = parseSkillMarkdown(raw, slug)
    sections.push(`## ${parsed.name}\n\n${parsed.content}`)
  }

  return {
    name: `${pluginId} (all skills)`,
    description: `Combined skills for ${pluginId}`,
    content: sections.join("\n\n---\n\n"),
  }
}

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

interface ParsedSkill {
  name: string
  description: string
  content: string
  argumentHint?: string | null
  inputSchema?: string | null
}

/** Parses a markdown file with YAML frontmatter into structured fields */
function parseSkillMarkdown(raw: string, fallbackName: string): ParsedSkill {
  const parts = raw.split(/^---\s*$/m)

  const frontmatter = parts.length >= 3 ? parts[1] : ""
  const content = parts.length >= 3 ? parts.slice(2).join("---").trim() : raw.trim()

  const nameMatch = frontmatter.match(/^name:\s*(.+)$/m)
  const descriptionMatch = frontmatter.match(/^description:\s*(.+)$/m)
  const argumentHintMatch = frontmatter.match(/^argument-hint:\s*(.+)$/m)

  let inputSchema: string | null = null
  const inputSchemaMatch = frontmatter.match(/^inputSchema:\s*['"]?(.*?)['"]?\s*$/m)
  if (inputSchemaMatch) {
    const rawSchema = inputSchemaMatch[1].trim()
    try {
      JSON.parse(rawSchema)
      inputSchema = rawSchema
    } catch {
      inputSchema = null
    }
  }

  return {
    name: nameMatch ? nameMatch[1].trim() : fallbackName,
    description: descriptionMatch ? descriptionMatch[1].trim() : "",
    content,
    argumentHint: argumentHintMatch ? argumentHintMatch[1].trim() : null,
    inputSchema,
  }
}

/**
 * Loads and parses the LOGIC.md file for a plugin by ID.
 * Returns the parsed LogicSpec if the file exists and parses successfully.
 * Returns null if the file is absent or malformed (graceful skip).
 *
 * Follows the same pattern as loadSkillContent — sanitize, build path, read, parse.
 */
export async function loadPluginLogicSpec(pluginId: string): Promise<LogicSpec | null> {
  const safeId = path.basename(pluginId)
  const logicPath = path.join(PLUGINS_DIR, safeId, "LOGIC.md")

  if (!(await fileExists(logicPath))) return null

  // eslint-disable-next-line security/detect-non-literal-fs-filename
  const content = await fs.promises.readFile(logicPath, "utf-8")
  const result = parse(content)

  if (result.ok) {
    return result.data
  }

  console.warn(
    `[registry] Failed to parse LOGIC.md for plugin "${pluginId}":`,
    result.errors.map((e) => e.message).join("; ")
  )
  return null
}

/**
 * Loads the systemPrompt field from a plugin's manifest.
 * Checks legacy plugin.json first, then new-format modular9.json.
 * Returns null if no systemPrompt is defined.
 */
export async function loadPluginSystemPrompt(pluginId: string): Promise<string | null> {
  const safeId = path.basename(pluginId)
  const pluginDir = path.join(PLUGINS_DIR, safeId)

  // Legacy format: plugin.json has systemPrompt directly
  const legacyPath = path.join(pluginDir, "plugin.json")
  if (await fileExists(legacyPath)) {
    try {
      const raw = await readJSON(legacyPath) as Record<string, unknown>
      if (typeof raw.systemPrompt === "string" && raw.systemPrompt.length > 0) {
        return raw.systemPrompt
      }
    } catch {
      // Fall through
    }
  }

  return null
}

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

async function readJSON(filePath: string): Promise<unknown> {
  // eslint-disable-next-line security/detect-non-literal-fs-filename
  const raw = await fs.promises.readFile(filePath, "utf-8")
  return JSON.parse(raw)
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    // eslint-disable-next-line security/detect-non-literal-fs-filename
    await fs.promises.access(filePath)
    return true
  } catch {
    return false
  }
}
