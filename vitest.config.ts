import { defineConfig } from "vitest/config"
import path from "path"

export default defineConfig({
  test: {
    environment: "node",
    // One glob pair covers both src/__tests__/ and colocated tests. The old
    // ["src/__tests__/**/*.test.ts", "src/**/*.test.tsx"] pair silently
    // skipped a colocated plain-.ts test (e.g. src/lib/foo.test.ts).
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    globals: true,
    testTimeout: 10000,
    setupFiles: ['src/__tests__/_setup/dom-setup.ts'],
    coverage: {
      provider: "v8",
      // Coverage measures first-party app code. Excluded: tests themselves,
      // vendored shadcn primitives, plugin data directories, and build-time
      // generated files. packages/* are separate workspaces with own tests.
      include: ["src/**"],
      exclude: [
        "src/__tests__/**",
        "src/**/*.test.ts",
        "src/**/*.test.tsx",
        "src/components/ui/**",
        "src/plugins/**",
        "src/**/*.generated.ts",
        "src/lib/plugins/skills/design-md/generated.ts",
        "src/content/**",
      ],
      reporter: ["text-summary", "json-summary", "html"],
      // Thresholds are a ratchet: pinned just under measured actuals so CI
      // cannot regress, raised as remediation phases land tests.
      // 2026-08-20 baseline: lines 17.2 / functions 61.6.
      // 2026-08-20 post-phase-6: lines 24.4 / branches 74.0 / functions 58.2
      // (functions dipped: the auth-test registry adds 46 small tester
      // entries, a counting artifact of the table refactor, not lost tests).
      thresholds: {
        lines: 24,
        branches: 73,
        functions: 57,
        statements: 24,
      },
    },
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
