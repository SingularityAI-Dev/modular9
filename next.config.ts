import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  // Standalone output mode: produces a minimal .next/standalone bundle for Docker.
  // The runner stage uses `node server.js` instead of `npm start`.
  output: "standalone",
  // Enable React Profiler in production builds for performance auditing.
  reactProductionProfiling: true,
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
