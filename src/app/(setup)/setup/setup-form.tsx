"use client"

import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import { createAdminAccount } from "@/actions/setup"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { CheckCircle, XCircle, Loader2 } from "lucide-react"

interface HealthStatus {
  db: boolean
  redis: boolean
  worker: boolean
}

/**
 * SetupForm — client component for the first-run setup page.
 *
 * - Polls /api/health every 3 seconds to display live service status indicators.
 * - Provides an admin account creation form (name, email, password, confirm password).
 * - On success: sets the modular9-setup-complete cookie, then navigates to /login.
 */
export function SetupForm() {
  const router = useRouter()

  // Health status polling
  const [health, setHealth] = useState<HealthStatus | null>(null)

  const pollHealth = useCallback(async () => {
    try {
      const res = await fetch("/api/health", { cache: "no-store" })
      if (!res.ok) {
        setHealth({ db: false, redis: false, worker: false })
        return
      }
      const json = (await res.json()) as { db?: boolean; redis?: boolean; worker?: boolean }
      setHealth({
        db: json.db === true,
        redis: json.redis === true,
        worker: json.worker === true,
      })
    } catch {
      setHealth({ db: false, redis: false, worker: false })
    }
  }, [])

  useEffect(() => {
    pollHealth()
    const interval = setInterval(pollHealth, 3000)
    return () => clearInterval(interval)
  }, [pollHealth])

  // Form state
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)

    if (password !== confirmPassword) {
      setError("Passwords do not match")
      return
    }

    setSubmitting(true)
    try {
      const result = await createAdminAccount({ name, email, password })
      if (!result.success) {
        setError(result.error ?? "Failed to create account")
        return
      }

      // Set the setup-complete cookie (non-HttpOnly — middleware reads it client-side)
      // Max-Age is 10 years — effectively permanent for this gate purpose
      document.cookie = "modular9-setup-complete=1; path=/; max-age=315360000; SameSite=Lax"

      router.push("/login")
    } catch {
      setError("Unexpected error. Please try again.")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Service health status indicators */}
      <div className="rounded-lg border border-border bg-card p-4 space-y-2">
        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-3">
          Service Status
        </p>

        <HealthIndicator
          label="Database"
          status={health === null ? "loading" : health.db ? "ok" : "error"}
        />
        <HealthIndicator
          label="Redis"
          status={health === null ? "loading" : health.redis ? "ok" : "error"}
        />
        <HealthIndicator
          label="Worker"
          status={health === null ? "loading" : health.worker ? "ok" : "error"}
        />
      </div>

      {/* Admin creation form */}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="setup-name">Name</Label>
          <Input
            id="setup-name"
            type="text"
            placeholder="Your name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            autoComplete="name"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="setup-email">Email</Label>
          <Input
            id="setup-email"
            type="email"
            placeholder="admin@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="setup-password">Password</Label>
          <Input
            id="setup-password"
            type="password"
            placeholder="Min. 8 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            autoComplete="new-password"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="setup-confirm">Confirm Password</Label>
          <Input
            id="setup-confirm"
            type="password"
            placeholder="Repeat your password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
            autoComplete="new-password"
          />
        </div>

        {error && (
          <p className="text-sm text-red-400">{error}</p>
        )}

        <Button
          type="submit"
          className="w-full"
          disabled={submitting}
        >
          {submitting ? (
            <>
              <Loader2 className="mr-2 size-4 animate-spin" />
              Creating account…
            </>
          ) : (
            "Create Admin Account"
          )}
        </Button>
      </form>
    </div>
  )
}

// ---------------------------------------------------------------------------
// HealthIndicator — small status row component
// ---------------------------------------------------------------------------

type IndicatorStatus = "loading" | "ok" | "error"

function HealthIndicator({
  label,
  status,
}: {
  label: string
  status: IndicatorStatus
}) {
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="text-muted-foreground">{label}</span>
      {status === "loading" && (
        <Loader2 className="size-4 animate-spin text-muted-foreground" />
      )}
      {status === "ok" && (
        <CheckCircle className="size-4 text-green-500" />
      )}
      {status === "error" && (
        <XCircle className="size-4 text-red-500" />
      )}
    </div>
  )
}
