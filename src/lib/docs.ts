import fs from "fs"
import path from "path"

const CONTENT_DIR = path.join(process.cwd(), "src/content/docs")

export interface DocFrontmatter {
  title: string
  description: string
  order?: number
}

export interface Doc {
  content: string
  frontmatter: DocFrontmatter
  slug: string[]
}

export interface TocHeading {
  id: string
  title: string
  level: number
}

/**
 * Parse simple YAML-style frontmatter from MDX content.
 * Handles --- delimited blocks with title, description, order fields.
 */
function parseFrontmatter(raw: string): {
  frontmatter: DocFrontmatter
  content: string
} {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)/)
  if (!match) {
    return {
      frontmatter: { title: "Untitled", description: "" },
      content: raw,
    }
  }

  const yamlBlock = match[1]
  const content = match[2]

  const title =
    yamlBlock.match(/^title:\s*(.+)$/m)?.[1]?.trim() ?? "Untitled"
  const description =
    yamlBlock.match(/^description:\s*(.+)$/m)?.[1]?.trim() ?? ""
  const orderStr = yamlBlock.match(/^order:\s*(\d+)$/m)?.[1]
  const order = orderStr ? parseInt(orderStr, 10) : undefined

  return {
    frontmatter: { title, description, order },
    content,
  }
}

/**
 * Convert a heading title string to an anchor id.
 */
function slugifyHeading(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^\w\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .trim()
}

/**
 * Load a single doc by slug array.
 * Slug array maps to a file path: ['concepts', 'plugins'] -> concepts/plugins.mdx
 */
export async function getDocBySlug(slug: string[]): Promise<Doc | null> {
  const filePath = path.join(CONTENT_DIR, ...slug) + ".mdx"

  try {
    if (!fs.existsSync(filePath)) return null
    const raw = fs.readFileSync(filePath, "utf-8")
    const { frontmatter, content } = parseFrontmatter(raw)
    return { content, frontmatter, slug }
  } catch {
    return null
  }
}

/**
 * Recursively discover all MDX files and return their slug arrays.
 */
function walkDir(dir: string, base: string = ""): string[][] {
  if (!fs.existsSync(dir)) return []
  const entries = fs.readdirSync(dir, { withFileTypes: true })
  const slugs: string[][] = []

  for (const entry of entries) {
    if (entry.isDirectory()) {
      slugs.push(...walkDir(path.join(dir, entry.name), entry.name))
    } else if (entry.name.endsWith(".mdx")) {
      const name = entry.name.replace(/\.mdx$/, "")
      slugs.push(base ? [base, name] : [name])
    }
  }

  return slugs
}

/**
 * Get all docs metadata for static generation.
 */
export async function getAllDocs(): Promise<
  { slug: string[]; frontmatter: DocFrontmatter }[]
> {
  const slugs = walkDir(CONTENT_DIR)
  const docs = await Promise.all(
    slugs.map(async (slug) => {
      const doc = await getDocBySlug(slug)
      if (!doc) return null
      return { slug, frontmatter: doc.frontmatter }
    })
  )
  return docs.filter(Boolean) as { slug: string[]; frontmatter: DocFrontmatter }[]
}

/**
 * Extract h2 and h3 headings from MDX content for the Table of Contents.
 */
export function getTableOfContents(content: string): TocHeading[] {
  const headingRegex = /^(#{2,3})\s+(.+)$/gm
  const headings: TocHeading[] = []
  let match: RegExpExecArray | null

  while ((match = headingRegex.exec(content)) !== null) {
    const level = match[1].length
    const title = match[2].trim()
    const id = slugifyHeading(title)
    headings.push({ id, title, level })
  }

  return headings
}
