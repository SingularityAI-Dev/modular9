import type { Metadata } from "next"
import { DocsShell } from "@/components/docs/docs-shell"

export const metadata: Metadata = {
  title: {
    template: "%s — Modular9 Docs",
    default: "Modular9 Documentation",
  },
  description:
    "Documentation for Modular9 — the visual multi-agent AI workflow builder.",
}

export default function DocsLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="min-h-screen bg-background">
      <DocsShell>{children}</DocsShell>
    </div>
  )
}
