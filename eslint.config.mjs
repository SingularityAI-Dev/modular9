// @ts-check
import js from "@eslint/js"
import tseslint from "typescript-eslint"
import security from "eslint-plugin-security"
import reactHooks from "eslint-plugin-react-hooks"

export default tseslint.config(
  // Base JavaScript recommended rules
  js.configs.recommended,

  // TypeScript recommended rules
  ...tseslint.configs.recommended,

  // React Hooks plugin. rules-of-hooks is an error: a conditional hook is a
  // guaranteed runtime crash the moment the condition flips mid-lifecycle
  // (see FlagsStrip regression, audit 2026-07-22).
  {
    plugins: {
      "react-hooks": reactHooks,
    },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "warn",
    },
  },

  // Security plugin — detect common Node.js security vulnerabilities (OWASP)
  {
    plugins: {
      security,
    },
    rules: {
      "security/detect-eval-with-expression": "error",
      "security/detect-non-literal-fs-filename": "warn",
      "security/detect-non-literal-require": "warn",
      "security/detect-object-injection": "warn",
      "security/detect-child-process": "warn",
    },
  },

  // Project-wide rule adjustments:
  // - no-unused-vars: TypeScript compiler catches these with strict mode;
  //   underscore-prefixed vars are intentionally unused
  // - no-explicit-any: TypeScript strict mode handles at build time;
  //   some any usage is unavoidable in adapter/interop layers
  {
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "warn",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          ignoreRestSiblings: true,
        },
      ],
      "@typescript-eslint/no-explicit-any": "warn",
    },
  },

  // Ignore generated/build directories
  {
    ignores: [
      ".next/**",
      "node_modules/**",
      "drizzle/**",
      "public/**",
      "*.config.js",
      "eslint.config.mjs",
    ],
  }
)
