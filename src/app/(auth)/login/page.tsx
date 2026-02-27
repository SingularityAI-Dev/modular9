import { LoginForm } from "@/components/auth/login-form"
import { signIn } from "@/lib/auth"
import { Button } from "@/components/ui/button"
import Link from "next/link"

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; callbackUrl?: string }>
}) {
  return (
    <div className="space-y-8">
      {/* Wordmark */}
      <div className="text-center space-y-2">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Vulpin Modular
        </h1>
        <p className="text-sm text-muted-foreground">
          Sign in to your account
        </p>
      </div>

      {/* Credentials form */}
      <LoginForm />

      {/* Divider */}
      <div className="relative">
        <div className="absolute inset-0 flex items-center">
          <span className="w-full border-t border-border" />
        </div>
        <div className="relative flex justify-center text-xs uppercase">
          <span className="bg-background px-2 text-muted-foreground">or</span>
        </div>
      </div>

      {/* OAuth buttons */}
      <div className="space-y-2">
        <form action={async () => { "use server"; await signIn("google", { redirectTo: "/canvas" }) }}>
          <Button variant="outline" className="w-full" type="submit">
            Continue with Google
          </Button>
        </form>
        <form action={async () => { "use server"; await signIn("github", { redirectTo: "/canvas" }) }}>
          <Button variant="outline" className="w-full" type="submit">
            Continue with GitHub
          </Button>
        </form>
      </div>

      {/* Register link */}
      <p className="text-center text-sm text-muted-foreground">
        Don&apos;t have an account?{" "}
        <a href="/register" className="text-foreground underline-offset-4 hover:underline">
          Sign up
        </a>
      </p>

      {/* Dev bypass — remove before production */}
      {process.env.NODE_ENV === "development" && (
        <div className="border-t border-dashed border-border pt-4">
          <Link href="/canvas">
            <Button variant="ghost" className="w-full text-muted-foreground text-xs">
              Skip auth → Dashboard (dev only)
            </Button>
          </Link>
        </div>
      )}
    </div>
  )
}
