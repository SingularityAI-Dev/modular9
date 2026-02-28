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

      if (isPlatformRoute && !isLoggedIn && process.env.ALLOW_GUEST_ACCESS !== "true" && process.env.NODE_ENV !== "development") {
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
