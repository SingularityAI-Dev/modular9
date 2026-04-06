---
quick_task: 3
plans: 3
type: execute
---

# Plan 1 of 3: Documentation Infrastructure and Components

<objective>
Build the complete docs system: install deps, create the lib/docs utility layer, docs layout with three-column structure, MDX rendering pipeline with shiki syntax highlighting, all UI components (header, sidebar nav, TOC with scroll tracking, Callout, CodeBlock, prev/next footer, Cmd+K search dialog), and the dynamic catch-all page route.

Purpose: Establishes the entire docs rendering infrastructure so content pages (Plan 2) render immediately.
Output: Working `/docs` route with layout, components, and placeholder content.
</objective>

<context>
@src/app/globals.css (OKLCH dark theme tokens)
@src/app/layout.tsx (root layout with ThemeProvider)
@src/components/ui/dialog.tsx (shadcn dialog for search)
@src/components/ui/input.tsx (shadcn input for search)
@next.config.ts (current Next.js config)
@package.json (current dependencies)
</context>

<tasks>

<task type="auto">
  <name>Task 1: Install dependencies, create docs utility lib, navigation metadata, and MDX components</name>
  <files>
    package.json
    src/lib/docs.ts
    src/lib/docs-meta.json
    src/components/docs/callout.tsx
    src/components/docs/code-block.tsx
    src/components/docs/mdx-components.tsx
  </files>
  <action>
1. Install dependencies:
   ```
   npm install next-mdx-remote shiki
   ```
   (next-mdx-remote for RSC MDX rendering, shiki for syntax highlighting)

2. Create `src/lib/docs.ts` — the docs utility layer:
   - `getDocBySlug(slug: string[])` — reads MDX file from `src/content/docs/` based on slug array, returns `{ content, frontmatter, slug }`
   - `getAllDocs()` — reads all MDX files recursively, returns metadata array
   - `getTableOfContents(content: string)` — regex-extracts `##` and `###` headings, returns `{ id, title, level }[]`
   - Uses Node.js `fs` and `path` (server-only)
   - Content directory: `src/content/docs/`
   - Frontmatter parsing: use simple regex for `---` delimited YAML (title, description, order fields) — do NOT add gray-matter dep, keep it lightweight with a manual parser

3. Create `src/lib/docs-meta.json` — navigation structure:
   ```json
   {
     "nav": [
       {
         "title": "Getting Started",
         "items": [
           { "title": "Introduction", "slug": "introduction" },
           { "title": "Quick Start", "slug": "quick-start" },
           { "title": "Installation", "slug": "installation" }
         ]
       },
       {
         "title": "Core Concepts",
         "items": [
           { "title": "Canvas & Nodes", "slug": "concepts/canvas-and-nodes" },
           { "title": "Plugins", "slug": "concepts/plugins" },
           { "title": "Connectors", "slug": "concepts/connectors" },
           { "title": "Execution Engine", "slug": "concepts/execution-engine" }
         ]
       },
       {
         "title": "Guides",
         "items": [
           { "title": "Building Workflows", "slug": "guides/building-workflows" },
           { "title": "Creating Plugins", "slug": "guides/creating-plugins" },
           { "title": "LLM Configuration", "slug": "guides/llm-configuration" },
           { "title": "Templates", "slug": "guides/templates" }
         ]
       }
     ]
   }
   ```

4. Create `src/components/docs/callout.tsx`:
   - Props: `type: 'info' | 'warning' | 'tip' | 'danger'`, `title?: string`, `children`
   - Styled box with left border accent color per type, icon per type (Info, AlertTriangle, Lightbulb, XCircle from lucide-react)
   - Uses OKLCH theme tokens: bg-card, border colors matching type
   - info: blue accent `oklch(0.6 0.15 250)`, warning: amber `oklch(0.7 0.15 80)`, tip: green `oklch(0.6 0.15 150)`, danger: red `oklch(0.6 0.2 25)`

5. Create `src/components/docs/code-block.tsx`:
   - Server component that uses shiki `codeToHtml()` with `theme: 'vitesse-dark'`
   - Props: `code: string`, `language: string`, `filename?: string`
   - Renders filename tab header if provided, then highlighted HTML
   - Wrap in `rounded-lg border border-border bg-[oklch(0.12_0_0)] overflow-x-auto` container
   - Add a copy button (client island) that copies code to clipboard

6. Create `src/components/docs/mdx-components.tsx`:
   - Export `useMDXComponents()` function returning component overrides
   - `h1`: `text-3xl font-bold tracking-tight mt-2` with auto `id` from text
   - `h2`: `text-2xl font-semibold tracking-tight mt-10 mb-4 border-b border-border pb-2` with auto `id`
   - `h3`: `text-xl font-semibold mt-8 mb-3` with auto `id`
   - `p`: `leading-7 mt-4 text-muted-foreground`
   - `a`: `text-primary underline underline-offset-4 hover:text-primary/80`
   - `ul`/`ol`: proper list styling with `ml-6 mt-4 space-y-2`
   - `li`: `text-muted-foreground`
   - `code` (inline): `bg-muted px-1.5 py-0.5 rounded text-sm font-mono`
   - `pre`: pass-through (CodeBlock handles it)
   - `table`, `th`, `td`: styled with border-border, alternating row bg
   - Map `Callout` and `CodeBlock` custom components
  </action>
  <verify>
    npm run build 2>&1 | tail -5 — should not error on new files (they won't be imported yet, just verify no syntax issues by running tsc)
    npx tsc --noEmit src/lib/docs.ts src/components/docs/callout.tsx src/components/docs/code-block.tsx src/components/docs/mdx-components.tsx 2>&1
  </verify>
  <done>Utility lib, nav metadata, and all MDX components exist and type-check</done>
</task>

<task type="auto">
  <name>Task 2: Docs layout, header, sidebar, TOC, search dialog, page route, and footer navigation</name>
  <files>
    src/app/docs/layout.tsx
    src/app/docs/[[...slug]]/page.tsx
    src/components/docs/docs-header.tsx
    src/components/docs/docs-sidebar.tsx
    src/components/docs/docs-toc.tsx
    src/components/docs/docs-search.tsx
    src/components/docs/docs-footer-nav.tsx
  </files>
  <action>
1. Create `src/components/docs/docs-header.tsx`:
   - Fixed top bar for docs pages
   - Left: Modular9 logo/text linking to `/`, then "Docs" breadcrumb
   - Right: Search trigger button showing "Search docs..." with Cmd+K hint, styled as muted input-like box
   - Height: `h-14`, bg: `bg-background/80 backdrop-blur-sm border-b border-border`
   - Search button opens the search dialog (via state lift or event)

2. Create `src/components/docs/docs-sidebar.tsx` (client component):
   - Reads nav structure from `docs-meta.json` (import as JSON)
   - Renders grouped nav sections with section titles (uppercase, text-xs, text-muted-foreground, font-semibold, tracking-wider)
   - Each nav item: `text-sm py-1.5 px-3 rounded-md` with hover and active states
   - Active item (matches current slug): `bg-accent text-accent-foreground font-medium`
   - Inactive: `text-muted-foreground hover:text-foreground hover:bg-muted/50`
   - Width: `w-64` fixed, with `overflow-y-auto` scroll
   - Uses `usePathname()` to determine active item

3. Create `src/components/docs/docs-toc.tsx` (client component):
   - Props: `headings: { id: string, title: string, level: number }[]`
   - "On this page" title header
   - Lists headings with indent for level 3 (`pl-4`)
   - **Scroll tracking**: Uses `IntersectionObserver` on heading elements to highlight the currently visible heading
   - Active heading: `text-foreground font-medium`, inactive: `text-muted-foreground hover:text-foreground`
   - Width: `w-56` fixed, sticky positioning `top-14` (below header)
   - Each item is an `<a href="#id">` for smooth scroll

4. Create `src/components/docs/docs-search.tsx` (client component):
   - Uses shadcn `<Dialog>` component
   - Opens on Cmd+K (register `useEffect` keydown listener)
   - Search input at top with magnifying glass icon
   - Filters docs by title (import all doc metadata from docs-meta.json, flatten nav items)
   - Results list: show title + section group, click navigates to `/docs/{slug}`
   - Uses fuse.js (already installed) for fuzzy search
   - Empty state: "No results found"
   - Styling: popover-like bg, rounded-lg, max-h-[400px] overflow

5. Create `src/components/docs/docs-footer-nav.tsx`:
   - Props: `prev?: { title: string, slug: string }`, `next?: { title: string, slug: string }`
   - Two-column layout at bottom of content: left = previous link (with left arrow), right = next link (with right arrow)
   - Styled as clickable cards: `border border-border rounded-lg p-4 hover:bg-muted/50 transition-colors`
   - Label above title: "Previous" / "Next" in `text-xs text-muted-foreground`

6. Create `src/app/docs/layout.tsx`:
   - Three-column layout: sidebar | content | TOC
   - Import DocsHeader, render at top full-width
   - Below header: flex row with DocsSearchProvider context
   - Left: `<DocsSidebar />` — hidden on mobile, shown `lg:flex`
   - Center: `<main>` with `max-w-3xl mx-auto px-6 py-10 flex-1 min-w-0`
   - Right: TOC placeholder (actual TOC rendered in page.tsx via slot or direct render)
   - Responsive: on mobile, sidebar becomes a slide-out sheet (or just hidden for v1)
   - Search dialog rendered here (shared across all doc pages)

7. Create `src/app/docs/[[...slug]]/page.tsx`:
   - Dynamic catch-all route
   - Default slug to `['introduction']` if undefined
   - Call `getDocBySlug(slug)` to get MDX content + frontmatter
   - Call `getTableOfContents(content)` to extract headings
   - Render MDX via `next-mdx-remote/rsc` `<MDXRemote>` with custom components from mdx-components.tsx
   - Compute prev/next from docs-meta.json nav structure (flatten all items, find current index)
   - Render `<DocsToc headings={headings} />` in a right-side wrapper
   - Render `<DocsFooterNav prev={prev} next={next} />` below content
   - Export `generateMetadata()` for title/description from frontmatter
   - Handle 404: if doc not found, call `notFound()`

8. Create one placeholder content file `src/content/docs/introduction.mdx` with basic frontmatter and a few paragraphs so the route can be tested. Include a Callout and a code block example.
  </action>
  <verify>
    Create the placeholder introduction.mdx, then run:
    npm run build 2>&1 | tail -20
    The /docs route should build successfully. If build passes, the infrastructure is working.
  </verify>
  <done>
    - /docs renders three-column layout with header, sidebar, content area, and TOC
    - /docs/introduction shows the placeholder MDX content with syntax highlighting
    - Cmd+K opens search dialog
    - Sidebar highlights active page
    - TOC shows headings from content
    - Previous/Next footer navigation renders
  </done>
</task>

</tasks>

<verification>
- `npm run build` completes without errors
- Navigating to `/docs` shows three-column layout
- MDX renders with styled headings, code blocks with shiki highlighting
- Callout component renders with correct type styling
</verification>

<success_criteria>
Complete docs infrastructure: layout, all components, MDX rendering pipeline, search, navigation — ready for content.
</success_criteria>

---

# Plan 2 of 3: Documentation Content Pages

<objective>
Create all ~11 MDX documentation pages with real, substantive content covering Modular9's features: introduction, quick start, installation, core concepts (canvas, plugins, connectors, execution engine), and guides (workflows, creating plugins, LLM config, templates).

Purpose: Populate the docs site with useful documentation that explains the product.
Output: 11 MDX files in `src/content/docs/` ready to render.
</objective>

<context>
@src/lib/docs-meta.json (navigation structure from Plan 1)
@src/lib/docs.ts (doc utility — slug-to-file mapping)
@src/plugins/ (example plugin structure for plugin docs)
@src/lib/canvas/store.ts (canvas concepts)
@src/lib/execution/worker.ts (execution engine concepts)
@src/lib/llm/gateway.ts (LLM configuration concepts)
@src/lib/templates/index.ts (template system)
@src/lib/plugins/registry.ts (plugin registry)
@src/lib/execution/connector-executor.ts (connector concepts)
</context>

<tasks>

<task type="auto">
  <name>Task 1: Create Getting Started content (introduction, quick-start, installation)</name>
  <files>
    src/content/docs/introduction.mdx
    src/content/docs/quick-start.mdx
    src/content/docs/installation.mdx
  </files>
  <action>
Each file has frontmatter: `title`, `description`, `order` (integer for sorting).

1. `introduction.mdx` (replace placeholder from Plan 1):
   - What is Modular9: visual multi-agent AI workflow builder
   - Key features: visual canvas, plugin ecosystem, specialist nodes, LLM gateway, execution engine
   - Use a Callout type="tip" highlighting the no-code aspect
   - Architecture overview paragraph
   - "Next steps" links to quick-start and core concepts
   - ~150-200 lines of real content

2. `quick-start.mdx`:
   - Prerequisites (Node.js 18+, npm/pnpm)
   - Clone and install steps with code blocks (use CodeBlock with language="bash")
   - Start dev server
   - Walk through creating first workflow: add two specialist nodes, connect them, configure LLM, run
   - Use Callout type="info" for tips along the way
   - Screenshot placeholders as `{/* TODO: add screenshot */}` comments
   - ~120-150 lines

3. `installation.mdx`:
   - System requirements
   - Installation methods (npm clone, Docker — mention Docker is coming soon)
   - Environment variables setup (.env.local with required vars)
   - Database setup (PostgreSQL + Drizzle)
   - Verify installation steps
   - Callout type="warning" for common issues
   - ~100-130 lines
  </action>
  <verify>
    Verify all files exist and have valid frontmatter:
    ls -la src/content/docs/introduction.mdx src/content/docs/quick-start.mdx src/content/docs/installation.mdx
    head -5 src/content/docs/introduction.mdx (should show --- frontmatter)
  </verify>
  <done>Three Getting Started MDX files exist with substantive documentation content and proper frontmatter</done>
</task>

<task type="auto">
  <name>Task 2: Create Core Concepts content (canvas, plugins, connectors, execution engine)</name>
  <files>
    src/content/docs/concepts/canvas-and-nodes.mdx
    src/content/docs/concepts/plugins.mdx
    src/content/docs/concepts/connectors.mdx
    src/content/docs/concepts/execution-engine.mdx
  </files>
  <action>
Create `src/content/docs/concepts/` directory.

1. `canvas-and-nodes.mdx`:
   - The visual canvas (React Flow based)
   - Specialist nodes: what they are, anatomy of a node (skills, commands, LLM config)
   - Node connections: edges represent data flow
   - Canvas controls: zoom, pan, selection, minimap
   - Code example showing node configuration JSON
   - ~120-150 lines

2. `plugins.mdx`:
   - Plugin system overview: filesystem-based in `src/plugins/`
   - Plugin structure: `plugin.json` (Zod-validated), skill `.md` files, optional connectors
   - Plugin registry and discovery
   - Plugin packs concept
   - Example plugin.json with code block
   - Callout type="tip" about plugin hot-reload in dev
   - ~130-160 lines

3. `connectors.mdx`:
   - What connectors do: bridge between nodes and external services
   - Connector types (API, webhook, file-based)
   - Authentication handling
   - Connector executor pipeline
   - Example connector configuration
   - ~100-130 lines

4. `execution-engine.mdx`:
   - How workflows execute: DAG traversal, step-by-step
   - Execution worker architecture
   - Error handling and retry logic
   - Execution context and state management
   - Workflow lifecycle: queued -> running -> completed/failed
   - ~120-150 lines
  </action>
  <verify>
    ls -la src/content/docs/concepts/
    Should show 4 .mdx files. Verify each has frontmatter:
    for f in src/content/docs/concepts/*.mdx; do echo "=== $f ==="; head -4 "$f"; done
  </verify>
  <done>Four Core Concepts MDX files exist with detailed explanations of canvas, plugins, connectors, and execution engine</done>
</task>

<task type="auto">
  <name>Task 3: Create Guides content (workflows, creating plugins, LLM config, templates)</name>
  <files>
    src/content/docs/guides/building-workflows.mdx
    src/content/docs/guides/creating-plugins.mdx
    src/content/docs/guides/llm-configuration.mdx
    src/content/docs/guides/templates.mdx
  </files>
  <action>
Create `src/content/docs/guides/` directory.

1. `building-workflows.mdx`:
   - Step-by-step guide to building a multi-agent workflow
   - Planning your workflow: identify agents and their roles
   - Adding nodes to canvas
   - Configuring each node's skills and commands
   - Connecting nodes: data flow patterns
   - Testing and debugging workflows
   - Callout type="tip" with best practices
   - ~150-180 lines

2. `creating-plugins.mdx`:
   - Plugin development guide
   - File structure walkthrough
   - Writing plugin.json schema
   - Creating skill files (.md format with YAML frontmatter)
   - Adding connectors to plugins
   - Testing plugins locally
   - Publishing/sharing plugins
   - Code examples throughout
   - ~160-200 lines

3. `llm-configuration.mdx`:
   - Supported LLM providers (OpenAI, Anthropic)
   - Setting up API keys
   - LLM gateway configuration
   - Model selection per node
   - Temperature, max tokens, and other parameters
   - Cost optimization tips
   - Callout type="warning" about API key security
   - ~120-150 lines

4. `templates.mdx`:
   - What templates are: pre-built workflow configurations
   - Using built-in templates
   - Template structure and format
   - Creating custom templates
   - Sharing templates
   - ~100-120 lines
  </action>
  <verify>
    ls -la src/content/docs/guides/
    Should show 4 .mdx files.
    for f in src/content/docs/guides/*.mdx; do echo "=== $f ==="; head -4 "$f"; done
  </verify>
  <done>Four Guides MDX files exist with practical how-to documentation</done>
</task>

</tasks>

<verification>
- All 11 MDX files exist in `src/content/docs/` with proper frontmatter
- Each file has substantive content (not placeholder)
- `npm run build` succeeds with all content pages
</verification>

<success_criteria>
11 documentation pages with real content covering introduction, getting started, core concepts, and guides.
</success_criteria>

---

# Plan 3 of 3: App Integration

<objective>
Add Documentation link to the app sidebar navigation and add a Docs link to the site footer, connecting the docs site to the main application.

Purpose: Makes the docs discoverable from within the application.
Output: Sidebar shows "Documentation" item with BookOpen icon; footer includes "Docs" link.
</objective>

<context>
@src/components/shell/sidebar.tsx (current sidebar with navItems array)
@src/components/shell/site-footer.tsx (current footer with nav links)
</context>

<tasks>

<task type="auto">
  <name>Task 1: Add Documentation link to sidebar and footer</name>
  <files>
    src/components/shell/sidebar.tsx
    src/components/shell/site-footer.tsx
  </files>
  <action>
1. In `src/components/shell/sidebar.tsx`:
   - Add `BookOpen` to the lucide-react import
   - Add new nav item to the `navItems` array, BEFORE the Settings item:
     ```ts
     {
       label: "Documentation",
       href: "/docs",
       icon: BookOpen,
     },
     ```
   - This item has no `canvasEvent` — it always navigates to `/docs`
   - No other changes needed; existing sidebar rendering handles it

2. In `src/components/shell/site-footer.tsx`:
   - Add a "Docs" link to the footer nav, positioned first (before Pricing):
     ```tsx
     <Link href="/docs" className="hover:text-foreground transition-colors">
       Docs
     </Link>
     ```
  </action>
  <verify>
    npx tsc --noEmit src/components/shell/sidebar.tsx src/components/shell/site-footer.tsx 2>&1
    grep -c "BookOpen" src/components/shell/sidebar.tsx (should be >= 1)
    grep -c '"/docs"' src/components/shell/site-footer.tsx (should be >= 1)
  </verify>
  <done>
    - Sidebar shows "Documentation" nav item with BookOpen icon between Templates and Settings
    - Site footer shows "Docs" link before Pricing
    - Both link to /docs
  </done>
</task>

</tasks>

<verification>
- `npm run build` succeeds
- Sidebar renders Documentation item
- Footer renders Docs link
</verification>

<success_criteria>
Documentation is accessible from the main app sidebar and footer.
</success_criteria>
