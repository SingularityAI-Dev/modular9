import { Resend } from "resend"

export async function sendVerificationEmail(email: string, token: string) {
  // Initialize Resend lazily — avoids build-time crash when RESEND_API_KEY is not set
  const resend = new Resend(process.env.RESEND_API_KEY)
  const verifyUrl = `${process.env.AUTH_URL}/verify-email?token=${encodeURIComponent(token)}`

  await resend.emails.send({
    from: "Vulpin Modular <noreply@vulpin.app>",
    to: email,
    subject: "Verify your Vulpin Modular account",
    html: `
      <div style="font-family: system-ui, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px;">
        <h2 style="color: #f5f5f5; margin-bottom: 16px;">Verify your email</h2>
        <p style="color: #a0a0a0; margin-bottom: 24px;">
          Click the button below to verify your email and access Vulpin Modular.
          This link expires in 24 hours.
        </p>
        <a href="${verifyUrl}"
           style="display: inline-block; background: #f5f5f5; color: #141414;
                  padding: 12px 24px; border-radius: 6px; text-decoration: none;
                  font-weight: 600;">
          Verify email
        </a>
        <p style="color: #606060; font-size: 12px; margin-top: 24px;">
          If you didn't create an account, you can safely ignore this email.
        </p>
      </div>
    `,
  })
}
