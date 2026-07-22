'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Check, Sparkles, ArrowLeft, ChevronDown, ChevronUp } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SiteFooter } from '@/components/shell/site-footer'

/* ─── Pricing Data ──────────────────────────────────────────── */

// Honest-copy policy: Modular9 has no billing system yet. Everything below
// describes what is true today (free open beta) and what is planned. No
// prices, quotas, or guarantees may appear here until real billing ships.

const betaFeatures = [
  'All 13 plugin packs and 165 specialist plugins',
  '46 native connectors (GitHub, Slack, Notion, WhatsApp, SEO suite, and more)',
  'All triggers: chat, cron, webhook',
  'Knowledge bases with retrieval-augmented workflows',
  'Bring your own API keys (NVIDIA NIM, OpenAI, Anthropic)',
  'Docker Compose self-host stack included in the repo',
  'Community support on GitHub',
]

const plannedTiers = [
  {
    id: 'builder',
    name: 'Builder',
    description: 'For teams building real automations',
    planned: ['Team seats', 'Usage headroom above the free tier', 'Email support'],
  },
  {
    id: 'pro',
    name: 'Pro',
    description: 'Full power, unlimited scale',
    planned: ['Unlimited team members', 'Priority support', 'Managed self-host tooling'],
  },
]

const faqs = [
  {
    q: 'Is Modular9 really free right now?',
    a: 'Yes. Modular9 is in open beta and every feature is free while it lasts. There is no billing system behind this page yet, and we would rather tell you that than sell you a tier we cannot charge for.',
  },
  {
    q: 'What counts as an execution?',
    a: 'An execution is a single run of your workflow from trigger to completion. Each time a workflow fires, whether from a chat message, cron schedule, or webhook, it counts as one execution regardless of how many nodes it passes through. Executions are not metered or limited during the beta.',
  },
  {
    q: 'Can I bring my own API keys?',
    a: 'Yes. BYOK is core to the product. You provide your own NVIDIA NIM, OpenAI, or Anthropic keys, stored encrypted (AES-256-GCM), and you pay providers directly at their rates. We never charge markup on model usage.',
  },
  {
    q: 'Can I self-host?',
    a: 'The repository ships a Docker Compose stack (app, worker, Postgres with pgvector, Redis) under the MIT license. Self-hosting is free and always will be for the open-source core.',
  },
  {
    q: 'What happens when paid plans launch?',
    a: 'Existing users get clear notice before anything changes. Work you build during the beta stays yours, and the open-source core stays MIT. Planned tier shapes are shown above so nothing about the direction is a surprise, but none of it is purchasable yet.',
  },
]

/* ─── Component ─────────────────────────────────────────────── */

export default function PricingPage() {
  const [openFaq, setOpenFaq] = useState<number | null>(null)

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white flex flex-col">
      {/* ── Nav ─────────────────────────────────────────────── */}
      <header className="flex items-center justify-between px-6 py-4 max-w-7xl mx-auto">
        <Link href="/canvas" className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors">
          <ArrowLeft className="w-4 h-4" />
          Back to app
        </Link>
        <div className="text-sm font-semibold tracking-tight">Modular9</div>
        <Link href="/register">
          <Button size="sm" variant="secondary">Sign Up</Button>
        </Link>
      </header>

      <main className="max-w-7xl mx-auto px-6 pb-24">
        {/* ── Hero ──────────────────────────────────────────── */}
        <section className="text-center pt-16 pb-12">
          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight mb-4">
            Free while in open beta
          </h1>
          <p className="text-lg text-muted-foreground max-w-xl mx-auto">
            Every feature, every pack, every connector. Bring your own API keys,
            pay your model providers directly, and pay us nothing until paid
            plans actually exist.
          </p>
        </section>

        {/* ── Open Beta Card ───────────────────────────────── */}
        <section className="max-w-lg mx-auto mb-20">
          <div className="relative rounded-2xl p-8 bg-[#111] border-2 border-purple-500/60 shadow-lg shadow-purple-500/10">
            <div className="absolute -top-3 left-1/2 -translate-x-1/2">
              <span className="bg-purple-600 text-white text-xs font-semibold px-3 py-1 rounded-full">
                Open Beta
              </span>
            </div>

            <div className="mb-6 text-center">
              <div className="flex items-baseline gap-1 justify-center">
                <span className="text-5xl font-bold">$0</span>
                <span className="text-muted-foreground text-sm">while in beta</span>
              </div>
              <p className="text-sm text-muted-foreground mt-2">
                No credit card. No metering. No time limit announced.
              </p>
            </div>

            <ul className="space-y-3 mb-8">
              {betaFeatures.map((feature) => (
                <li key={feature} className="flex items-start gap-2 text-sm">
                  <Check className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
                  <span className="text-muted-foreground">{feature}</span>
                </li>
              ))}
            </ul>

            <Link href="/register">
              <Button className="w-full bg-purple-600 hover:bg-purple-700 text-white">
                Get Started Free
              </Button>
            </Link>
          </div>
        </section>

        {/* ── Planned Tiers ────────────────────────────────── */}
        <section className="mb-24">
          <h2 className="text-2xl font-bold text-center mb-2">Planned paid tiers</h2>
          <p className="text-sm text-muted-foreground text-center max-w-xl mx-auto mb-8">
            This is the direction, not a price list. Nothing here is purchasable
            yet, and no prices are set. When billing ships, beta users get
            notice first.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-3xl mx-auto">
            {plannedTiers.map((tier) => (
              <div key={tier.id} className="rounded-2xl p-6 bg-[#111] border border-white/10">
                <div className="flex items-center justify-between mb-1">
                  <h3 className="text-lg font-semibold">{tier.name}</h3>
                  <span className="text-[10px] font-medium px-2 py-0.5 rounded-full border border-white/20 text-muted-foreground uppercase tracking-wide">
                    Coming soon
                  </span>
                </div>
                <p className="text-sm text-muted-foreground mb-4">{tier.description}</p>
                <ul className="space-y-2">
                  {tier.planned.map((item) => (
                    <li key={item} className="flex items-start gap-2 text-sm">
                      <Check className="w-4 h-4 text-neutral-500 mt-0.5 shrink-0" />
                      <span className="text-muted-foreground">{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        {/* ── FAQ ──────────────────────────────────────────── */}
        <section className="max-w-2xl mx-auto mb-24">
          <h2 className="text-2xl font-bold text-center mb-8">Frequently asked questions</h2>
          <div className="space-y-2">
            {faqs.map((faq, i) => (
              <div
                key={i}
                className="border border-white/10 rounded-xl overflow-hidden"
              >
                <button
                  onClick={() => setOpenFaq(openFaq === i ? null : i)}
                  className="w-full flex items-center justify-between px-5 py-4 text-left text-sm font-medium hover:bg-white/5 transition-colors"
                >
                  {faq.q}
                  {openFaq === i ? (
                    <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />
                  )}
                </button>
                {openFaq === i && (
                  <div className="px-5 pb-4 text-sm text-muted-foreground leading-relaxed">
                    {faq.a}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* ── Bottom CTA ───────────────────────────────────── */}
        <section className="text-center">
          <div className="inline-flex items-center gap-2 mb-4">
            <Sparkles className="w-5 h-5 text-purple-400" />
            <span className="text-sm text-muted-foreground">No credit card required</span>
          </div>
          <h2 className="text-3xl font-bold mb-4">Start building AI workflows today</h2>
          <Link href="/register">
            <Button size="lg" className="bg-purple-600 hover:bg-purple-700 text-white">
              Get Started Free
            </Button>
          </Link>
        </section>
      </main>

      <SiteFooter />
    </div>
  )
}
