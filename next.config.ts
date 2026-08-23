import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  // Pin the workspace root to this repo. Without it, Turbopack walks up the
  // tree for lockfiles and a stray manifest above the repo (e.g. an
  // accidental ~/package-lock.json) makes it crawl and watch the entire
  // parent tree — resolution breaks and the file watcher eats the machine.
  turbopack: {
    root: __dirname,
  },
  // Docker builds need the standalone server bundle (the Dockerfile copies
  // .next/standalone). Gated by env so Vercel keeps its default output.
  output: process.env.BUILD_STANDALONE === "true" ? "standalone" : undefined,
  // React Profiler in production builds is opt-in: profiling-instrumented
  // React carries real bundle + runtime cost, so it only ships when a perf
  // audit sets ENABLE_REACT_PROFILING=1 at build time.
  reactProductionProfiling: process.env.ENABLE_REACT_PROFILING === "1",
  // lucide-react is barrel-heavy; rewrite imports to per-icon modules.
  experimental: {
    optimizePackageImports: ["lucide-react"],
  },
  // Baileys (WhatsApp Web) is a Node.js-only library with optional native
  // deps (jimp, sharp, libsignal) that Turbopack cannot resolve.
  // Keep it out of the bundle — it runs server-side only via API routes.
  serverExternalPackages: ['@whiskeysockets/baileys'],
  // Include plugin files in production build output for Docker compatibility.
  // Without this, plugin files may be excluded from the traced output bundle.
  outputFileTracingIncludes: {
    "/api/plugins": ["./src/plugins/**/*"],
  },

  // HTTP security headers served on every response (OWASP A02).
  // CSP uses 'unsafe-inline'/'unsafe-eval' for React 19 hydration and React Flow.
  // Nonce-based CSP is deferred to v2 — see 06-RESEARCH.md.
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
          {
            key: "Content-Security-Policy",
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
              "style-src 'self' 'unsafe-inline'",
              "img-src 'self' data: https:",
              "connect-src 'self' https://api.openai.com https://api.anthropic.com",
              "font-src 'self'",
              "frame-ancestors 'none'",
            ].join("; "),
          },
        ],
      },
    ]
  },
}

export default nextConfig
