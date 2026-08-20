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

  // ---------------------------------------------------------------------
  // Structural ratchet (audit 2026-08-20, remediation plan R1/R2).
  // complexity and max-lines run repo-wide under the zero-warning gate.
  // Two override tiers below:
  //   1. Permanent exemptions: declarative-data / generated modules that are
  //      long by design (each carries a header doc-comment saying so).
  //   2. Burn-down list: files over the gate when the rule landed. This list
  //      only shrinks. Remove a file here the moment its refactor phase
  //      lands; never add to it.
  // ---------------------------------------------------------------------
  {
    files: ["src/**"],
    rules: {
      complexity: ["warn", 15],
      "max-lines": ["warn", { max: 500, skipBlankLines: true, skipComments: true }],
    },
  },
  // Tier 1: permanent data/generated exemptions (length only — complexity
  // still applies; data modules have no business being complex).
  {
    files: [
      "src/lib/templates/index.ts",
      "src/lib/custom-skills.ts",
      "src/lib/plugins/skills/design-md/generated.ts",
      "src/lib/canvas/connector-meta.ts",
      "src/lib/canvas/plugin-examples.ts",
    ],
    rules: {
      "max-lines": "off",
    },
  },
  // Tier 2: enumerative-dispatch band. Connector executors and the SSE event
  // dispatcher are flat switch/case tables — one case per action or event.
  // Cyclomatic complexity counts every case, so the 15 gate would punish
  // enumeration, not tangling (same reasoning as detect-object-injection
  // above). Bounded at 50 instead of off: genuine tangling still trips it.
  {
    files: [
      "src/hooks/use-execution-stream.ts",
      "src/lib/execution/connectors/cli.ts",
      "src/lib/execution/connectors/email.ts",
      "src/lib/execution/connectors/github.ts",
      "src/lib/execution/connectors/google-apis.ts",
      "src/lib/execution/connectors/google-workspace.ts",
      "src/lib/execution/connectors/media.ts",
      "src/lib/execution/connectors/platform.ts",
      "src/lib/execution/connectors/seo.ts",
      "src/lib/execution/connectors/social.ts",
      "src/lib/execution/connectors/web.ts",
      "src/lib/execution/connectors/workplace.ts",
    ],
    rules: {
      complexity: ["warn", 50],
      "max-lines": "off",
    },
  },
  // Tier 3: the execution engine. Post-Phase-8 the orchestrator sits at 22
  // (was 85); bounded at 40 per the remediation rubric rather than 15 because
  // the run loop legitimately dispatches across six node kinds + abort/cancel
  // probes. max-lines off: repo policy keeps ALL execution logic in this one
  // file (never in a transport), so it holds the engine + its node handlers.
  {
    files: ["src/lib/execution/dag-runner.ts"],
    rules: {
      complexity: ["warn", 40],
      "max-lines": "off",
    },
  },

  // Test-suite length scales with case coverage, not tangling; the complexity
  // rule still applies to test helpers. Must come AFTER the ratchet block —
  // flat config applies later entries over earlier ones.
  {
    files: ["src/__tests__/**"],
    rules: {
      "max-lines": "off",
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
