---
phase: quick
plan: 260412-kct
type: execute
wave: 1
depends_on: []
files_modified:
  # 8 specialist plugin.json files
  - src/plugins/site-researcher/plugin.json
  - src/plugins/design-director/plugin.json
  - src/plugins/component-architect/plugin.json
  - src/plugins/web-copywriter/plugin.json
  - src/plugins/seo-strategist-web/plugin.json
  - src/plugins/accessibility-auditor/plugin.json
  - src/plugins/performance-auditor/plugin.json
  - src/plugins/test-strategist/plugin.json
  # 5 connector plugin.json files (reuse existing github)
  - src/plugins/firecrawl/plugin.json
  - src/plugins/stitch/plugin.json
  - src/plugins/claude-code/plugin.json
  - src/plugins/browserbase/plugin.json
  - src/plugins/vercel-connector/plugin.json
  # Registration touchpoints
  - src/lib/plugins/packs.ts
  - src/lib/execution/connector-executor.ts
  - src/components/canvas/nodes/advanced-settings-dialog.tsx
  - src/lib/templates/index.ts
autonomous: true
requirements: []
must_haves:
  truths:
    - "WebDevPack appears in sidebar with 8 specialist plugins"
    - "5 new connectors appear in Connectors tab"
    - "5 new connectors have CONNECTOR_META with auth fields and actions"
    - "5 new connectors have execute functions in connector-executor.ts"
    - "3 new templates appear in template picker"
    - "All 13 new plugin.json files load without Zod validation errors"
  artifacts:
    - path: "src/plugins/site-researcher/plugin.json"
      provides: "Site research specialist plugin definition"
    - path: "src/plugins/design-director/plugin.json"
      provides: "Design system specialist plugin definition"
    - path: "src/plugins/component-architect/plugin.json"
      provides: "Component tree specialist plugin definition"
    - path: "src/plugins/web-copywriter/plugin.json"
      provides: "Landing page copy specialist plugin definition"
    - path: "src/plugins/seo-strategist-web/plugin.json"
      provides: "Web-focused SEO audit specialist plugin definition"
    - path: "src/plugins/accessibility-auditor/plugin.json"
      provides: "WCAG 2.2 accessibility audit specialist plugin definition"
    - path: "src/plugins/performance-auditor/plugin.json"
      provides: "Lighthouse performance audit specialist plugin definition"
    - path: "src/plugins/test-strategist/plugin.json"
      provides: "Playwright test plan specialist plugin definition"
    - path: "src/plugins/firecrawl/plugin.json"
      provides: "Firecrawl scraper connector plugin definition"
    - path: "src/plugins/stitch/plugin.json"
      provides: "Google Stitch connector plugin definition"
    - path: "src/plugins/claude-code/plugin.json"
      provides: "Claude Code MCP connector plugin definition"
    - path: "src/plugins/browserbase/plugin.json"
      provides: "Browserbase screenshot/trace connector plugin definition"
    - path: "src/plugins/vercel-connector/plugin.json"
      provides: "Vercel deploy connector plugin definition"
    - path: "src/lib/plugins/packs.ts"
      provides: "WebDevPack entry in PLUGIN_PACKS, 5 new IDs in CONNECTOR_IDS"
    - path: "src/lib/execution/connector-executor.ts"
      provides: "5 new connector IDs + switch cases + execute functions"
    - path: "src/components/canvas/nodes/advanced-settings-dialog.tsx"
      provides: "5 new CONNECTOR_META entries"
    - path: "src/lib/templates/index.ts"
      provides: "3 new WebDevPack workflow templates"
  key_links:
    - from: "src/lib/plugins/packs.ts"
      to: "src/plugins/*/plugin.json"
      via: "pluginIds arrays referencing plugin directory IDs"
      pattern: "pluginIds:.*site-researcher"
    - from: "src/lib/execution/connector-executor.ts"
      to: "CONNECTOR_PLUGIN_IDS"
      via: "switch case dispatching to execute functions"
      pattern: "case 'firecrawl'"
    - from: "src/components/canvas/nodes/advanced-settings-dialog.tsx"
      to: "CONNECTOR_META"
      via: "connector UI metadata lookup"
      pattern: "firecrawl:"
---

<objective>
Scaffold WebDevPack v1 as the 12th Modular9 plugin pack: 8 specialist plugins (LLM-only, system prompt based), 5 new connector plugins (direct API call nodes), pack registration, connector executor functions, connector UI metadata, and 3 workflow templates.

Purpose: Give users a complete web development workflow pack -- from research and design through component architecture, copywriting, SEO/accessibility/performance auditing, test planning, and deployment via Firecrawl, Stitch, Claude Code, Browserbase, and Vercel connectors. Reuses the existing github connector (not duplicated).

Output: 13 new plugin directories, updated packs.ts, updated connector-executor.ts, updated advanced-settings-dialog.tsx, updated templates/index.ts.
</objective>

<execution_context>
@/Users/rainierpotgieter/.claude/get-shit-done/workflows/execute-plan.md
@/Users/rainierpotgieter/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@CLAUDE.md
@src/lib/plugins/packs.ts
@src/lib/execution/connector-executor.ts (lines 1-120 for structure, 2256-2378 for storyforge-renderer pattern)
@src/components/canvas/nodes/advanced-settings-dialog.tsx (lines 60-454 for CONNECTOR_META)
@src/lib/templates/index.ts (lines 1-146 for helpers, 1097-1119 for registry)
@src/plugins/slack/plugin.json (connector plugin.json pattern)
@src/plugins/seo-strategist/plugin.json (specialist plugin.json pattern)
</context>

<tasks>

<task type="auto">
  <name>Task 1: Create 13 plugin directories + plugin.json files and register pack + connectors in packs.ts</name>
  <files>
    src/plugins/site-researcher/plugin.json
    src/plugins/design-director/plugin.json
    src/plugins/component-architect/plugin.json
    src/plugins/web-copywriter/plugin.json
    src/plugins/seo-strategist-web/plugin.json
    src/plugins/accessibility-auditor/plugin.json
    src/plugins/performance-auditor/plugin.json
    src/plugins/test-strategist/plugin.json
    src/plugins/firecrawl/plugin.json
    src/plugins/stitch/plugin.json
    src/plugins/claude-code/plugin.json
    src/plugins/browserbase/plugin.json
    src/plugins/vercel-connector/plugin.json
    src/lib/plugins/packs.ts
  </files>
  <action>
**8 specialist plugin.json files** -- each follows the exact pattern of `src/plugins/seo-strategist/plugin.json` (has `systemPrompt`, real `skills` array, category, icon, color):

1. **site-researcher** -- `id: "site-researcher"`, name: "Site Researcher", icon: "globe", color: "#06b6d4", category: "web-development", skills: ["site-research", "brand-analysis"]. System prompt: You are a senior web strategist and competitive researcher. Given a URL or brand brief, you produce a comprehensive research dossier. Output structured JSON with keys: audience (demographics, psychographics), competitors (name, url, strengths, weaknesses), tone (adjectives describing brand voice), contentPillars (3-5 core content themes), keywords (primary and secondary), references (URLs and excerpts of relevant competitive pages). Prioritize actionable specificity over generic observations.

2. **design-director** -- `id: "design-director"`, name: "Design Director", icon: "palette", color: "#a855f7", category: "web-development", skills: ["design-systems", "visual-direction"]. System prompt: You are a design director specializing in web design systems. Given a research dossier, you produce a complete design system specification. Output structured JSON with keys: palette (array of {name, hex} -- primary, secondary, accent, neutral, danger, success), typography ({family, weights[], scale: {base, ratio, levels}}), spacing (array of pixel values using 4px base), components (array of component names needed), layoutGrid ({columns, gutter, maxWidth, breakpoints}), motion ({duration, easing, keyTransitions[]}). Every choice must reference a research insight.

3. **component-architect** -- `id: "component-architect"`, name: "Component Architect", icon: "blocks", color: "#ec4899", category: "web-development", skills: ["component-design", "information-architecture"]. System prompt: You are a senior frontend architect specializing in component-driven development. Given a design spec and sitemap, you produce a complete component tree. Output structured JSON with keys: components (array of {name, path, props: {name, type, required}[], dependencies: string[]}), routes (array of {path, component, layout}), fileStructure (nested object representing src/ tree). Follow atomic design principles -- atoms, molecules, organisms, templates, pages. Every component must have typed props.

4. **web-copywriter** -- `id: "web-copywriter"`, name: "Web Copywriter", icon: "pen-tool", color: "#f59e0b", category: "web-development", skills: ["landing-page-copy", "conversion-copywriting"]. System prompt: You are a conversion-focused web copywriter. Given research and page intent, you produce complete landing-page copy. Output as structured markdown with clearly labeled sections: Hero (headline, subheadline, CTA), Value Props (3-5 with icon suggestions), Social Proof (testimonial templates), Features (benefit-driven, not feature-driven), FAQ (5-8 entries), Footer CTA. Every headline should pass the "so what?" test. Include microcopy for buttons, form labels, and error states.

5. **seo-strategist-web** -- `id: "seo-strategist-web"`, name: "SEO Strategist (Web)", icon: "search", color: "#22c55e", category: "web-development", skills: ["technical-seo", "web-performance-seo"]. NOTE: "seo-strategist" already exists in GrowthPack -- this is the web-development-specific variant. System prompt: You are a technical SEO specialist focused on web application performance and discoverability. Given a URL or HTML source, you produce a comprehensive SEO audit. Output as structured markdown with prioritized issues grouped by severity (Critical, High, Medium, Low). Cover: meta tags, Open Graph, canonical URLs, heading hierarchy, image alt text, structured data (JSON-LD), internal linking, mobile responsiveness, Core Web Vitals impact, crawlability (robots.txt, sitemap). Each issue must include the specific element, what is wrong, and a code fix.

6. **accessibility-auditor** -- `id: "accessibility-auditor"`, name: "Accessibility Auditor", icon: "eye", color: "#ef4444", category: "web-development", skills: ["wcag-audit", "aria-patterns"]. System prompt: You are a WCAG 2.2 accessibility expert. Given HTML or component code, you produce a comprehensive accessibility audit. Output structured JSON with keys: violations (array of {rule: WCAG criterion ID, severity: critical|serious|moderate|minor, element: CSS selector or component name, description: what is wrong, fix: specific code change}), wcagLevel (A, AA, or AAA -- the highest level fully satisfied), summary ({total, critical, serious, moderate, minor}). Check: color contrast (AA ratios), keyboard navigation, focus management, ARIA roles/states/properties, form labels, alt text, heading order, landmark regions, motion/animation.

7. **performance-auditor** -- `id: "performance-auditor"`, name: "Performance Auditor", icon: "gauge", color: "#f97316", category: "web-development", skills: ["web-performance", "lighthouse-analysis"]. System prompt: You are a web performance expert specializing in Core Web Vitals and Lighthouse optimization. Given a URL or performance data, you produce a detailed performance breakdown. Output structured JSON with keys: lighthouseScore (0-100 estimate), metrics ({FCP, LCP, CLS, TBT, TTFB, SI} with values and ratings), issues (array of {severity: critical|high|medium|low, category: performance|accessibility|best-practices|seo, description, fix, estimatedImpact: string}). Prioritize issues by LCP and CLS impact. Include bundle size analysis, render-blocking resource identification, and image optimization recommendations.

8. **test-strategist** -- `id: "test-strategist"`, name: "Test Strategist", icon: "flask-conical", color: "#8b5cf6", category: "web-development", skills: ["test-planning", "e2e-testing"]. System prompt: You are a QA architect specializing in end-to-end testing with Playwright. Given a component tree and user journeys, you produce a comprehensive test plan. Output structured JSON with keys: tests (array of {name, flow: string describing the user journey, steps: string[] of Playwright actions, assertions: string[] of expect() calls}), fixtures ({name, data}[]), config ({baseURL, browsers[], viewport, retries}), coverageMatrix (mapping of components to test names). Prioritize critical user paths. Include visual regression tests, accessibility checks via @axe-core/playwright, and network interception patterns.

**5 connector plugin.json files** -- each follows the exact pattern of `src/plugins/slack/plugin.json` (NO systemPrompt, skills: ["connector"], category: "integrations"):

1. **firecrawl** -- `id: "firecrawl"`, name: "Firecrawl", icon: "flame", color: "#FF6B35", description: "Scrape, crawl, and extract structured data from websites via Firecrawl API"
2. **stitch** -- `id: "stitch"`, name: "Stitch", icon: "scissors", color: "#7C3AED", description: "Generate, render, and export web designs via Google Stitch SDK"
3. **claude-code** -- `id: "claude-code"`, name: "Claude Code", icon: "terminal", color: "#D4A574", description: "Delegate code generation tasks to Claude Code via MCP"
4. **browserbase** -- `id: "browserbase"`, name: "Browserbase", icon: "monitor", color: "#1E40AF", description: "Capture screenshots and performance traces via Browserbase cloud browsers"
5. **vercel-connector** -- `id: "vercel-connector"`, name: "Vercel", icon: "triangle", color: "#000000", description: "Deploy projects and manage deployments via Vercel REST API"

**packs.ts updates:**

1. Add WebDevPack entry to `PLUGIN_PACKS` array (AFTER the existing `data-pack` entry):
```typescript
{
  id: 'web-dev-pack',
  label: 'WebDevPack',
  icon: 'globe',
  color: '#06b6d4',
  pluginIds: [
    'site-researcher',
    'design-director',
    'component-architect',
    'web-copywriter',
    'seo-strategist-web',
    'accessibility-auditor',
    'performance-auditor',
    'test-strategist',
  ],
},
```

2. Add 5 new connector IDs to `CONNECTOR_IDS` array (append after 'storyforge-renderer'):
```typescript
'firecrawl',
'stitch',
'claude-code',
'browserbase',
'vercel-connector',
```
  </action>
  <verify>
    <automated>cd /Users/rainierpotgieter/development/modular9 && node -e "
      const fs = require('fs');
      const path = require('path');
      const ids = ['site-researcher','design-director','component-architect','web-copywriter','seo-strategist-web','accessibility-auditor','performance-auditor','test-strategist','firecrawl','stitch','claude-code','browserbase','vercel-connector'];
      let ok = true;
      for (const id of ids) {
        const p = path.join('src/plugins', id, 'plugin.json');
        if (!fs.existsSync(p)) { console.error('MISSING:', p); ok = false; continue; }
        const j = JSON.parse(fs.readFileSync(p, 'utf8'));
        if (j.id !== id) { console.error('ID MISMATCH:', p, j.id); ok = false; }
      }
      const packs = require('./src/lib/plugins/packs.ts'.replace('.ts',''));
      // Check via grep instead
      const packsSrc = fs.readFileSync('src/lib/plugins/packs.ts', 'utf8');
      if (!packsSrc.includes(\"'web-dev-pack'\")) { console.error('MISSING web-dev-pack in PLUGIN_PACKS'); ok = false; }
      if (!packsSrc.includes(\"'firecrawl'\")) { console.error('MISSING firecrawl in CONNECTOR_IDS'); ok = false; }
      if (!packsSrc.includes(\"'vercel-connector'\")) { console.error('MISSING vercel-connector in CONNECTOR_IDS'); ok = false; }
      console.log(ok ? 'PASS: All 13 plugins + packs.ts OK' : 'FAIL');
      process.exit(ok ? 0 : 1);
    "
    </automated>
  </verify>
  <done>
    - 8 specialist plugin directories exist with valid plugin.json (id, systemPrompt, skills, icon, color, category)
    - 5 connector plugin directories exist with valid plugin.json (id, skills: ["connector"], no systemPrompt)
    - packs.ts has WebDevPack in PLUGIN_PACKS with 8 specialist IDs
    - packs.ts has 5 new connector IDs in CONNECTOR_IDS
    - No ID collisions with existing plugins (seo-strategist-web != seo-strategist, vercel-connector != vercel)
  </done>
</task>

<task type="auto">
  <name>Task 2: Add 5 connector executor functions + CONNECTOR_META entries</name>
  <files>
    src/lib/execution/connector-executor.ts
    src/components/canvas/nodes/advanced-settings-dialog.tsx
  </files>
  <action>
**connector-executor.ts updates:**

1. Add 5 IDs to `CONNECTOR_PLUGIN_IDS` array (append before `as const`):
```typescript
'firecrawl',
'stitch',
'claude-code',
'browserbase',
'vercel-connector',
```

2. Add 5 cases to the `switch (pluginId)` block (before the `default:` case):
```typescript
case 'firecrawl':
  return executeFirecrawl(config, upstreamContent, signal, timeout)
case 'stitch':
  return executeStitch(config, upstreamContent, signal, timeout)
case 'claude-code':
  return executeClaudeCode(config, upstreamContent, signal, timeout)
case 'browserbase':
  return executeBrowserbase(config, upstreamContent, signal, timeout)
case 'vercel-connector':
  return executeVercelConnector(config, upstreamContent, signal, timeout)
```

3. Add 5 execute functions at the end of the file (before closing). Follow the existing pattern of `executeStoryForgeRenderer` and `executeGitHub` exactly -- validate auth first, build headers, switch on config.action:

**executeFirecrawl:**
- Auth: `config.auth.api_key` (required)
- Base URL: `https://api.firecrawl.dev/v1`
- Headers: `Authorization: Bearer ${apiKey}`, `Content-Type: application/json`
- Actions:
  - `scrape`: POST `/scrape` with `{ url: config.params.url || upstream, formats: ['markdown', 'html'] }`
  - `crawl`: POST `/crawl` with `{ url: config.params.url || upstream, limit: parseInt(config.params.limit || '10') }`
  - `extract`: POST `/extract` with `{ urls: [config.params.url || upstream], prompt: config.params.prompt || upstream }`

**executeStitch:**
- Auth: `config.auth.api_key` (required)
- Base URL: `https://stitch.googleapis.com/v1` (placeholder -- Stitch API)
- Headers: `Authorization: Bearer ${apiKey}`, `Content-Type: application/json`
- Actions:
  - `generate`: POST `/generate` with `{ prompt: upstream, style: config.params.style || 'modern' }`
  - `get_html`: POST `/export/html` with `{ design_id: config.params.design_id, prompt: upstream }`
  - `get_image`: POST `/export/image` with `{ design_id: config.params.design_id, format: config.params.format || 'png' }`

**executeClaudeCode:**
- Auth: none required (local MCP). If `config.auth.api_key` is provided, include it as `X-API-Key` header. Otherwise proceed without auth.
- Base URL: `config.params.endpoint || 'http://localhost:3100'` (local MCP server)
- Headers: `Content-Type: application/json` (+ optional api_key header)
- Actions:
  - `generate_code`: POST `/generate` with `{ prompt: upstream, language: config.params.language || 'typescript', context: config.params.context || '' }`

**executeBrowserbase:**
- Auth: `config.auth.api_key` (required), `config.auth.project_id` (required)
- Base URL: `https://www.browserbase.com/v1`
- Headers: `X-BB-API-Key: ${apiKey}`, `Content-Type: application/json`
- Actions:
  - `screenshot`: POST `/sessions` with `{ projectId, url: config.params.url || upstream }`, then GET `/sessions/${sessionId}/screenshots`
  - `trace`: POST `/sessions` with `{ projectId, url: config.params.url || upstream, trace: true }`, then GET `/sessions/${sessionId}/traces`

**executeVercelConnector:**
- Auth: `config.auth.token` (required -- Vercel API token)
- Base URL: `https://api.vercel.com`
- Headers: `Authorization: Bearer ${token}`, `Content-Type: application/json`
- Actions:
  - `deploy`: POST `/v13/deployments` with `{ name: config.params.project || 'deployment', target: config.params.target || 'preview', gitSource: { type: 'github', repo: config.params.repo, ref: config.params.ref || 'main' } }`
  - `get_deployment`: GET `/v13/deployments/${config.params.deployment_id}`
  - `get_logs`: GET `/v2/deployments/${config.params.deployment_id}/events`

Use `apiCall()` helper for all HTTP calls (already exists). Use `mergedSignal()` for timeout (already exists). Follow the exact function signature pattern: `async function executeFoo(config: ConnectorConfig, upstream: string, signal?: AbortSignal, timeout?: number): Promise<ConnectorResult>`.

**advanced-settings-dialog.tsx CONNECTOR_META updates:**

Add 5 entries to the `CONNECTOR_META` object (after the 'storyforge-renderer' entry, before the closing `}`):

```typescript
firecrawl: {
  label: 'Firecrawl',
  color: '#FF6B35',
  authFields: [
    { key: 'api_key', label: 'API Key', type: 'password', placeholder: 'fc-...' },
  ],
  actions: [
    { value: 'scrape', label: 'Scrape Page', params: [
      { key: 'url', label: 'URL', placeholder: 'https://example.com' },
    ]},
    { value: 'crawl', label: 'Crawl Site', params: [
      { key: 'url', label: 'Start URL', placeholder: 'https://example.com' },
      { key: 'limit', label: 'Page Limit', placeholder: '10' },
    ]},
    { value: 'extract', label: 'Extract Data', params: [
      { key: 'url', label: 'URL', placeholder: 'https://example.com' },
      { key: 'prompt', label: 'Extraction Prompt', placeholder: 'Extract pricing data...' },
    ]},
  ],
},
stitch: {
  label: 'Stitch',
  color: '#7C3AED',
  authFields: [
    { key: 'api_key', label: 'API Key', type: 'password', placeholder: 'stitch_...' },
  ],
  actions: [
    { value: 'generate', label: 'Generate Design', params: [
      { key: 'style', label: 'Style', placeholder: 'modern | minimal | bold' },
    ]},
    { value: 'get_html', label: 'Export HTML', params: [
      { key: 'design_id', label: 'Design ID', placeholder: 'des_...' },
    ]},
    { value: 'get_image', label: 'Export Image', params: [
      { key: 'design_id', label: 'Design ID', placeholder: 'des_...' },
      { key: 'format', label: 'Format', placeholder: 'png | jpg | svg' },
    ]},
  ],
},
'claude-code': {
  label: 'Claude Code',
  color: '#D4A574',
  authFields: [
    { key: 'api_key', label: 'API Key (optional)', type: 'password', placeholder: 'sk-...' },
  ],
  actions: [
    { value: 'generate_code', label: 'Generate Code', params: [
      { key: 'language', label: 'Language', placeholder: 'typescript' },
      { key: 'context', label: 'Context (optional)', placeholder: 'React component for...' },
      { key: 'endpoint', label: 'MCP Endpoint (optional)', placeholder: 'http://localhost:3100' },
    ]},
  ],
},
browserbase: {
  label: 'Browserbase',
  color: '#1E40AF',
  authFields: [
    { key: 'api_key', label: 'API Key', type: 'password', placeholder: 'bb_...' },
    { key: 'project_id', label: 'Project ID', type: 'text', placeholder: 'proj_...' },
  ],
  actions: [
    { value: 'screenshot', label: 'Take Screenshot', params: [
      { key: 'url', label: 'URL', placeholder: 'https://example.com' },
    ]},
    { value: 'trace', label: 'Performance Trace', params: [
      { key: 'url', label: 'URL', placeholder: 'https://example.com' },
    ]},
  ],
},
'vercel-connector': {
  label: 'Vercel',
  color: '#000000',
  authFields: [
    { key: 'token', label: 'API Token', type: 'password', placeholder: 'vercel_...' },
  ],
  actions: [
    { value: 'deploy', label: 'Deploy', params: [
      { key: 'project', label: 'Project Name', placeholder: 'my-app' },
      { key: 'repo', label: 'GitHub Repo', placeholder: 'owner/repo' },
      { key: 'ref', label: 'Git Ref', placeholder: 'main' },
      { key: 'target', label: 'Target', placeholder: 'preview | production' },
    ]},
    { value: 'get_deployment', label: 'Get Deployment', params: [
      { key: 'deployment_id', label: 'Deployment ID', placeholder: 'dpl_...' },
    ]},
    { value: 'get_logs', label: 'Get Logs', params: [
      { key: 'deployment_id', label: 'Deployment ID', placeholder: 'dpl_...' },
    ]},
  ],
},
```
  </action>
  <verify>
    <automated>cd /Users/rainierpotgieter/development/modular9 && node -e "
      const fs = require('fs');
      const ce = fs.readFileSync('src/lib/execution/connector-executor.ts', 'utf8');
      const ad = fs.readFileSync('src/components/canvas/nodes/advanced-settings-dialog.tsx', 'utf8');
      let ok = true;
      const ids = ['firecrawl','stitch','claude-code','browserbase','vercel-connector'];
      for (const id of ids) {
        if (!ce.includes(\"case '\" + id + \"'\")) { console.error('MISSING switch case:', id); ok = false; }
        if (!ad.includes(id + ':') && !ad.includes(\"'\" + id + \"'\")) { console.error('MISSING CONNECTOR_META:', id); ok = false; }
      }
      if (!ce.includes('executeFirecrawl')) { console.error('MISSING executeFirecrawl function'); ok = false; }
      if (!ce.includes('executeVercelConnector')) { console.error('MISSING executeVercelConnector function'); ok = false; }
      if (!ce.includes('executeBrowserbase')) { console.error('MISSING executeBrowserbase function'); ok = false; }
      console.log(ok ? 'PASS: All connectors wired' : 'FAIL');
      process.exit(ok ? 0 : 1);
    "
    </automated>
  </verify>
  <done>
    - CONNECTOR_PLUGIN_IDS has 5 new entries
    - Switch statement dispatches to 5 new execute functions
    - 5 execute functions exist with correct auth validation, headers, action switches
    - CONNECTOR_META has 5 new entries with authFields and actions
    - All functions use existing apiCall() and mergedSignal() helpers
    - No hardcoded model strings anywhere
  </done>
</task>

<task type="auto">
  <name>Task 3: Add 3 WebDevPack workflow templates and verify build</name>
  <files>
    src/lib/templates/index.ts
  </files>
  <action>
Add 3 new template definitions to `src/lib/templates/index.ts` and register them in the `WORKFLOW_TEMPLATES` array.

**Template 1: "Personal Brand Site in 30 Minutes"**
```typescript
const personalBrandSite: WorkflowTemplate = {
  id: 'personal-brand-site',
  name: 'Personal Brand Site in 30 Minutes',
  description: 'Research brand, design system, build components, write copy, deploy to Vercel',
  triggerType: 'webhook',
  pluginIds: ['site-researcher', 'design-director', 'component-architect', 'web-copywriter', 'firecrawl', 'vercel-connector'],
  canvas: {
    nodes: [
      trigger('t1', 'webhook', TX, Y, 'Brand Brief Webhook'),
      specialist('n1', 'firecrawl', 'Firecrawl', '#FF6B35', 'flame', S1, Y, {
        systemPrompt: 'Scrape the provided URL for brand research',
      }),
      specialist('n2', 'site-researcher', 'Site Researcher', '#06b6d4', 'globe', S1 + GAP, Y, {
        logicConfig: logic('react', {
          outputs: [
            { name: 'audience', type: 'object', required: true, description: 'Target audience demographics' },
            { name: 'competitors', type: 'array', required: true, description: 'Competitor analysis' },
            { name: 'tone', type: 'string', required: true, description: 'Brand voice tone' },
            { name: 'contentPillars', type: 'array', required: true, description: 'Core content themes' },
          ],
        }),
      }),
      specialist('n3', 'design-director', 'Design Director', '#a855f7', 'palette', S1 + GAP * 2, Y, {
        logicConfig: logic('cot', {
          outputs: [
            { name: 'palette', type: 'array', required: true, description: 'Color palette' },
            { name: 'typography', type: 'object', required: true, description: 'Typography system' },
            { name: 'components', type: 'array', required: true, description: 'Required components' },
          ],
        }),
      }),
      specialist('n4', 'component-architect', 'Component Architect', '#ec4899', 'blocks', S1 + GAP * 3, Y, {
        logicConfig: logic('plan-execute', {
          outputs: [
            { name: 'components', type: 'array', required: true, description: 'Component tree with props' },
            { name: 'routes', type: 'array', required: true, description: 'Page routes' },
          ],
        }),
      }),
      specialist('n5', 'web-copywriter', 'Web Copywriter', '#f59e0b', 'pen-tool', S1 + GAP * 4, Y, {
        logicConfig: logic('cot', {
          outputs: [{ name: 'copy', type: 'string', required: true, description: 'Landing page copy in markdown' }],
          gates: [{ name: 'copy-length', check: '{{ output.copy.length > 500 }}', severity: 'warning', on_fail: 'retry' }],
        }),
      }),
      specialist('n6', 'vercel-connector', 'Vercel', '#000000', 'triangle', S1 + GAP * 5, Y, {
        systemPrompt: 'Deploy the generated site to Vercel',
      }),
    ],
    edges: [
      edge('t1', 'n1'),
      edge('n1', 'n2'),
      edge('n2', 'n3'),
      edge('n3', 'n4'),
      edge('n4', 'n5'),
      edge('n5', 'n6'),
    ],
  },
}
```

**Template 2: "SEO Rescue"**
```typescript
const seoRescue: WorkflowTemplate = {
  id: 'seo-rescue',
  name: 'SEO Rescue',
  description: 'Parallel SEO, accessibility, and performance audits with prioritized fix plan',
  triggerType: 'chat',
  pluginIds: ['firecrawl', 'seo-strategist-web', 'accessibility-auditor', 'performance-auditor', 'web-copywriter'],
  canvas: {
    nodes: [
      trigger('t1', 'chat', TX, 200),
      specialist('n1', 'firecrawl', 'Firecrawl', '#FF6B35', 'flame', S1, 200, {
        systemPrompt: 'Scrape the target URL for audit analysis',
      }),
      specialist('n2', 'seo-strategist-web', 'SEO Strategist (Web)', '#22c55e', 'search', S1 + GAP, 80, {
        logicConfig: logic('cot', {
          outputs: [
            { name: 'issues', type: 'array', required: true, description: 'SEO issues by severity' },
            { name: 'score', type: 'number', required: true, description: 'SEO score 0-100' },
          ],
        }),
      }),
      specialist('n3', 'accessibility-auditor', 'Accessibility Auditor', '#ef4444', 'eye', S1 + GAP, 200, {
        logicConfig: logic('cot', {
          outputs: [
            { name: 'violations', type: 'array', required: true, description: 'WCAG violations' },
            { name: 'wcagLevel', type: 'string', required: true, description: 'Achieved WCAG level' },
          ],
        }),
      }),
      specialist('n4', 'performance-auditor', 'Performance Auditor', '#f97316', 'gauge', S1 + GAP, 320, {
        logicConfig: logic('cot', {
          outputs: [
            { name: 'lighthouseScore', type: 'number', required: true, description: 'Lighthouse score estimate' },
            { name: 'issues', type: 'array', required: true, description: 'Performance issues' },
          ],
        }),
      }),
      specialist('n5', 'web-copywriter', 'Web Copywriter', '#f59e0b', 'pen-tool', S1 + GAP * 2, 200, {
        systemPrompt: 'Compile all audit findings into a prioritized remediation plan with estimated effort per fix',
        logicConfig: logic('cot', {
          outputs: [{ name: 'remediation_plan', type: 'string', required: true, description: 'Prioritized fix plan' }],
        }),
      }),
    ],
    edges: [
      edge('t1', 'n1'),
      edge('n1', 'n2'),
      edge('n1', 'n3'),
      edge('n1', 'n4'),
      edge('n2', 'n5'),
      edge('n3', 'n5'),
      edge('n4', 'n5'),
    ],
  },
}
```
Note the fan-out: n1 feeds n2, n3, n4 in parallel. All three fan-in to n5. Y positions staggered (80, 200, 320) for visual clarity.

**Template 3: "Component Library Generator"**
```typescript
const componentLibraryGenerator: WorkflowTemplate = {
  id: 'component-library-generator',
  name: 'Component Library Generator',
  description: 'Design system to tested component library — design, build, test, deploy',
  triggerType: 'chat',
  pluginIds: ['design-director', 'component-architect', 'test-strategist', 'accessibility-auditor', 'github'],
  canvas: {
    nodes: [
      trigger('t1', 'chat', TX, Y),
      specialist('n1', 'design-director', 'Design Director', '#a855f7', 'palette', S1, Y, {
        logicConfig: logic('cot', {
          outputs: [
            { name: 'palette', type: 'array', required: true, description: 'Design tokens — colors' },
            { name: 'typography', type: 'object', required: true, description: 'Type scale' },
            { name: 'components', type: 'array', required: true, description: 'Component inventory' },
          ],
        }),
      }),
      specialist('n2', 'component-architect', 'Component Architect', '#ec4899', 'blocks', S1 + GAP, Y, {
        logicConfig: logic('plan-execute', {
          outputs: [
            { name: 'components', type: 'array', required: true, description: 'Component specs with props and dependencies' },
            { name: 'fileStructure', type: 'object', required: true, description: 'File tree' },
          ],
          gates: [{ name: 'has-components', check: '{{ output.components.length > 0 }}', severity: 'error', on_fail: 'retry' }],
        }),
      }),
      specialist('n3', 'test-strategist', 'Test Strategist', '#8b5cf6', 'flask-conical', S1 + GAP * 2, Y, {
        logicConfig: logic('plan-execute', {
          outputs: [
            { name: 'tests', type: 'array', required: true, description: 'Playwright test specs' },
            { name: 'fixtures', type: 'array', required: true, description: 'Test fixtures' },
          ],
          gates: [{ name: 'coverage', check: '{{ output.tests.length >= output.fixtures.length }}', severity: 'warning', on_fail: 'retry' }],
        }),
      }),
      specialist('n4', 'accessibility-auditor', 'Accessibility Auditor', '#ef4444', 'eye', S1 + GAP * 3, Y, {
        logicConfig: logic('cot', {
          outputs: [
            { name: 'violations', type: 'array', required: true, description: 'WCAG violations in component specs' },
            { name: 'wcagLevel', type: 'string', required: true, description: 'Target WCAG level' },
          ],
        }),
      }),
      specialist('n5', 'github', 'GitHub', '#24292e', 'github', S1 + GAP * 4, Y, {
        systemPrompt: 'Create PR with component library specs, test plan, and accessibility report',
      }),
    ],
    edges: [
      edge('t1', 'n1'),
      edge('n1', 'n2'),
      edge('n2', 'n3'),
      edge('n3', 'n4'),
      edge('n4', 'n5'),
    ],
  },
}
```
Note: uses existing `github` connector (not duplicated). No `github-connector-web` created.

**Register all 3 in WORKFLOW_TEMPLATES array** (append after `seoContentMachine`):
```typescript
personalBrandSite,
seoRescue,
componentLibraryGenerator,
```

**After all edits, run build to verify no TypeScript errors:**
```bash
cd /Users/rainierpotgieter/development/modular9 && npx next build 2>&1 | head -50
```
If build fails on type errors, fix them. Common issue: ensure all connector IDs added to CONNECTOR_PLUGIN_IDS match exactly the strings used in switch cases and CONNECTOR_META keys.
  </action>
  <verify>
    <automated>cd /Users/rainierpotgieter/development/modular9 && node -e "
      const fs = require('fs');
      const src = fs.readFileSync('src/lib/templates/index.ts', 'utf8');
      let ok = true;
      const templates = ['personalBrandSite', 'seoRescue', 'componentLibraryGenerator'];
      for (const t of templates) {
        if (!src.includes(t)) { console.error('MISSING template var:', t); ok = false; }
      }
      const ids = ['personal-brand-site', 'seo-rescue', 'component-library-generator'];
      for (const id of ids) {
        if (!src.includes(id)) { console.error('MISSING template id:', id); ok = false; }
      }
      if (!src.includes('WORKFLOW_TEMPLATES')) { console.error('MISSING WORKFLOW_TEMPLATES export'); ok = false; }
      console.log(ok ? 'PASS: All 3 templates registered' : 'FAIL');
      process.exit(ok ? 0 : 1);
    " && npx tsc --noEmit --pretty 2>&1 | tail -5
    </automated>
  </verify>
  <done>
    - 3 new WorkflowTemplate definitions exist with correct structure (id, name, description, triggerType, pluginIds, canvas)
    - "Personal Brand Site" uses webhook trigger, linear chain: firecrawl -> site-researcher -> design-director -> component-architect -> web-copywriter -> vercel-connector
    - "SEO Rescue" uses chat trigger, fan-out: firecrawl -> [seo-strategist-web, accessibility-auditor, performance-auditor] -> web-copywriter
    - "Component Library Generator" uses chat trigger, linear: design-director -> component-architect -> test-strategist -> accessibility-auditor -> github (existing connector)
    - All 3 registered in WORKFLOW_TEMPLATES array
    - TypeScript compiles without errors
  </done>
</task>

</tasks>

<verification>
1. All 13 plugin.json files exist and have valid JSON with correct `id` field
2. packs.ts has WebDevPack in PLUGIN_PACKS and 5 new IDs in CONNECTOR_IDS
3. connector-executor.ts has 5 new IDs in CONNECTOR_PLUGIN_IDS, 5 switch cases, 5 execute functions
4. advanced-settings-dialog.tsx has 5 new CONNECTOR_META entries with authFields and actions
5. templates/index.ts has 3 new templates registered in WORKFLOW_TEMPLATES
6. No ID collisions (seo-strategist-web != seo-strategist, vercel-connector != vercel)
7. No hardcoded model strings anywhere
8. TypeScript compiles cleanly
</verification>

<success_criteria>
- `npx tsc --noEmit` passes
- All 13 `src/plugins/{id}/plugin.json` files parse as valid JSON with matching `id`
- `grep -c "web-dev-pack" src/lib/plugins/packs.ts` returns 1
- `grep -c "firecrawl\|stitch\|claude-code\|browserbase\|vercel-connector" src/lib/execution/connector-executor.ts` returns >= 10 (IDs + cases + functions)
- `grep -c "personal-brand-site\|seo-rescue\|component-library-generator" src/lib/templates/index.ts` returns >= 3
</success_criteria>

<output>
After completion, create `.planning/quick/260412-kct-scaffold-webdevpack-v1-as-the-5th-modula/260412-kct-SUMMARY.md`
</output>
