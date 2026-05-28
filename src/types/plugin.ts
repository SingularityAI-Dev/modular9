import { z } from "zod"

// -- Sub-schemas for Anthropic-aligned plugin format --

/** Anthropic-standard manifest (lives in .claude-plugin/plugin.json) */
export const ClaudePluginSchema = z.object({
  name: z.string().min(1),
  version: z.string().regex(/^\d+\.\d+\.\d+$/, "Semver format required"),
  description: z.string(),
  author: z.object({ name: z.string() }).optional(),
})

/** Plugin category for sidebar grouping */
export const PLUGIN_CATEGORIES = [
  "knowledge-work",
  "financial-services",
  "frontend-design",
  "code-quality",
  "backend-devops",
  "integrations",
  "content",
  "social",
  "agency",
  "media",
  "creator",
  "security",
  "data",
  "web-development",
] as const

export type PluginCategory = (typeof PLUGIN_CATEGORIES)[number]

export const CATEGORY_LABELS: Record<PluginCategory, string> = {
  "knowledge-work": "Knowledge Work",
  "financial-services": "Financial Services",
  "frontend-design": "Frontend & Design",
  "code-quality": "Code & Quality",
  "backend-devops": "Backend & DevOps",
  "integrations": "Integrations",
  "content": "Content",
  "social": "Social",
  "agency": "Agency",
  "media": "Media",
  "creator": "Creator",
  "security": "Security",
  "data": "Data",
  "web-development": "Web Development",
}

/** Modular9-specific extensions (lives in modular9.json) */
export const Modular9ExtensionsSchema = z.object({
  id: z.string().min(1),
  icon: z.string(),
  color: z.string(),
  category: z.enum(PLUGIN_CATEGORIES).optional(),
})

/** MCP server declaration (lives in .mcp.json, Anthropic standard) */
export const McpServerSchema = z.object({
  type: z.string().optional(),
  command: z.string().optional(),
  args: z.array(z.string()).optional(),
  url: z.string().optional(),
  env: z.record(z.string(), z.string()).optional(),
})

export const McpConfigSchema = z.object({
  mcpServers: z.record(z.string(), McpServerSchema).optional(),
})

/** Command definition (parsed from commands/*.md frontmatter) */
export const CommandDefinitionSchema = z.object({
  name: z.string(),
  description: z.string(),
  argumentHint: z.string().optional(),
  content: z.string(),
})

export type CommandDefinition = z.infer<typeof CommandDefinitionSchema>

// -- Merged manifest: what the registry returns to ALL consumers --
// Backward-compatible with the existing PluginManifest shape.

export const PluginManifestSchema = z.object({
  // Modular9 identity (from modular9.json or legacy plugin.json)
  id: z.string().min(1),
  icon: z.string(),
  color: z.string(),
  category: z.enum(PLUGIN_CATEGORIES).optional(),
  // Anthropic standard (from .claude-plugin/plugin.json or legacy plugin.json)
  name: z.string().min(1),
  version: z.string().regex(/^\d+\.\d+\.\d+$/, "Semver format required"),
  description: z.string(),
  author: z.string().optional(),
  // Skills — auto-discovered from skills/*/SKILL.md or skills/*.md
  skills: z.array(z.string()),
  // System prompt — specialist behavioural instructions for LLM execution
  systemPrompt: z.string().optional(),
  // MCP — from .mcp.json (Anthropic standard) or legacy plugin.json mcp[] array
  mcp: z.record(z.string(), McpServerSchema).optional(),
  // Commands — from commands/*.md (Anthropic standard, execution deferred)
  commands: z.array(CommandDefinitionSchema).optional(),
  // Logic-MD — optional relative path to LOGIC.md within the plugin directory
  logic: z.string().optional(),
  // Covenant — optional relative path to COVENANT.md within the plugin directory.
  // Defaults to ./COVENANT.md when omitted. CI-only in Phase 1; no runtime parse yet.
  covenant: z.string().optional(),
  // logicSpec — parsed LogicSpec, populated by registry at load time when `logic` is set.
  // Uses z.any() because LogicSpec is validated by @logic-md/core's own parser, not Zod.
  logicSpec: z.any().optional(),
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
