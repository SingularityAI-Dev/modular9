import { RegisterForm } from "@/components/auth/register-form"

export default function RegisterPage() {
  return (
    <div className="space-y-8">
      <div className="text-center space-y-2">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Vulpin Modular
        </h1>
        <p className="text-sm text-muted-foreground">
          Create your account
        </p>
      </div>

      <RegisterForm />

      <p className="text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <a href="/login" className="text-foreground underline-offset-4 hover:underline">
          Sign in
        </a>
      </p>
    </div>
  )
}
