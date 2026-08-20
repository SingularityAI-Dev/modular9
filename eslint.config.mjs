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
  // Tier 2: burn-down list (2026-08-20 baseline: 42 files over complexity 15,
  // 7 non-data files over 500 lines).
  {
    files: [
      "src/actions/agent.ts",
      "src/actions/credentials.ts",
      "src/actions/demo-agent.ts",
      "src/app/api/executions/\\[runId\\]/retry/route.ts",
      "src/app/api/executions/\\[runId\\]/state/route.ts",
      "src/app/api/executions/route.ts",
      "src/app/api/knowledge-bases/\\[id\\]/documents/\\[docId\\]/reindex/route.ts",
      "src/app/api/knowledge-bases/\\[id\\]/documents/route.ts",
      "src/app/api/knowledge-bases/\\[id\\]/documents/url/route.ts",
      "src/app/api/triggers/webhook/\\[webhookId\\]/route.ts",
      "src/app/api/whatsapp/session/route.ts",
      "src/app/demo/page.tsx",
      "src/components/canvas/canvas-shell.tsx",
      "src/components/canvas/canvas-toolbar.tsx",
      "src/components/canvas/edges/look-ahead-edge.tsx",
      "src/components/canvas/execution-card.tsx",
      "src/components/canvas/execution-monitor.tsx",
      "src/components/canvas/live-preview-drawer.tsx",
      "src/components/canvas/nodes/advanced-settings-dialog.tsx",
      "src/components/canvas/nodes/content-editor-dialog.tsx",
      "src/components/canvas/nodes/knowledge-base-config-panel.tsx",
      "src/components/canvas/nodes/logic-editor/raw-yaml-tab.tsx",
      "src/components/canvas/nodes/specialist-node.tsx",
      "src/components/canvas/workflow-output-renderer.tsx",
      "src/components/settings/kb/kb-document-row.tsx",
      "src/hooks/use-execution-stream.ts",
      "src/lib/execution/agent-runner.ts",
      "src/lib/execution/connectors/auth-test.ts",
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
      "src/lib/execution/dag-runner.ts",
      "src/lib/execution/error-normalizer.ts",
      "src/lib/execution/llm-gateway.ts",
      "src/lib/execution/summarizer.ts",
      "src/lib/knowledge-base/chunker.ts",
    ],
    rules: {
      complexity: "off",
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
