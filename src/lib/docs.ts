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

// A doc slug segment is a filename, never a path fragment. Anchored so a
// segment cannot be "..", cannot contain a separator, and cannot start with a
// dot: the slug array arrives straight off the URL in /docs/[[...slug]], so
// without this an encoded "../../" walks out of CONTENT_DIR and reads any .mdx
// file on the host.
const SLUG_SEGMENT = /^[A-Za-z0-9][A-Za-z0-9._-]*$/

/**
 * Load a single doc by slug array.
 * Slug array maps to a file path: ['concepts', 'plugins'] -> concepts/plugins.mdx
 *
 * Returns null for any slug that fails validation or resolves outside
 * CONTENT_DIR, which the route renders as a 404.
 */
export async function getDocBySlug(slug: string[]): Promise<Doc | null> {
  if (slug.length === 0) return null
  if (!slug.every((segment) => SLUG_SEGMENT.test(segment))) return null

  const filePath = path.resolve(CONTENT_DIR, ...slug) + ".mdx"
  // Belt and braces: even a regex-clean slug must land under the content root.
  if (!filePath.startsWith(CONTENT_DIR + path.sep)) return null

  try {
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- path validated above: every segment matches SLUG_SEGMENT and the resolved path is confined to CONTENT_DIR
    if (!fs.existsSync(filePath)) return null
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- same validated path as the existsSync check above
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
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- dir originates from CONTENT_DIR and is extended only by entry names read back off the filesystem; no caller-supplied input reaches it
  if (!fs.existsSync(dir)) return []
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- same filesystem-derived dir as the existsSync check above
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
