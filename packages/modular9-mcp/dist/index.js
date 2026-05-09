#!/usr/bin/env node

// src/server.ts
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { join, dirname } from "path";

// src/tools/api-client.ts
function getConfig() {
  return {
    baseUrl: process.env.MODULAR9_BASE_URL ?? "https://vulpin-modular-nine.vercel.app",
    apiKey: process.env.MODULAR9_API_KEY
  };
}
function missingKeyError() {
  return {
    isError: true,
    content: [
      {
        type: "text",
        text: "MODULAR9_API_KEY is not set. Generate one at Settings > API Keys in your Modular9 dashboard, then export it in your shell (e.g. `export MODULAR9_API_KEY=m9_...`)."
      }
    ]
  };
}
async function apiFetch(path, options) {
  const { baseUrl, apiKey } = getConfig();
  if (!apiKey) return missingKeyError();
  try {
    const res = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        ...options?.headers ?? {}
      }
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "No response body");
      return {
        isError: true,
        content: [{ type: "text", text: `API error ${res.status}: ${body}` }]
      };
    }
    const data = await res.json();
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      isError: true,
      content: [{ type: "text", text: `Fetch failed: ${message}` }]
    };
  }
}

// src/tools/list-workflows.ts
function registerListWorkflowsTool(server2) {
  server2.registerTool(
    "modular9_list_workflows",
    {
      description: "List all workflows for the authenticated Modular9 user.",
      inputSchema: {},
      annotations: { readOnlyHint: true }
    },
    async () => apiFetch("/api/workflows")
  );
}

// src/tools/get-workflow.ts
import { z } from "zod";
function registerGetWorkflowTool(server2) {
  server2.registerTool(
    "modular9_get_workflow",
    {
      description: "Get a specific workflow by ID, including its canvas data (nodes and edges).",
      inputSchema: {
        id: z.string().uuid().describe("The workflow UUID")
      },
      annotations: { readOnlyHint: true }
    },
    async ({ id }) => apiFetch(`/api/workflows/${id}`)
  );
}

// src/tools/run-workflow.ts
import { z as z2 } from "zod";
function registerRunWorkflowTool(server2) {
  server2.registerTool(
    "modular9_run_workflow",
    {
      description: "Start a workflow execution. Returns a runId that can be polled for status via modular9_get_execution_status.",
      inputSchema: {
        workflowId: z2.string().uuid().describe("The workflow UUID to execute"),
        triggerInput: z2.string().optional().describe("Optional input payload for the workflow trigger")
      }
      // Intentionally no annotations — this tool mutates state (creates an execution).
    },
    async ({ workflowId, triggerInput }) => apiFetch("/api/executions", {
      method: "POST",
      body: JSON.stringify({
        workflowId,
        source: "manual",
        ...triggerInput ? { payload: triggerInput } : {}
      })
    })
  );
}

// src/tools/get-execution-status.ts
import { z as z3 } from "zod";
function registerGetExecutionStatusTool(server2) {
  server2.registerTool(
    "modular9_get_execution_status",
    {
      description: "Get the status and logs of a workflow execution by run ID.",
      inputSchema: {
        runId: z3.string().uuid().describe("The execution run UUID")
      },
      annotations: { readOnlyHint: true }
    },
    async ({ runId }) => apiFetch(`/api/executions/${runId}`)
  );
}

// src/tools/list-templates.ts
function registerListTemplatesTool(server2) {
  server2.registerTool(
    "modular9_list_templates",
    {
      description: "List available workflow templates. Each template can be loaded to create a new workflow.",
      inputSchema: {},
      annotations: { readOnlyHint: true }
    },
    async () => apiFetch("/api/templates")
  );
}

// src/tools/load-template.ts
import { z as z4 } from "zod";
function registerLoadTemplateTool(server2) {
  server2.registerTool(
    "modular9_load_template",
    {
      description: "Create a new workflow from a template. Returns the created workflow.",
      inputSchema: {
        templateId: z4.string().describe("Template slug (from modular9_list_templates)"),
        name: z4.string().optional().describe("Optional custom name for the new workflow")
      }
      // Intentionally no annotations — this tool mutates state (creates a workflow).
    },
    async ({ templateId, name }) => apiFetch("/api/workflows", {
      method: "POST",
      body: JSON.stringify({ templateId, ...name ? { name } : {} })
    })
  );
}

// src/tools/list-packs.ts
var PACK_METADATA = [
  {
    id: "dev-pack",
    label: "DevPack",
    pluginIds: [
      "code-review",
      "pr-review",
      "test-writer",
      "ship",
      "debugger",
      "bug-fix",
      "backend-architect",
      "engineering",
      "security-guidance",
      "commit-helper",
      "create-pr",
      "changelog-generator",
      "perf-optimizer",
      "audit-project",
      "documentation-generator",
      "feature-architect",
      "code-simplifier",
      "api-designer"
    ]
  },
  {
    id: "growth-pack",
    label: "GrowthPack",
    pluginIds: [
      "marketing",
      "sales",
      "customer-support",
      "product-management",
      "design",
      "seo-strategist",
      "ads-optimizer"
    ]
  },
  {
    id: "ops-pack",
    label: "OpsPack",
    pluginIds: [
      "human-resources",
      "legal",
      "operations",
      "finance",
      "productivity",
      "enterprise-search",
      "data-analyst",
      "wealth-management"
    ]
  },
  {
    id: "build-pack",
    label: "BuildPack",
    pluginIds: [
      "frontend-design",
      "artifacts-builder",
      "theme-factory",
      "canvas-design",
      "senior-frontend",
      "frontend-developer",
      "mcp-builder",
      "agent-sdk-dev",
      "connect-apps",
      "developer-growth",
      "skill-bus",
      "devops-engineer",
      "database-architect",
      "cloud-architect"
    ]
  },
  {
    id: "content-pack",
    label: "ContentPack",
    pluginIds: [
      "ad-copywriter",
      "blog-writer",
      "article-writer",
      "email-copywriter",
      "newsletter-writer",
      "landing-page-copy",
      "seo-writer",
      "script-writer",
      "press-release",
      "case-study-writer"
    ]
  },
  {
    id: "social-pack",
    label: "SocialPack",
    pluginIds: [
      "instagram-copy",
      "linkedin-copy",
      "twitter-copy",
      "tiktok-scripts",
      "youtube-copy",
      "content-calendar",
      "community-manager",
      "hashtag-strategist"
    ]
  },
  {
    id: "agency-pack",
    label: "AgencyPack",
    pluginIds: [
      "brief-interpreter",
      "campaign-planner",
      "brand-strategist",
      "client-report-writer",
      "creative-director",
      "pitch-deck-writer",
      "media-buyer",
      "brand-voice-keeper"
    ]
  },
  {
    id: "media-pack",
    label: "MediaPack",
    pluginIds: [
      "magazine-editor",
      "editorial-planner",
      "fact-checker",
      "headline-writer",
      "caption-writer",
      "layout-briefer",
      "subeditor",
      "interview-prep"
    ]
  },
  {
    id: "creator-pack",
    label: "CreatorPack",
    pluginIds: [
      "youtube-scripts",
      "podcast-show-notes",
      "video-hook-writer",
      "thumbnail-concept",
      "channel-strategy",
      "sponsorship-pitch",
      "merch-copy"
    ]
  },
  {
    id: "security-pack",
    label: "SecurityPack",
    pluginIds: [
      "security-auditor",
      "dependency-scanner",
      "secrets-detector",
      "compliance-checker",
      "penetration-tester",
      "threat-modeler"
    ]
  },
  {
    id: "data-pack",
    label: "DataPack",
    pluginIds: [
      "data-engineer",
      "ml-engineer",
      "vector-db-specialist",
      "data-pipeline-debugger",
      "analytics-engineer",
      "dataset-curator"
    ]
  },
  {
    id: "web-dev-pack",
    label: "WebDevPack",
    pluginIds: [
      "site-researcher",
      "design-director",
      "component-architect",
      "web-copywriter",
      "seo-strategist-web",
      "accessibility-auditor",
      "performance-auditor",
      "test-strategist"
    ]
  }
];
function registerListPacksTool(server2) {
  server2.registerTool(
    "modular9_list_packs",
    {
      description: "List plugin packs with their grouped plugins. Each pack is a themed collection of specialist plugins.",
      inputSchema: {},
      annotations: { readOnlyHint: true }
    },
    async () => {
      const result = await apiFetch("/api/plugins");
      if (result.isError) return result;
      try {
        const plugins = JSON.parse(result.content[0].text);
        const pluginMap = new Map(plugins.map((p) => [p.id, p]));
        const packs = PACK_METADATA.map((pack) => ({
          id: pack.id,
          label: pack.label,
          plugins: pack.pluginIds.map((pid) => pluginMap.get(pid)).filter(Boolean)
        }));
        return {
          content: [{ type: "text", text: JSON.stringify(packs, null, 2) }]
        };
      } catch {
        return result;
      }
    }
  );
}

// src/tools/list-plugins.ts
function registerListPluginsTool(server2) {
  server2.registerTool(
    "modular9_list_plugins",
    {
      description: "List all available plugins (flat list). Use modular9_list_packs for grouped view.",
      inputSchema: {},
      annotations: { readOnlyHint: true }
    },
    async () => apiFetch("/api/plugins")
  );
}

// src/tools/list-knowledge-bases.ts
function registerListKnowledgeBasesTool(server2) {
  server2.registerTool(
    "modular9_list_knowledge_bases",
    {
      description: "List all knowledge bases owned by the caller, with documentCount and chunkCount per row.",
      inputSchema: {},
      annotations: { readOnlyHint: true }
    },
    async () => apiFetch("/api/knowledge-bases")
  );
}

// src/tools/get-knowledge-base.ts
import { z as z5 } from "zod";
function registerGetKnowledgeBaseTool(server2) {
  server2.registerTool(
    "modular9_get_knowledge_base",
    {
      description: "Get a knowledge base by ID, including its document list ordered by createdAt DESC.",
      inputSchema: {
        id: z5.string().uuid().describe("The knowledge base UUID")
      },
      annotations: { readOnlyHint: true }
    },
    async ({ id }) => apiFetch(`/api/knowledge-bases/${id}`)
  );
}

// src/tools/index.ts
function registerAllTools(server2) {
  registerListWorkflowsTool(server2);
  registerGetWorkflowTool(server2);
  registerRunWorkflowTool(server2);
  registerGetExecutionStatusTool(server2);
  registerListTemplatesTool(server2);
  registerLoadTemplateTool(server2);
  registerListPacksTool(server2);
  registerListPluginsTool(server2);
  registerListKnowledgeBasesTool(server2);
  registerGetKnowledgeBaseTool(server2);
}

// src/server.ts
var __filename = fileURLToPath(import.meta.url);
var __dirname = dirname(__filename);
var pkg = JSON.parse(
  readFileSync(join(__dirname, "../package.json"), "utf8")
);
function createServer() {
  const server2 = new McpServer({
    name: "modular9",
    version: pkg.version
  });
  server2.setToolRequestHandlers();
  registerAllTools(server2);
  return server2;
}

// src/transport/stdio.ts
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
async function startStdio(server2) {
  const transport = new StdioServerTransport();
  await server2.connect(transport);
}

// src/transport/http.ts
import { createServer as createHttpServer } from "http";
import { randomUUID } from "crypto";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
async function startHttp(server2, port2) {
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: () => randomUUID()
  });
  await server2.connect(transport);
  const httpServer = createHttpServer((req, res) => {
    transport.handleRequest(req, res).catch((err) => {
      process.stderr.write(`HTTP handler error: ${String(err)}
`);
    });
  });
  httpServer.listen(port2, () => {
    process.stderr.write(`@modular9/mcp listening on http://localhost:${port2}
`);
  });
}

// src/index.ts
var useHttp = process.argv.includes("--http");
var portIdx = process.argv.indexOf("--port");
var port = portIdx !== -1 ? parseInt(process.argv[portIdx + 1], 10) : 3001;
process.on("SIGINT", () => process.exit(0));
process.on("SIGTERM", () => process.exit(0));
process.on("unhandledRejection", (reason) => {
  process.stderr.write(`Unhandled rejection: ${String(reason)}
`);
  process.exit(1);
});
process.stdin.on("close", () => process.exit(0));
var server = createServer();
if (useHttp) {
  await startHttp(server, port);
} else {
  await startStdio(server);
}
