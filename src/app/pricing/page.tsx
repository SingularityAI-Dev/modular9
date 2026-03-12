'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Check, X, Sparkles, ArrowLeft, ChevronDown, ChevronUp } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SiteFooter } from '@/components/shell/site-footer'

/* ─── Pricing Data ──────────────────────────────────────────── */

const MONTHLY_PRICES = { free: 0, builder: 19, pro: 49 }
const ANNUAL_DISCOUNT_MONTHS = 2 // 2 months free

function annualMonthly(monthly: number) {
  if (monthly === 0) return 0
  const annualTotal = monthly * (12 - ANNUAL_DISCOUNT_MONTHS)
  return Math.round((annualTotal / 12) * 100) / 100
}

const tiers = [
  {
    id: 'free',
    name: 'Free',
    description: 'Get started with AI workflows',
    monthly: MONTHLY_PRICES.free,
    annualMonthly: 0,
    badge: null,
    highlight: false,
    cta: 'Get Started',
    features: {
      packs: '1 Pack',
      executions: '100 / month',
      triggers: 'Chat only',
      users: '1 user',
      byok: true,
      selfHost: false,
      support: 'Community',
    },
  },
  {
    id: 'builder',
    name: 'Builder',
    description: 'For teams building real automations',
    monthly: MONTHLY_PRICES.builder,
    annualMonthly: annualMonthly(MONTHLY_PRICES.builder),
    badge: 'Most Popular',
    highlight: true,
    cta: 'Start Building',
    features: {
      packs: 'Any 2 Packs',
      executions: '1,000 / month',
      triggers: 'All triggers',
      users: '3 users',
      byok: true,
      selfHost: false,
      support: 'Email',
    },
  },
  {
    id: 'pro',
    name: 'Pro',
    description: 'Full power, unlimited scale',
    monthly: MONTHLY_PRICES.pro,
    annualMonthly: annualMonthly(MONTHLY_PRICES.pro),
    badge: null,
    highlight: false,
    cta: 'Go Pro',
    features: {
      packs: 'All 4 Packs + Docker self-host',
      executions: 'Unlimited',
      triggers: 'All triggers',
      users: 'Unlimited',
      byok: true,
      selfHost: true,
      support: 'Priority',
    },
  },
]

const comparisonRows: { label: string; key: keyof (typeof tiers)[0]['features'] }[] = [
  { label: 'Plugin Packs', key: 'packs' },
  { label: 'Executions', key: 'executions' },
  { label: 'Triggers', key: 'triggers' },
  { label: 'Team Members', key: 'users' },
  { label: 'Bring Your Own Keys', key: 'byok' },
  { label: 'Docker Self-Host', key: 'selfHost' },
  { label: 'Support', key: 'support' },
]

const packColors: Record<string, string> = {
  DevPack: '#22c55e',
  GrowthPack: '#8b5cf6',
  OpsPack: '#f59e0b',
  BuildPack: '#ec4899',
}

const faqs = [
  {
    q: 'What counts as an execution?',
    a: 'An execution is a single run of your workflow from trigger to completion. Each time a workflow fires — whether from a chat message, cron schedule, or webhook — it counts as one execution regardless of how many nodes it passes through.',
  },
  {
    q: 'Can I bring my own API keys?',
    a: 'Yes — BYOK is available on every plan, including Free. You provide your own NVIDIA NIM, OpenAI, or other LLM API keys. We never charge markup on model usage; you pay providers directly at their rates.',
  },
  {
    q: 'Is Docker self-host really included with Pro?',
    a: 'Yes. Pro includes the full Docker Compose stack for on-premises deployment. You get unlimited executions on your own infrastructure with BullMQ workers, Redis, and Postgres — no per-execution fees.',
  },
  {
    q: 'Can I switch plans later?',
    a: 'Absolutely. Upgrade or downgrade at any time. When upgrading, you get immediate access to the new tier. When downgrading, your current plan remains active until the end of the billing period.',
  },
  {
    q: 'Is there a free trial for paid plans?',
    a: 'The Free tier is permanent — no credit card required, no time limit. For Builder and Pro, you can start with annual billing to save 2 months, and we offer a 14-day money-back guarantee if it\'s not the right fit.',
  },
]

/* ─── Component ─────────────────────────────────────────────── */

export default function PricingPage() {
  const [annual, setAnnual] = useState(false)
  const [openFaq, setOpenFaq] = useState<number | null>(null)

  function price(tier: (typeof tiers)[number]) {
    if (tier.monthly === 0) return 0
    return annual ? tier.annualMonthly : tier.monthly
  }

  function annualTotal(tier: (typeof tiers)[number]) {
    if (tier.monthly === 0) return 0
    return tier.monthly * (12 - ANNUAL_DISCOUNT_MONTHS)
  }

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white flex flex-col">
      {/* ── Nav ─────────────────────────────────────────────── */}
      <header className="flex items-center justify-between px-6 py-4 max-w-7xl mx-auto">
        <Link href="/canvas" className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors">
          <ArrowLeft className="w-4 h-4" />
          Back to app
        </Link>
        <div className="text-sm font-semibold tracking-tight">Vulpin Modular</div>
        <Link href="/register">
          <Button size="sm" variant="secondary">Sign Up</Button>
        </Link>
      </header>

      <main className="max-w-7xl mx-auto px-6 pb-24">
        {/* ── Hero ──────────────────────────────────────────── */}
        <section className="text-center pt-16 pb-12">
          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight mb-4">
            Simple, transparent pricing
          </h1>
          <p className="text-lg text-muted-foreground max-w-xl mx-auto mb-10">
            Start free. Scale when you&apos;re ready. Bring your own API keys on every plan.
          </p>

          {/* Annual / Monthly Toggle */}
          <div className="inline-flex items-center gap-3 bg-[#111] rounded-full p-1 border border-white/10">
            <button
              onClick={() => setAnnual(false)}
              className={`px-4 py-1.5 rounded-full text-sm font-medium transition-colors ${
                !annual ? 'bg-white text-black' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Monthly
            </button>
            <button
              onClick={() => setAnnual(true)}
              className={`px-4 py-1.5 rounded-full text-sm font-medium transition-colors ${
                annual ? 'bg-white text-black' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Annual
              <span className="ml-1.5 text-xs text-emerald-400 font-semibold">Save 2 months</span>
            </button>
          </div>
        </section>

        {/* ── Tier Cards ───────────────────────────────────── */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-24">
          {tiers.map((tier) => (
            <div
              key={tier.id}
              className={`relative rounded-2xl p-6 flex flex-col ${
                tier.highlight
                  ? 'bg-[#111] border-2 border-purple-500/60 shadow-lg shadow-purple-500/10'
                  : 'bg-[#111] border border-white/10'
              }`}
            >
              {tier.badge && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <span className="bg-purple-600 text-white text-xs font-semibold px-3 py-1 rounded-full">
                    {tier.badge}
                  </span>
                </div>
              )}

              <div className="mb-6">
                <h3 className="text-lg font-semibold mb-1">{tier.name}</h3>
                <p className="text-sm text-muted-foreground">{tier.description}</p>
              </div>

              <div className="mb-6">
                <div className="flex items-baseline gap-1">
                  <span className="text-4xl font-bold">${price(tier)}</span>
                  <span className="text-muted-foreground text-sm">/ mo</span>
                </div>
                {annual && tier.monthly > 0 && (
                  <p className="text-xs text-muted-foreground mt-1">
                    ${annualTotal(tier)} billed annually
                  </p>
                )}
              </div>

              {/* Pack badges */}
              {tier.id === 'pro' && (
                <div className="flex flex-wrap gap-1.5 mb-4">
                  {Object.entries(packColors).map(([name, color]) => (
                    <span
                      key={name}
                      className="text-[10px] font-medium px-2 py-0.5 rounded-full border"
                      style={{ borderColor: color, color }}
                    >
                      {name}
                    </span>
                  ))}
                </div>
              )}

              <ul className="space-y-3 mb-8 flex-1">
                {comparisonRows.map((row) => {
                  const val = tier.features[row.key]
                  const isBoolean = typeof val === 'boolean'
                  return (
                    <li key={row.key} className="flex items-start gap-2 text-sm">
                      {isBoolean ? (
                        val ? (
                          <Check className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
                        ) : (
                          <X className="w-4 h-4 text-neutral-600 mt-0.5 shrink-0" />
                        )
                      ) : (
                        <Check className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
                      )}
                      <span className="text-muted-foreground">
                        {row.label}: <span className="text-foreground">{isBoolean ? (val ? 'Yes' : 'No') : val}</span>
                      </span>
                    </li>
                  )
                })}
              </ul>

              <Link href="/register" className="mt-auto">
                <Button
                  className={`w-full ${
                    tier.highlight
                      ? 'bg-purple-600 hover:bg-purple-700 text-white'
                      : ''
                  }`}
                  variant={tier.highlight ? 'default' : 'secondary'}
                >
                  {tier.cta}
                </Button>
              </Link>
            </div>
          ))}
        </section>

        {/* ── Feature Comparison Table ─────────────────────── */}
        <section className="mb-24">
          <h2 className="text-2xl font-bold text-center mb-8">Feature comparison</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/10">
                  <th className="text-left py-3 pr-4 text-muted-foreground font-medium w-1/4">Feature</th>
                  {tiers.map((t) => (
                    <th key={t.id} className="text-center py-3 px-4 font-semibold">
                      {t.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {comparisonRows.map((row) => (
                  <tr key={row.key} className="border-b border-white/5">
                    <td className="py-3 pr-4 text-muted-foreground">{row.label}</td>
                    {tiers.map((tier) => {
                      const val = tier.features[row.key]
                      return (
                        <td key={tier.id} className="text-center py-3 px-4">
                          {typeof val === 'boolean' ? (
                            val ? (
                              <Check className="w-4 h-4 text-emerald-400 mx-auto" />
                            ) : (
                              <X className="w-4 h-4 text-neutral-600 mx-auto" />
                            )
                          ) : (
                            <span className="text-foreground">{val}</span>
                          )}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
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
