import { NextResponse } from "next/server"
import NextAuth from "next-auth"
import { authConfig } from "@/lib/auth.config"

const { auth } = NextAuth(authConfig)

export default auth((req) => {
  // Setup gate — self-host mode only
  // In SaaS mode (no SELF_HOST_MODE), this block is skipped entirely.
  if (process.env.SELF_HOST_MODE === "true") {
    const setupComplete = req.cookies.get("modular9-setup-complete")?.value
    const isSetupRoute = req.nextUrl.pathname.startsWith("/setup")
    const isAllowedRoute =
      req.nextUrl.pathname.startsWith("/api/health") ||
      req.nextUrl.pathname.startsWith("/api/version") ||
      req.nextUrl.pathname.startsWith("/_next") ||
      req.nextUrl.pathname === "/favicon.ico"

    if (!setupComplete && !isSetupRoute && !isAllowedRoute) {
      return NextResponse.redirect(new URL("/setup", req.url))
    }
  }

  // Existing auth logic is handled by the authConfig.callbacks.authorized callback
})

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
}
