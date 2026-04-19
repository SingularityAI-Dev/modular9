import { defineConfig } from "vitest/config"
import path from "path"

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/__tests__/**/*.test.ts"],
    globals: true,
    testTimeout: 10000,
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
      // `server-only` is a Next.js runtime guard that has no exports and is not
      // resolvable outside the Next bundler. Alias to an empty virtual module
      // so server-only imports in SUT files don't break vitest collection.
      "server-only": path.resolve(__dirname, "src/__tests__/_shims/server-only.ts"),
    },
  },
})
