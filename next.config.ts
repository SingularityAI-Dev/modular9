import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  // Include plugin files in production build output for Docker compatibility.
  // Without this, plugin files may be excluded from the traced output bundle.
  outputFileTracingIncludes: {
    "/api/plugins": ["./src/plugins/**/*"],
  },
}

export default nextConfig
