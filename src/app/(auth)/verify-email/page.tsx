import { verifyEmail } from "@/actions/auth"
import Link from "next/link"

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>
}) {
  const { token } = await searchParams
  const result = token ? await verifyEmail(token) : { error: "No verification token provided." }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="w-full max-w-sm text-center space-y-4 p-8">
        <h1 className="text-2xl font-semibold text-foreground">
          {result.success ? "Email verified" : "Verification failed"}
        </h1>
        <p className="text-muted-foreground text-sm">
          {result.success ?? result.error}
        </p>
        {result.success && (
          <Link
            href="/login"
            className="inline-block text-sm text-primary underline-offset-4 hover:underline"
          >
            Sign in to your account
          </Link>
        )}
      </div>
    </div>
  )
}
