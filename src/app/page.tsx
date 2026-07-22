import Link from "next/link"
import Image from "next/image"
import { ArrowRight, Github } from "lucide-react"
import { Button } from "@/components/ui/button"
import { SiteFooter } from "@/components/shell/site-footer"

const highlights = [
  {
    title: "Visual node canvas",
    body: "Compose multi-agent workflows on a React Flow canvas: specialists, connectors, knowledge bases, and triggers wired as a DAG.",
  },
  {
    title: "165 specialist plugins",
    body: "A filesystem-based plugin registry grouped into 13 curated packs, from dev tooling to SEO, each with skill files and validated manifests.",
  },
  {
    title: "46 native connectors",
    body: "GitHub, Slack, Notion, WhatsApp, Supabase, a full Google SEO suite, and more. Plus webhook, cron, and chat triggers.",
  },
  {
    title: "LOGIC.md reasoning contracts",
    body: "Attach declarative reasoning specs to nodes: step DAGs, quality gates, and self-verification, enforced at execution time.",
  },
  {
    title: "Bring your own keys",
    body: "NVIDIA NIM, OpenAI, and Anthropic keys stored encrypted (AES-256-GCM). You pay providers directly; no markup.",
  },
  {
    title: "Open source, self-hostable",
    body: "MIT licensed with a Docker Compose stack in the repo: app, worker, Postgres with pgvector, Redis.",
  },
]

export default function Home() {
  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white flex flex-col">
      {/* Nav */}
      <header className="flex items-center justify-between px-6 py-4 max-w-6xl mx-auto w-full">
        <div className="flex items-center gap-2">
          <Image src="/m9-logo.png" alt="Modular9" width={28} height={28} className="rounded" />
          <span className="text-sm font-semibold tracking-tight">Modular9</span>
        </div>
        <nav className="flex items-center gap-4 text-sm text-muted-foreground">
          <Link href="/docs" className="hover:text-foreground transition-colors">Docs</Link>
          <Link href="/pricing" className="hover:text-foreground transition-colors">Pricing</Link>
          <a
            href="https://github.com/SingleSourceStudios/modular9"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-foreground transition-colors inline-flex items-center gap-1"
          >
            <Github className="w-4 h-4" aria-hidden />
            GitHub
          </a>
          <Link href="/login">
            <Button size="sm" variant="secondary">Sign In</Button>
          </Link>
        </nav>
      </header>

      <main className="max-w-6xl mx-auto px-6 flex-1 w-full">
        {/* Hero */}
        <section className="text-center pt-20 pb-16">
          <p className="text-xs font-medium tracking-widest uppercase text-purple-400 mb-4">
            Open beta, free while it lasts
          </p>
          <h1 className="text-4xl sm:text-6xl font-bold tracking-tight mb-6 max-w-3xl mx-auto">
            The visual builder for multi-agent AI workflows
          </h1>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto mb-10">
            Drag specialists onto a canvas, wire them into a DAG, attach reasoning
            contracts, and run them against your own API keys. Open source, MIT
            licensed, self-hostable.
          </p>
          <div className="flex items-center justify-center gap-3">
            <Link href="/register">
              <Button size="lg" className="bg-purple-600 hover:bg-purple-700 text-white">
                Get Started Free
                <ArrowRight className="w-4 h-4 ml-1" aria-hidden />
              </Button>
            </Link>
            <a
              href="https://github.com/SingleSourceStudios/modular9"
              target="_blank"
              rel="noopener noreferrer"
            >
              <Button size="lg" variant="secondary">
                <Github className="w-4 h-4 mr-1" aria-hidden />
                Star on GitHub
              </Button>
            </a>
          </div>
        </section>

        {/* Highlights */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 pb-24">
          {highlights.map((item) => (
            <div key={item.title} className="rounded-2xl p-6 bg-[#111] border border-white/10">
              <h2 className="text-base font-semibold mb-2">{item.title}</h2>
              <p className="text-sm text-muted-foreground leading-relaxed">{item.body}</p>
            </div>
          ))}
        </section>
      </main>

      <SiteFooter />
    </div>
  )
}
