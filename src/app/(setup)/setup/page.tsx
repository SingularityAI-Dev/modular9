import { redirect } from "next/navigation"
import { isSetupComplete } from "@/actions/setup"
import { SetupForm } from "./setup-form"

export default async function SetupPage() {
  const complete = await isSetupComplete()
  if (complete) {
    redirect("/login")
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="w-full max-w-sm px-4">
        <div className="space-y-8">
          {/* Wordmark */}
          <div className="text-center space-y-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Vulpin Modular
            </h1>
            <p className="text-sm text-muted-foreground">
              Welcome. Set up your admin account to get started.
            </p>
          </div>

          {/* Client-rendered form with health checks and admin creation */}
          <SetupForm />
        </div>
      </div>
    </div>
  )
}
