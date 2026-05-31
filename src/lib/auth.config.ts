import type { NextAuthConfig } from "next-auth"

export const authConfig: NextAuthConfig = {
  pages: {
    signIn: "/login",
    error: "/login",
  },
  callbacks: {
    authorized({ auth, request: { nextUrl } }) {
      const isLoggedIn = !!auth?.user
      const isPlatformRoute =
        nextUrl.pathname.startsWith("/canvas") ||
        nextUrl.pathname.startsWith("/settings")
      const isAuthRoute =
        nextUrl.pathname.startsWith("/login") ||
        nextUrl.pathname.startsWith("/register") ||
        nextUrl.pathname.startsWith("/verify-email")

      // Platform routes (/canvas, /settings) require an authenticated session.
      // All other page routes stay public by default (/demo, marketing pages,
      // /pricing, /security); /api/* is excluded from middleware by the matcher
      // in middleware.ts, so the listed public API routes are unaffected.
      if (isPlatformRoute && !isLoggedIn) {
        return Response.redirect(new URL("/login", nextUrl))
      }
      if (isAuthRoute && isLoggedIn) {
        return Response.redirect(new URL("/canvas", nextUrl))
      }
      return true
    },
  },
  providers: [], // Providers added in auth.ts only
}
