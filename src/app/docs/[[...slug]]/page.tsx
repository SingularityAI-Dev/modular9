import { notFound } from "next/navigation"
import type { Metadata } from "next"
import { MDXRemote } from "next-mdx-remote/rsc"
import { getDocBySlug, getAllDocs, getTableOfContents } from "@/lib/docs"
import { useMDXComponents } from "@/components/docs/mdx-components"
import { DocsToc } from "@/components/docs/docs-toc"
import { DocsFooterNav } from "@/components/docs/docs-footer-nav"
import docsMeta from "@/lib/docs-meta.json"

interface NavItem {
  title: string
  slug: string
}

interface NavGroup {
  title: string
  items: NavItem[]
}

// Flatten all nav items in order for prev/next computation
function getFlatNav(): NavItem[] {
  return (docsMeta.nav as NavGroup[]).flatMap((group) => group.items)
}

function getPrevNext(
  slug: string[],
  flatNav: NavItem[]
): { prev?: NavItem; next?: NavItem } {
  const currentSlug = slug.join("/")
  const idx = flatNav.findIndex((item) => item.slug === currentSlug)
  if (idx === -1) return {}
  return {
    prev: idx > 0 ? flatNav[idx - 1] : undefined,
    next: idx < flatNav.length - 1 ? flatNav[idx + 1] : undefined,
  }
}

interface PageProps {
  params: Promise<{ slug?: string[] }>
}

export async function generateStaticParams() {
  const docs = await getAllDocs()
  return docs.map((doc) => ({ slug: doc.slug }))
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { slug } = await params
  const resolvedSlug = slug ?? ["introduction"]
  const doc = await getDocBySlug(resolvedSlug)

  if (!doc) {
    return { title: "Not Found" }
  }

  return {
    title: doc.frontmatter.title,
    description: doc.frontmatter.description,
  }
}

export default async function DocPage({ params }: PageProps) {
  const { slug } = await params
  const resolvedSlug = slug ?? ["introduction"]

  const doc = await getDocBySlug(resolvedSlug)
  if (!doc) notFound()

  const headings = getTableOfContents(doc.content)
  const flatNav = getFlatNav()
  const { prev, next } = getPrevNext(resolvedSlug, flatNav)

  // Not a React hook despite the name: MDX's component-map convention function.
  // eslint-disable-next-line react-hooks/rules-of-hooks
  const components = useMDXComponents({})

  return (
    <div className="flex gap-8">
      {/* Main content */}
      <main className="min-w-0 flex-1 px-6 py-10 lg:max-w-3xl">
        <MDXRemote source={doc.content} components={components} />
        <DocsFooterNav prev={prev} next={next} />
      </main>

      {/* Right TOC — hidden below xl */}
      <div className="hidden xl:block">
        <DocsToc headings={headings} />
      </div>
    </div>
  )
}
