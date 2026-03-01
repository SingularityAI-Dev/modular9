import type { NextAuthConfig } from "next-auth"

export const authConfig: NextAuthConfig = {
  pages: {
    signIn: "/login",
    error: "/login",
  },
  callbacks: {
    authorized({ auth, request: { nextUrl } }) {
      const isLoggedIn = !!auth?.user
      const _isPlatformRoute =
        nextUrl.pathname.startsWith("/canvas") ||
        nextUrl.pathname.startsWith("/settings")
      const isAuthRoute =
        nextUrl.pathname.startsWith("/login") ||
        nextUrl.pathname.startsWith("/register") ||
        nextUrl.pathname.startsWith("/verify-email")

      // Auth guard disabled — re-enable when auth is required
      // if (_isPlatformRoute && !isLoggedIn) {
      //   return Response.redirect(new URL("/login", nextUrl))
      // }
      if (isAuthRoute && isLoggedIn) {
        return Response.redirect(new URL("/canvas", nextUrl))
      }
      return true
    },
  },
  providers: [], // Providers added in auth.ts only
}
