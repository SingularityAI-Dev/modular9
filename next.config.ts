import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  // Standalone output mode: produces a minimal .next/standalone bundle for Docker.
  // The runner stage uses `node server.js` instead of `npm start`.
  output: "standalone",
  // Include plugin files in production build output for Docker compatibility.
  // Without this, plugin files may be excluded from the traced output bundle.
  outputFileTracingIncludes: {
    "/api/plugins": ["./src/plugins/**/*"],
  },
}

export default nextConfig
