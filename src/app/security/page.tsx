import Link from 'next/link'
import { ArrowLeft, Shield, Key, Server, Lock, Users, FileCheck, Clock, Mail } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SiteFooter } from '@/components/shell/site-footer'

export const metadata = {
  title: 'Security — Modular9',
  description:
    'How Modular9 protects your data: AES-256 encryption, BYOK, Docker self-host, execution isolation, and access control.',
}

/* ─── Section wrapper ─────────────────────────────────────── */

function Section({
  icon: Icon,
  title,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>
  title: string
  children: React.ReactNode
}) {
  return (
    <section className="rounded-2xl bg-[#111] border border-white/10 p-6 sm:p-8 space-y-4">
      <div className="flex items-center gap-3">
        <div className="flex items-center justify-center size-10 rounded-lg bg-white/5 border border-white/10">
          <Icon className="size-5 text-purple-400" />
        </div>
        <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
      </div>
      <div className="space-y-3 text-sm text-muted-foreground leading-relaxed">{children}</div>
    </section>
  )
}

function Bullet({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2">
      <Shield className="size-3.5 text-emerald-400 mt-0.5 shrink-0" />
      <span>{children}</span>
    </li>
  )
}

/* ─── Page ────────────────────────────────────────────────── */

export default function SecurityPage() {
  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white flex flex-col">
      {/* ── Nav ─────────────────────────────────────────────── */}
      <header className="flex items-center justify-between px-6 py-4 max-w-7xl mx-auto w-full">
        <Link
          href="/canvas"
          className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to app
        </Link>
        <div className="text-sm font-semibold tracking-tight">Modular9</div>
        <Link href="/register">
          <Button size="sm" variant="secondary">
            Sign Up
          </Button>
        </Link>
      </header>

      <main className="max-w-4xl mx-auto px-6 pb-24 flex-1 w-full">
        {/* ── Hero ──────────────────────────────────────────── */}
        <section className="text-center pt-16 pb-14">
          <div className="inline-flex items-center justify-center size-16 rounded-2xl bg-purple-500/10 border border-purple-500/20 mb-6">
            <Shield className="size-8 text-purple-400" />
          </div>
          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight mb-4">
            Security you can verify, not just trust
          </h1>
          <p className="text-lg text-muted-foreground max-w-xl mx-auto">
            Built for teams that can&apos;t afford a breach.
          </p>
        </section>

        {/* ── Sections ─────────────────────────────────────── */}
        <div className="space-y-6">
          {/* 1. Data Encryption */}
          <Section icon={Lock} title="Data Encryption">
            <ul className="space-y-2">
              <Bullet>
                <strong className="text-foreground">At rest:</strong> AES-256-GCM encryption on the credentials
                table. Every API key is stored as <code className="text-xs bg-white/5 px-1.5 py-0.5 rounded">iv:tag:ciphertext</code> — never plaintext.
              </Bullet>
              <Bullet>
                <strong className="text-foreground">In transit:</strong> TLS 1.2+ enforced on all endpoints.
                No unencrypted connections accepted.
              </Bullet>
              <Bullet>
                <strong className="text-foreground">Credential storage:</strong> Only the{' '}
                <code className="text-xs bg-white/5 px-1.5 py-0.5 rounded">masked_key</code> (last 4 characters)
                is ever sent to the browser. The full{' '}
                <code className="text-xs bg-white/5 px-1.5 py-0.5 rounded">encrypted_key</code> column is
                decrypted server-side at execution time only.
              </Bullet>
            </ul>
          </Section>

          {/* 2. BYOK */}
          <Section icon={Key} title="Bring Your Own Keys (BYOK)">
            <ul className="space-y-2">
              <Bullet>Your API keys never leave your account.</Bullet>
              <Bullet>Modular9 never stores plaintext keys — encrypted before write, decrypted only at execution time in memory.</Bullet>
              <Bullet>Delete your keys at any time from Settings. Deletion is immediate and permanent.</Bullet>
              <Bullet>Available on every plan, including Free. You pay LLM providers directly at their rates.</Bullet>
            </ul>
          </Section>

          {/* 3. Self-Host with Docker */}
          <Section icon={Server} title="Self-Host with Docker">
            <ul className="space-y-2">
              <Bullet>Full Docker self-host available on the Pro plan.</Bullet>
              <Bullet>
                7-service stack: app, worker, Postgres, Redis, Caddy, and supporting services —
                deployed with a single <code className="text-xs bg-white/5 px-1.5 py-0.5 rounded">docker compose up</code>.
              </Bullet>
              <Bullet>Your data never touches Modular9 infrastructure. Everything runs on your hardware.</Bullet>
              <Bullet>Air-gapped deployment supported — no outbound calls to Modular9 required.</Bullet>
              <Bullet>Ideal for HIPAA, GDPR, and regulated industries where data residency matters.</Bullet>
            </ul>
          </Section>

          {/* 4. Execution Isolation */}
          <Section icon={Shield} title="Execution Isolation">
            <ul className="space-y-2">
              <Bullet>Each workflow run is isolated — separate AbortController, separate Redis clients, no shared state.</Bullet>
              <Bullet>No cross-user data access. Execution logs are scoped to your account only.</Bullet>
              <Bullet>Node inputs and outputs are stored only in execution history that you control.</Bullet>
              <Bullet>Cancellation is per-run — stopping one workflow never affects another.</Bullet>
            </ul>
          </Section>

          {/* 5. Access Control */}
          <Section icon={Users} title="Access Control">
            <ul className="space-y-2">
              <Bullet>
                <strong className="text-foreground">Auth.js v5:</strong> Email/password + Google + GitHub
                OAuth. No custom auth layer — industry-standard library.
              </Bullet>
              <Bullet>Passwords are bcrypt-hashed. Plaintext passwords are never stored.</Bullet>
              <Bullet>Session tokens are short-lived, httpOnly cookies. Not accessible via JavaScript.</Bullet>
              <Bullet>No third-party analytics or tracking SDKs. No Google Analytics, no Segment, no Mixpanel.</Bullet>
            </ul>
          </Section>

          {/* 6. Compliance Roadmap */}
          <Section icon={FileCheck} title="Compliance Roadmap">
            <p>
              We believe in honest communication about where we are. Here&apos;s our compliance status —
              no fake badges, no unearned certifications.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <div className="rounded-xl bg-white/5 border border-white/10 p-4 space-y-1.5">
                <div className="flex items-center gap-2">
                  <Clock className="size-3.5 text-yellow-400" />
                  <span className="text-xs font-semibold text-yellow-400 uppercase tracking-wider">Planned</span>
                </div>
                <p className="text-sm font-medium text-foreground">SOC 2 Type II</p>
                <p className="text-xs text-muted-foreground">On our roadmap; not yet certified</p>
              </div>
              <div className="rounded-xl bg-white/5 border border-white/10 p-4 space-y-1.5">
                <div className="flex items-center gap-2">
                  <FileCheck className="size-3.5 text-blue-400" />
                  <span className="text-xs font-semibold text-blue-400 uppercase tracking-wider">In Preparation</span>
                </div>
                <p className="text-sm font-medium text-foreground">GDPR</p>
                <p className="text-xs text-muted-foreground">DPA in preparation</p>
              </div>
              <div className="rounded-xl bg-white/5 border border-white/10 p-4 space-y-1.5">
                <div className="flex items-center gap-2">
                  <Server className="size-3.5 text-emerald-400" />
                  <span className="text-xs font-semibold text-emerald-400 uppercase tracking-wider">Self-Host</span>
                </div>
                <p className="text-sm font-medium text-foreground">HIPAA</p>
                <p className="text-xs text-muted-foreground">Via Docker deployment</p>
              </div>
            </div>
          </Section>

          {/* 7. Contact / Responsible Disclosure */}
          <Section icon={Mail} title="Contact & Responsible Disclosure">
            <ul className="space-y-2">
              <Bullet>
                Security issues: <a href="mailto:security@modular9.com" className="text-purple-400 hover:text-purple-300 underline underline-offset-2">security@modular9.com</a>
              </Bullet>
              <Bullet>Response SLA: 48 hours for initial acknowledgment.</Bullet>
              <Bullet>We follow a coordinated disclosure policy — report privately and we&apos;ll work with you on a timeline before any public disclosure.</Bullet>
            </ul>
          </Section>
        </div>

        {/* ── CTA ──────────────────────────────────────────── */}
        <section className="text-center pt-16">
          <h2 className="text-2xl font-bold mb-3">Questions about security?</h2>
          <p className="text-muted-foreground mb-6">
            Reach out to our team — we&apos;re happy to walk through our architecture.
          </p>
          <div className="flex items-center justify-center gap-3">
            <a href="mailto:security@modular9.com">
              <Button size="lg" variant="outline" className="border-white/20 hover:border-white/40">
                Contact Security Team
              </Button>
            </a>
            <Link href="/register">
              <Button size="lg" className="bg-purple-600 hover:bg-purple-700 text-white">
                Get Started Free
              </Button>
            </Link>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  )
}
