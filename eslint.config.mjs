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
  //
  // These are errors, not warnings: the lint gate runs --max-warnings 0, so a
  // "warn" here is indistinguishable from a real failure and gets normalised
  // away. A genuine finding should stop the build; a reviewed false positive
  // gets an inline disable that states WHY the path is safe (see
  // lib/docs.ts and lib/whatsapp/session-manager.ts for the shape).
  //
  // detect-object-injection is deliberately OFF. Across this codebase it fired
  // 66 times and found nothing: every hit was numeric array indexing
  // (`steps[i]`, `chunks[i]`) or a lookup on a typed Record with a validated
  // key, which the rule cannot distinguish from a prototype-pollution sink.
  // Sixty-six inline disables would train reviewers to ignore the rule
  // entirely. The protections that actually hold this line are Zod validation
  // at every API boundary and typed Records over untyped objects.
  {
    plugins: {
      security,
    },
    rules: {
      "security/detect-eval-with-expression": "error",
      "security/detect-non-literal-fs-filename": "error",
      "security/detect-non-literal-require": "error",
      "security/detect-object-injection": "off",
      "security/detect-child-process": "error",
    },
  },

  // Tests build fixture paths from mkdtempSync/os.tmpdir and read files they
  // just wrote. There is no untrusted input in a test process, so the
  // filesystem rule only produces noise here.
  {
    files: ["src/__tests__/**"],
    rules: {
      "security/detect-non-literal-fs-filename": "off",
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
