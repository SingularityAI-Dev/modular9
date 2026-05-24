import { defineConfig } from "vitest/config"
import path from "path"

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/__tests__/**/*.test.ts", "src/**/*.test.tsx"],
    globals: true,
    testTimeout: 10000,
    setupFiles: ['src/__tests__/_setup/dom-setup.ts'],
    env: {
      // Enable all feature-gated surfaces in the test suite so unit tests
      // can exercise auth, validation, and handler logic normally.
      // Flag-OFF behaviour is tested via the acceptance_criteria curl checks
      // in the UAT plan (29-07) against the deployed environment.
      ENABLE_KNOWLEDGE_BASE: "true",
    },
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
