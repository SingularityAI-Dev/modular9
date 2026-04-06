import type { MDXComponents } from "mdx/types"
import { CodeBlock } from "./code-block"
import { Callout } from "./callout"

function slugifyHeading(text: string): string {
  return String(text)
    .toLowerCase()
    .replace(/[^\w\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .trim()
}

function extractText(children: React.ReactNode): string {
  if (typeof children === "string") return children
  if (Array.isArray(children)) return children.map(extractText).join("")
  return ""
}

export function useMDXComponents(components: MDXComponents): MDXComponents {
  return {
    h1: ({ children, ...props }) => {
      const id = slugifyHeading(extractText(children))
      return (
        <h1
          id={id}
          className="mt-2 scroll-m-20 text-3xl font-bold tracking-tight"
          {...props}
        >
          {children}
        </h1>
      )
    },
    h2: ({ children, ...props }) => {
      const id = slugifyHeading(extractText(children))
      return (
        <h2
          id={id}
          className="mt-10 scroll-m-20 border-b border-border pb-2 text-2xl font-semibold tracking-tight"
          {...props}
        >
          {children}
        </h2>
      )
    },
    h3: ({ children, ...props }) => {
      const id = slugifyHeading(extractText(children))
      return (
        <h3
          id={id}
          className="mt-8 scroll-m-20 text-xl font-semibold"
          {...props}
        >
          {children}
        </h3>
      )
    },
    h4: ({ children, ...props }) => {
      const id = slugifyHeading(extractText(children))
      return (
        <h4
          id={id}
          className="mt-6 scroll-m-20 text-lg font-semibold"
          {...props}
        >
          {children}
        </h4>
      )
    },
    p: ({ children, ...props }) => (
      <p className="mt-4 leading-7 text-muted-foreground" {...props}>
        {children}
      </p>
    ),
    a: ({ children, href, ...props }) => (
      <a
        href={href}
        className="text-primary underline underline-offset-4 hover:text-primary/80"
        {...props}
      >
        {children}
      </a>
    ),
    ul: ({ children, ...props }) => (
      <ul className="ml-6 mt-4 list-disc space-y-2" {...props}>
        {children}
      </ul>
    ),
    ol: ({ children, ...props }) => (
      <ol className="ml-6 mt-4 list-decimal space-y-2" {...props}>
        {children}
      </ol>
    ),
    li: ({ children, ...props }) => (
      <li className="text-muted-foreground" {...props}>
        {children}
      </li>
    ),
    code: ({ children, ...props }) => (
      <code
        className="rounded bg-muted px-1.5 py-0.5 font-mono text-sm"
        {...props}
      >
        {children}
      </code>
    ),
    pre: ({ children, ...props }) => (
      <pre className="overflow-x-auto" {...props}>
        {children}
      </pre>
    ),
    table: ({ children, ...props }) => (
      <div className="my-6 overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-sm" {...props}>
          {children}
        </table>
      </div>
    ),
    thead: ({ children, ...props }) => (
      <thead className="bg-muted/50" {...props}>
        {children}
      </thead>
    ),
    tbody: ({ children, ...props }) => (
      <tbody className="divide-y divide-border" {...props}>
        {children}
      </tbody>
    ),
    th: ({ children, ...props }) => (
      <th
        className="px-4 py-3 text-left font-semibold text-foreground"
        {...props}
      >
        {children}
      </th>
    ),
    td: ({ children, ...props }) => (
      <td className="px-4 py-3 text-muted-foreground" {...props}>
        {children}
      </td>
    ),
    tr: ({ children, ...props }) => (
      <tr className="hover:bg-muted/20" {...props}>
        {children}
      </tr>
    ),
    blockquote: ({ children, ...props }) => (
      <blockquote
        className="mt-6 border-l-4 border-border pl-4 italic text-muted-foreground"
        {...props}
      >
        {children}
      </blockquote>
    ),
    hr: () => <hr className="my-8 border-border" />,
    // Custom components
    Callout,
    CodeBlock,
    ...components,
  }
}
