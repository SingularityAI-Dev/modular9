'use client'

import { useState, useEffect } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useCanvasStore } from '@/lib/canvas/store'

// ---- Example payloads per plugin ----
// Each entry is an ordered list of { label, value } where value is a pre-formatted JSON string.
// When the user selects an entry the textarea is populated with that JSON so they can
// tweak it rather than writing from scratch.

interface ExampleEntry {
  label: string
  value: string
}

function j(obj: object): string {
  return JSON.stringify(obj, null, 2)
}

const PLUGIN_EXAMPLES: Record<string, ExampleEntry[]> = {
  // ---- DevPack ----
  'code-review': [
    {
      label: 'Pull-request diff review',
      value: j({
        pr_url: 'https://github.com/org/repo/pull/42',
        focus: ['security', 'performance'],
        context: 'Auth refactor — migrating sessions from JWT to httpOnly cookies',
      }),
    },
    {
      label: 'Single-file review',
      value: j({
        file: 'src/lib/auth/middleware.ts',
        standards: 'eslint + company style guide v2',
        notes: 'Flag any places we rely on mutable module-level state',
      }),
    },
    {
      label: 'Post-merge cleanup scan',
      value: j({
        branch: 'feat/new-checkout',
        severity_threshold: 'HIGH',
        skip_paths: ['**/__tests__/**', '**/*.stories.tsx'],
      }),
    },
    {
      label: 'Dependency upgrade review',
      value: j({
        package: 'next',
        from_version: '14.2.0',
        to_version: '15.0.0',
        changelog_url: 'https://nextjs.org/blog/next-15',
        concerns: ['breaking changes', 'runtime behaviour', 'peer deps'],
      }),
    },
  ],

  'backend-architect': [
    {
      label: 'New microservice design',
      value: j({
        service_name: 'notification-service',
        responsibilities: ['email', 'push', 'in-app'],
        expected_rps: 500,
        sla_uptime: '99.9%',
        constraints: ['must be stateless', 'no direct DB writes from consumers'],
      }),
    },
    {
      label: 'API versioning strategy',
      value: j({
        current_version: 'v1',
        breaking_changes: ['renamed /users to /accounts', 'auth header format change'],
        client_types: ['mobile app', 'third-party integrations'],
        deprecation_window_months: 6,
      }),
    },
    {
      label: 'Database sharding plan',
      value: j({
        table: 'events',
        current_row_count: 500_000_000,
        growth_rate: '10M rows/month',
        shard_key_candidates: ['tenant_id', 'created_at'],
        read_write_ratio: '80/20',
      }),
    },
  ],

  'debugger': [
    {
      label: 'Runtime exception',
      value: j({
        error: 'TypeError: Cannot read properties of undefined (reading "map")',
        stack: 'at ProductList (components/ProductList.tsx:34)\nat App (App.tsx:12)',
        reproduction: 'Occurs when navigating to /shop with an empty cart',
        environment: 'production',
      }),
    },
    {
      label: 'Performance regression',
      value: j({
        symptom: 'P95 API latency jumped from 120 ms to 900 ms after deploy d4f8a1',
        endpoint: 'POST /api/checkout',
        profile_data: 'attached in previous node output',
        suspected_cause: 'N+1 query in CartService.calculateTotals()',
      }),
    },
    {
      label: 'Flaky test investigation',
      value: j({
        test: 'OrderFlow > completes checkout',
        failure_rate: '~15% on CI',
        last_failure_log: 'attached',
        environment: 'GitHub Actions ubuntu-latest',
        suspicion: 'race condition in payment mock setup',
      }),
    },
  ],

  'bug-fix': [
    {
      label: 'Regression from PR',
      value: j({
        issue: '#1234 — cart total shows NaN on quantity change',
        introduced_by_commit: 'abc1234',
        affected_file: 'src/lib/cart/calculations.ts',
        test_case: 'Change qty of item with discount applied → total becomes NaN',
      }),
    },
    {
      label: 'Edge case fix',
      value: j({
        bug: 'Date picker crashes when locale is "ar-SA" (right-to-left)',
        component: 'src/components/ui/date-picker.tsx',
        browser: 'Safari 17 on iOS',
        workaround_in_place: false,
      }),
    },
  ],

  'test-writer': [
    {
      label: 'Unit tests for utility function',
      value: j({
        file: 'src/lib/utils/formatCurrency.ts',
        framework: 'vitest',
        coverage_goal: 100,
        edge_cases: ['zero', 'negative', 'very large numbers', 'non-numeric input'],
      }),
    },
    {
      label: 'Integration test for API route',
      value: j({
        route: 'POST /api/orders',
        framework: 'vitest + supertest',
        scenarios: ['happy path', 'out of stock', 'invalid payload', 'unauthenticated'],
        use_real_db: true,
      }),
    },
    {
      label: 'E2E checkout flow',
      value: j({
        framework: 'Playwright',
        flow: 'add to cart → checkout → payment → confirmation',
        test_card: '4242 4242 4242 4242',
        environments: ['staging'],
      }),
    },
  ],

  'documentation-generator': [
    {
      label: 'API reference docs',
      value: j({
        module: 'src/lib/llm/gateway.ts',
        output_format: 'OpenAPI 3.1 + Markdown',
        audience: 'external API consumers',
        include_examples: true,
      }),
    },
    {
      label: 'README for new package',
      value: j({
        package_name: '@company/ui-kit',
        install_cmd: 'pnpm add @company/ui-kit',
        quick_start_component: 'Button',
        include_sections: ['Installation', 'Usage', 'Theming', 'Contributing'],
      }),
    },
    {
      label: 'Architecture decision record',
      value: j({
        decision: 'Adopt Zustand over Redux for client state',
        context: 'Current Redux setup has 3,000 lines of boilerplate for 12 slices',
        alternatives_considered: ['Zustand', 'Jotai', 'React Query + context'],
        decision_date: '2026-04-01',
      }),
    },
  ],

  'security-guidance': [
    {
      label: 'Threat model review',
      value: j({
        system: 'SaaS multi-tenant web app',
        data_classification: ['PII', 'financial transactions'],
        entry_points: ['REST API', 'webhook receiver', 'admin portal'],
        known_risks: ['SSRF via webhook URLs', 'tenant data isolation'],
      }),
    },
    {
      label: 'Auth flow audit',
      value: j({
        auth_method: 'OAuth 2.0 + JWT (httpOnly cookie)',
        session_duration: '7 days',
        refresh_strategy: 'silent refresh via /api/auth/refresh',
        concerns: ['CSRF protection', 'token revocation', 'refresh token rotation'],
      }),
    },
  ],

  'commit-helper': [
    {
      label: 'Feature commit',
      value: j({
        changed_files: ['src/components/canvas/nodes/content-editor-dialog.tsx'],
        ticket: 'M9-512',
        summary: 'Add example payload dropdown to Content Editor dialog',
        breaking: false,
      }),
    },
    {
      label: 'Hotfix commit',
      value: j({
        type: 'fix',
        scope: 'auth',
        breaking: false,
        body: 'Tokens were not being revoked on explicit sign-out due to missing Redis DEL call',
      }),
    },
  ],

  'changelog-generator': [
    {
      label: 'Sprint release notes',
      value: j({
        version: '1.4.0',
        release_date: '2026-04-09',
        prs: [42, 43, 44, 45],
        audience: 'end users',
        tone: 'friendly and concise',
      }),
    },
    {
      label: 'Breaking-change release',
      value: j({
        version: '2.0.0',
        breaking_changes: ['API v1 removed', 'Config file format changed to TOML'],
        migration_guide_needed: true,
        affected_integrations: ['Zapier', 'Make.com'],
      }),
    },
  ],

  'perf-optimizer': [
    {
      label: 'Lighthouse score improvement',
      value: j({
        url: 'https://staging.example.com',
        current_scores: { performance: 58, lcp: '4.2s', cls: 0.18 },
        target_scores: { performance: 90, lcp: '2.0s', cls: 0.05 },
        budget: '2 engineer-days',
      }),
    },
    {
      label: 'Bundle size audit',
      value: j({
        entry_point: 'src/app/(app)/layout.tsx',
        current_bundle_kb: 420,
        target_bundle_kb: 250,
        known_heavy_deps: ['lodash', 'moment', 'recharts'],
      }),
    },
  ],

  'ship': [
    {
      label: 'Feature ship checklist',
      value: j({
        feature: 'Content Editor example dropdown',
        ticket: 'M9-512',
        checklist: ['tests passing', 'PR reviewed', 'staging smoke test', 'changelog entry'],
        deploy_target: 'production',
      }),
    },
  ],

  // ---- GrowthPack ----
  'marketing': [
    {
      label: 'Product launch campaign',
      value: j({
        product: 'Modular9 Pro',
        launch_date: '2026-05-01',
        target_audience: 'Senior engineers at Series A–C startups',
        channels: ['LinkedIn', 'Product Hunt', 'newsletter'],
        goal: 'Sign-ups',
        budget_usd: 5000,
      }),
    },
    {
      label: 'SEO content strategy',
      value: j({
        domain: 'modular9.com',
        current_monthly_visitors: 3200,
        target_monthly_visitors: 20000,
        primary_keyword_clusters: ['AI canvas', 'multi-agent workflows', 'LLM pipeline builder'],
      }),
    },
    {
      label: 'Competitive positioning',
      value: j({
        competitors: ['Langflow', 'Dify', 'Flowise'],
        our_differentiators: ['plugin ecosystem', 'connector-first design', 'real-time canvas'],
        messaging_goal: 'Engineers pick us because we fit their workflow, not replace it',
      }),
    },
  ],

  'customer-support': [
    {
      label: 'Support ticket triage',
      value: j({
        ticket_id: 'SUP-8821',
        subject: 'Canvas not loading after account upgrade',
        customer_tier: 'Pro',
        account_age_days: 42,
        previous_tickets: 0,
        severity: 'HIGH',
      }),
    },
    {
      label: 'Escalation draft',
      value: j({
        ticket_id: 'SUP-9012',
        escalation_reason: 'Data loss — customer reports 3 saved canvases deleted after migration',
        customer_mrr_usd: 299,
        sla_breach: true,
        owner_team: 'platform-eng',
      }),
    },
    {
      label: 'Knowledge base article',
      value: j({
        topic: 'How to connect a Slack node to your canvas',
        audience: 'non-technical users',
        related_tickets: ['SUP-7800', 'SUP-7944'],
        include_screenshots: true,
      }),
    },
  ],

  'product-management': [
    {
      label: 'Feature spec',
      value: j({
        feature: 'Batch node execution',
        user_story: 'As a power user I want to run multiple nodes in parallel so I save time on long pipelines',
        acceptance_criteria: ['nodes execute concurrently', 'errors surface per-node', 'progress visible in real time'],
        priority: 'P1',
        estimated_effort: 'M',
      }),
    },
    {
      label: 'Roadmap prioritisation',
      value: j({
        quarter: 'Q2 2026',
        candidates: ['batch execution', 'template marketplace', 'SSO/SAML', 'REST API'],
        scoring: { impact: 0.5, effort: 0.3, strategic_fit: 0.2 },
        constraints: '4 engineers, 10 weeks',
      }),
    },
  ],

  // ---- OpsPack ----
  'data-analyst': [
    {
      label: 'Churn analysis',
      value: j({
        question: 'Which user cohort has the highest 90-day churn rate and why?',
        data_sources: ['events table', 'subscription table', 'support tickets'],
        time_window: '2025-01-01 to 2026-03-31',
        output: 'cohort breakdown + top 3 actionable recommendations',
      }),
    },
    {
      label: 'Funnel analysis',
      value: j({
        funnel_steps: ['landing page', 'sign-up', 'onboarding step 1', 'first canvas created', 'paying customer'],
        segment_by: 'acquisition channel',
        date_range: 'last 90 days',
        benchmark: 'industry average SaaS conversion 2–5%',
      }),
    },
    {
      label: 'Query optimisation request',
      value: j({
        query: 'SELECT * FROM events WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 1000',
        current_p95_ms: 4200,
        table_rows: 250_000_000,
        existing_indexes: ['tenant_id', 'created_at'],
        target_p95_ms: 200,
      }),
    },
  ],

  'finance': [
    {
      label: 'MRR forecast',
      value: j({
        current_mrr_usd: 48000,
        growth_rate_mom_pct: 8.5,
        churn_rate_pct: 3.2,
        forecast_months: 12,
        new_product_launch: { month: 3, expected_mrr_uplift: 5000 },
      }),
    },
    {
      label: 'Budget variance report',
      value: j({
        department: 'Engineering',
        period: 'Q1 2026',
        budget_usd: 180000,
        actual_usd: 207000,
        variance_drivers: ['unexpected contractor spend', 'AWS cost spike in Feb'],
      }),
    },
  ],

  'legal': [
    {
      label: 'Contract review',
      value: j({
        contract_type: 'SaaS MSA',
        jurisdiction: 'Delaware, USA',
        counterparty: 'Enterprise customer',
        flag_clauses: ['unlimited liability', 'IP assignment', 'exclusivity', 'auto-renewal'],
        our_standard_terms: 'attached',
      }),
    },
    {
      label: 'Privacy policy update',
      value: j({
        regulation: 'GDPR + CCPA',
        changes: ['added AI data processing section', 'updated retention periods'],
        effective_date: '2026-05-01',
        require_re_consent: false,
      }),
    },
  ],

  'human-resources': [
    {
      label: 'Job description',
      value: j({
        role: 'Senior Full-Stack Engineer',
        team: 'Platform',
        level: 'IC4',
        tech_stack: ['TypeScript', 'Next.js', 'PostgreSQL', 'Rust'],
        remote: true,
        salary_band_usd: '180k–220k',
      }),
    },
    {
      label: 'Performance review prep',
      value: j({
        employee: 'anonymous',
        review_period: 'H1 2026',
        accomplishments: 'provided by manager in prior node',
        growth_areas: 'provided by manager in prior node',
        framework: 'STAR',
      }),
    },
  ],

  // ---- BuildPack ----
  'artifacts-builder': [
    {
      label: 'React component',
      value: j({
        component: 'DataTable',
        framework: 'React 19 + Tailwind v4',
        props: { data: 'any[]', columns: 'ColumnDef[]', onRowClick: 'optional' },
        requirements: ['sortable columns', 'row selection', 'pagination', 'empty state'],
        export_format: 'named export + default export',
      }),
    },
    {
      label: 'Self-contained HTML app',
      value: j({
        app: 'Pomodoro timer',
        stack: 'vanilla HTML + CSS + JS (no build step)',
        features: ['25/5 cycle', 'sound on break', 'session counter'],
        style: 'minimal dark theme',
      }),
    },
    {
      label: 'API client module',
      value: j({
        api: 'internal REST API',
        base_url: 'https://api.example.com/v2',
        auth: 'Bearer token from env',
        endpoints: ['GET /users', 'POST /users', 'DELETE /users/:id'],
        error_handling: 'typed Result<T, ApiError>',
      }),
    },
    {
      label: 'Data visualization',
      value: j({
        chart_type: 'area chart',
        library: 'recharts',
        data_shape: '{ date: string; value: number }[]',
        features: ['responsive', 'tooltip', 'gradient fill', 'custom tick formatter'],
      }),
    },
  ],

  'frontend-design': [
    {
      label: 'Component design brief',
      value: j({
        component: 'Pricing card',
        variants: ['free', 'pro', 'enterprise'],
        design_tokens: 'use existing Tailwind config',
        accessibility: 'WCAG AA',
        interactions: ['hover state', 'most popular badge', 'CTA button'],
      }),
    },
    {
      label: 'Responsive layout spec',
      value: j({
        page: 'Dashboard overview',
        breakpoints: { mobile: '375px', tablet: '768px', desktop: '1280px' },
        layout_type: 'CSS Grid + sidebar',
        key_sections: ['KPI cards', 'activity feed', 'quick actions'],
      }),
    },
  ],

  'theme-factory': [
    {
      label: 'Brand colour theme',
      value: j({
        brand_primary: '#6366f1',
        brand_accent: '#ec4899',
        mode: 'dark-first',
        typography: { heading: 'Cal Sans', body: 'Inter' },
        border_radius: 'md',
        generate_css_vars: true,
      }),
    },
    {
      label: 'OKLCH design system',
      value: j({
        base_hue: 262,
        chroma: 0.25,
        lightness_scale: [10, 20, 30, 50, 70, 85, 95],
        neutrals: 'oklch with same hue, chroma 0.02',
        output: 'Tailwind v4 @theme block',
      }),
    },
  ],

  'senior-frontend': [
    {
      label: 'Performance audit task',
      value: j({
        page: '/dashboard',
        lcp_current: '3.8s',
        goal: 'under 2.0s',
        known_issues: ['large hero image', 'blocking analytics script', 'no streaming'],
        stack: 'Next.js 15 App Router',
      }),
    },
    {
      label: 'Refactor request',
      value: j({
        file: 'src/components/canvas/canvas-shell.tsx',
        problem: 'Component is 900 lines, handles layout + state + keyboard shortcuts',
        goal: 'Split into focused sub-components, no behaviour change',
        test_coverage_before: '60%',
      }),
    },
  ],

  'mcp-builder': [
    {
      label: 'New MCP server spec',
      value: j({
        server_name: 'internal-jira-mcp',
        tools: ['list_issues', 'create_issue', 'update_status', 'add_comment'],
        auth: 'JIRA_API_TOKEN env var',
        transport: 'stdio',
        target_client: 'Claude Code',
      }),
    },
    {
      label: 'Tool schema definition',
      value: j({
        tool_name: 'search_codebase',
        description: 'Full-text search across all indexed files in the repository',
        input_schema: {
          query: { type: 'string', description: 'Search term or regex pattern' },
          path_filter: { type: 'string', description: 'Glob to restrict search scope', optional: true },
        },
        returns: 'Array of { file, line, snippet }',
      }),
    },
  ],

  // ---- ContentPack ----
  'blog-writer': [
    {
      label: 'SEO blog post',
      value: j({
        topic: 'How multi-agent AI workflows reduce engineering toil',
        primary_keyword: 'multi-agent AI workflow',
        audience: 'Senior engineers and engineering managers',
        word_count: 1800,
        tone: 'authoritative but approachable',
        cta: 'Try Modular9 free',
      }),
    },
    {
      label: 'Thought leadership piece',
      value: j({
        angle: 'Why the "chain of agents" metaphor is wrong — and what to use instead',
        author_voice: 'opinionated, first-person, slightly contrarian',
        word_count: 1200,
        publication: 'company blog',
        related_content: ['prior article on canvas design', 'case study with ACME corp'],
      }),
    },
    {
      label: 'How-to tutorial',
      value: j({
        task: 'Build a content pipeline that goes from brief to published post in one canvas',
        prerequisites: ['Modular9 account', 'Blog Writer + SEO Writer nodes'],
        steps: 5,
        include_screenshots: true,
        tone: 'friendly step-by-step guide',
      }),
    },
  ],

  'email-copywriter': [
    {
      label: 'Welcome sequence — email 1',
      value: j({
        sequence: 'onboarding',
        email_number: 1,
        goal: 'Get user to create their first canvas',
        product: 'Modular9',
        tone: 'warm, encouraging',
        from_name: 'Alex from Modular9',
        send_trigger: '30 min after sign-up',
      }),
    },
    {
      label: 'Re-engagement campaign',
      value: j({
        segment: 'users inactive for 14 days',
        last_action: 'created canvas but never ran it',
        incentive: '7-day Pro trial extension',
        tone: 'low-pressure, curious',
        cta: 'Return to my canvas',
      }),
    },
    {
      label: 'Product update announcement',
      value: j({
        feature: 'Example payload dropdown in Content Editor',
        audience: 'all active users',
        benefit: 'start building faster with pre-filled examples for every node',
        tone: 'excited but concise',
        subject_line_variants: 2,
      }),
    },
  ],

  'seo-writer': [
    {
      label: 'Keyword-targeted landing page',
      value: j({
        primary_keyword: 'AI workflow builder',
        secondary_keywords: ['LLM pipeline', 'multi-agent canvas', 'no-code AI automation'],
        page_type: 'product landing',
        word_count: 900,
        target_position: 'top 3 for primary keyword',
        competitor_urls: ['langflow.org', 'dify.ai'],
      }),
    },
    {
      label: 'Blog post optimisation',
      value: j({
        existing_draft: 'provided by Blog Writer node',
        target_keyword: 'multi-agent AI workflow',
        current_density: '0.4%',
        meta_description_needed: true,
        schema_type: 'Article',
      }),
    },
  ],

  'newsletter-writer': [
    {
      label: 'Weekly product newsletter',
      value: j({
        issue_number: 24,
        theme: 'Shipping faster with AI-assisted code review',
        sections: ['feature spotlight', 'community picks', 'tip of the week'],
        word_count: 600,
        audience: 'developers subscribed to Modular9 updates',
      }),
    },
    {
      label: 'Digest newsletter',
      value: j({
        format: 'curated links + brief commentary',
        topic_area: 'LLM tooling and agent frameworks',
        items: 5,
        tone: 'informed, opinionated, slightly witty',
        cta: 'subscribe + share',
      }),
    },
  ],

  'landing-page-copy': [
    {
      label: 'SaaS product page',
      value: j({
        product: 'Modular9',
        tagline_draft: 'The AI canvas that thinks like an engineer',
        usp: 'Plugin-powered specialist nodes that collaborate on any task',
        target_audience: 'Engineers and technical founders',
        sections_needed: ['hero', 'how it works', 'features', 'testimonials', 'pricing CTA'],
      }),
    },
    {
      label: 'Feature launch page',
      value: j({
        feature: 'Connector Nodes',
        headline_goal: 'convey zero-code service integration',
        pain_point: 'Agents that cannot act on external systems are read-only — useless',
        proof_points: ['20+ connectors', 'Slack, GitHub, Notion, HubSpot'],
        cta: 'Try connectors free',
      }),
    },
  ],

  // ---- SocialPack ----
  'instagram-copy': [
    {
      label: 'Product launch post',
      value: j({
        topic: 'Introducing connector nodes — your AI can now send Slack messages',
        brand_voice: 'punchy, emoji-friendly, developer-savvy',
        format: 'carousel (5 slides)',
        hashtags: 'generate 10 relevant',
        cta: 'Link in bio',
      }),
    },
    {
      label: 'Educational reel caption',
      value: j({
        video_topic: '3 ways to speed up your workflow with AI nodes',
        tone: 'educational, encouraging',
        hook: 'first line should stop the scroll',
        length: 'under 150 words',
      }),
    },
  ],

  'linkedin-copy': [
    {
      label: 'Thought leadership post',
      value: j({
        angle: 'Most teams are using AI wrong — they automate tasks, not thinking',
        author_role: 'Founder',
        tone: 'confident, slightly provocative, ends with question',
        format: 'hook + 4 points + CTA',
        target_engagement: 'comments over likes',
      }),
    },
    {
      label: 'Product launch post',
      value: j({
        announcement: 'Modular9 connector nodes now GA',
        key_numbers: ['20+ integrations', '< 5 min to connect', '0 code required'],
        social_proof: '500 teams on waitlist',
        link: 'https://modular9.com/connectors',
      }),
    },
  ],

  'twitter-copy': [
    {
      label: 'Thread: product insight',
      value: j({
        topic: 'Why we built a canvas instead of a chat interface for AI workflows',
        thread_length: 7,
        tone: 'technical, honest, builds curiosity',
        hook_tweet: 'make it share-worthy and scroll-stopping',
      }),
    },
    {
      label: 'Single viral tweet',
      value: j({
        insight: 'The best AI tool is the one that fits your existing workflow',
        style: 'punchy, no filler, under 280 chars',
        emoji_use: 'minimal',
        end_with_question: true,
      }),
    },
  ],

  'content-calendar': [
    {
      label: 'Monthly content plan',
      value: j({
        month: 'May 2026',
        themes: ['launch week', 'developer education', 'social proof'],
        platforms: ['LinkedIn', 'Twitter/X', 'Instagram', 'newsletter'],
        post_frequency: { linkedin: 5, twitter: 15, instagram: 8, newsletter: 4 },
        team_capacity: '1 content person, 2 eng contributors',
      }),
    },
    {
      label: 'Campaign content calendar',
      value: j({
        campaign: 'Connector Nodes Launch',
        duration_days: 14,
        goal: '500 sign-ups from social',
        content_types: ['teaser posts', 'launch day', 'tutorials', 'testimonials', 'AMA'],
      }),
    },
  ],

  'tiktok-scripts': [
    {
      label: 'Tutorial hook script',
      value: j({
        topic: 'Build an AI content pipeline in 60 seconds',
        hook: 'open with a surprising outcome, not an intro',
        length_seconds: 60,
        cta: 'follow for part 2',
        b_roll_notes: 'screen recording of Modular9 canvas',
      }),
    },
    {
      label: 'Trend-jacking script',
      value: j({
        trending_audio: 'use currently trending sound',
        topic: 'Relatable dev moment — AI gave a perfect answer after 10 bad ones',
        tone: 'self-aware, funny',
        product_integration: 'subtle, show canvas in background',
      }),
    },
  ],

  // ---- AgencyPack ----
  'brief-interpreter': [
    {
      label: 'Client creative brief',
      value: j({
        client: 'ACME Corp',
        project: 'Q3 brand campaign',
        objective: 'Increase brand awareness among 25–40 year old decision makers',
        budget_usd: 80000,
        timeline_weeks: 8,
        deliverables: ['hero video', '6 social assets', 'landing page copy'],
        mandatory_elements: ['logo lock-up', 'tagline "Built for builders"'],
      }),
    },
    {
      label: 'Ambiguous brief clarification',
      value: j({
        raw_brief: 'We need something that pops. Modern. Maybe AI? The CEO loves dark mode.',
        questions_to_answer: ['target audience', 'primary channel', 'success metric', 'budget range'],
        output_format: 'structured brief with assumptions flagged',
      }),
    },
  ],

  'campaign-planner': [
    {
      label: 'Product launch campaign',
      value: j({
        product: 'Modular9 Pro',
        goal: '1,000 trial activations in 30 days',
        budget_usd: 25000,
        channels: ['LinkedIn Ads', 'newsletter sponsorship', 'Product Hunt', 'cold email'],
        timeline: '2026-05-01 to 2026-05-31',
      }),
    },
    {
      label: 'Retargeting campaign',
      value: j({
        audience: 'website visitors who viewed /pricing but did not convert',
        window_days: 30,
        goal: 'trial sign-up',
        channels: ['Google Display', 'LinkedIn Retargeting'],
        budget_usd: 3000,
        messaging_angle: 'address top objection: "too complex to set up"',
      }),
    },
  ],

  'brand-strategist': [
    {
      label: 'Brand positioning workshop',
      value: j({
        company: 'Modular9',
        category: 'AI workflow tooling',
        target_customers: 'Engineering teams at growth-stage startups',
        differentiators: ['plugin ecosystem', 'canvas UX', 'connector-first'],
        competitors: ['Langflow', 'Dify', 'n8n'],
        aspired_brand_voice: 'like a senior engineer who actually ships things',
      }),
    },
    {
      label: 'Messaging hierarchy',
      value: j({
        tagline: 'needed',
        value_prop_one_liner: 'needed',
        elevator_pitch_30s: 'needed',
        proof_points: 3,
        audience_segments: ['ICs', 'engineering managers', 'founders'],
      }),
    },
  ],

  'pitch-deck-writer': [
    {
      label: 'Series A deck outline',
      value: j({
        company: 'Modular9',
        round: 'Series A',
        ask_usd: 8000000,
        current_arr_usd: 480000,
        growth_rate_yoy_pct: 280,
        story_arc: 'problem → insight → product → traction → market → ask',
        slide_count: 12,
      }),
    },
    {
      label: 'Demo deck for enterprise',
      value: j({
        prospect: 'Fortune 500 engineering org',
        pain_point: 'AI tools are siloed and require custom integrations',
        demo_flow: '10 minutes',
        key_slides: ['ROI calculator', 'security overview', 'enterprise pricing'],
      }),
    },
  ],

  // ---- MediaPack ----
  'headline-writer': [
    {
      label: 'Article headline variants',
      value: j({
        article_summary: 'provided by prior node',
        publication_style: 'technology editorial',
        variants_needed: 5,
        avoid: ['clickbait', 'question headlines', 'listicles'],
        target_character_count: 60,
      }),
    },
    {
      label: 'A/B test headlines',
      value: j({
        article: 'Why AI workflows need a canvas, not a chatbot',
        variant_a_strategy: 'curiosity gap',
        variant_b_strategy: 'direct benefit',
        test_platform: 'newsletter subject lines',
      }),
    },
  ],

  'fact-checker': [
    {
      label: 'Article fact-check',
      value: j({
        article_draft: 'provided by prior node',
        claims_to_verify: ['statistics', 'named research studies', 'product claims'],
        source_requirements: 'primary sources only, no Wikipedia',
        flag_style: 'inline comment with confidence level',
      }),
    },
  ],

  'interview-prep': [
    {
      label: 'Guest interview prep',
      value: j({
        guest_name: 'Jane Doe',
        guest_role: 'VP Engineering at ScaleUp Inc',
        show_topic: 'Building AI-native engineering cultures',
        interview_length_min: 45,
        audience: 'engineering leaders and CTOs',
        questions_needed: 12,
      }),
    },
  ],

  // ---- CreatorPack ----
  'youtube-scripts': [
    {
      label: 'Tutorial video script',
      value: j({
        title: 'Build a full blog pipeline with AI in 10 minutes — Modular9 tutorial',
        length_minutes: 10,
        hook: 'open with the finished result playing',
        chapters: ['intro', 'canvas setup', 'node config', 'run + review', 'publish'],
        cta: 'subscribe + next video recommendation',
      }),
    },
    {
      label: 'Opinion / essay video',
      value: j({
        thesis: 'AI tools that replace devs miss the point — augmentation is the product',
        length_minutes: 8,
        tone: 'direct, evidence-based, one strong contrarian take',
        b_roll: 'code editor + canvas screenshots',
        outro_cta: 'join the Discord',
      }),
    },
  ],

  'podcast-show-notes': [
    {
      label: 'Episode show notes',
      value: j({
        episode_title: 'Building AI Workflows at Scale with Jane Doe',
        episode_number: 47,
        guest: 'Jane Doe, VP Engineering at ScaleUp',
        key_topics: ['multi-agent design', 'failure modes', 'team adoption'],
        timestamp_chapters: true,
        newsletter_summary: true,
      }),
    },
  ],

  'video-hook-writer': [
    {
      label: 'YouTube hook variants',
      value: j({
        video_topic: 'How I automated my entire content workflow with AI',
        platform: 'YouTube',
        hook_styles: ['shock stat', 'bold claim', 'relatable problem', 'curiosity gap'],
        first_seconds: 15,
      }),
    },
    {
      label: 'Short-form hook',
      value: j({
        platform: 'TikTok / Reels',
        topic: 'AI canvas demo speedrun',
        tone: 'fast-paced, punchy',
        hook_must_include: 'a visible result in the first 2 seconds',
      }),
    },
  ],

  // ---- Connectors (minimal — full config handled in Advanced Settings) ----
  'slack': [
    {
      label: 'Post to channel',
      value: j({
        channel: '#team-updates',
        message_template: 'Pipeline complete: {{output_summary}}',
        mention: '@channel',
      }),
    },
    {
      label: 'Send DM with result',
      value: j({ recipient: 'user@company.com', message: '{{previous_node_output}}' }),
    },
  ],

  'github': [
    {
      label: 'Create issue from output',
      value: j({
        repo: 'org/repo',
        title_template: '[AI] {{node_output.title}}',
        body_template: '{{node_output.body}}',
        labels: ['ai-generated', 'needs-review'],
      }),
    },
    {
      label: 'Comment on PR',
      value: j({
        repo: 'org/repo',
        pr_number: '{{previous_node.pr_number}}',
        comment: '{{previous_node.review_output}}',
      }),
    },
  ],

  'notion': [
    {
      label: 'Create page in database',
      value: j({
        database_id: 'YOUR_DATABASE_ID',
        properties: { Name: '{{output.title}}', Status: 'Draft', Tags: ['AI-generated'] },
        content_blocks: '{{output.body}}',
      }),
    },
  ],

  'webhook': [
    {
      label: 'POST JSON result',
      value: j({
        url: 'https://your-endpoint.example.com/hook',
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Secret': '{{env.WEBHOOK_SECRET}}' },
        body: '{{node_output}}',
      }),
    },
    {
      label: 'Zapier webhook',
      value: j({
        url: 'https://hooks.zapier.com/hooks/catch/YOUR_HOOK_ID',
        payload: { result: '{{node_output}}', source: 'modular9', timestamp: '{{now}}' },
      }),
    },
  ],
}

// ---- Component ----

interface ContentEditorDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  nodeId: string
  initialValue: string | null
  pluginName: string | null
  pluginId: string | null
}

export function ContentEditorDialog({
  open,
  onOpenChange,
  nodeId,
  initialValue,
  pluginName,
  pluginId,
}: ContentEditorDialogProps) {
  const [content, setContent] = useState(initialValue ?? '')

  // Sync local state when dialog opens with fresh value
  useEffect(() => {
    if (open) {
      setContent(initialValue ?? '')
    }
  }, [open, initialValue])

  function handleSave() {
    useCanvasStore.getState().updateNodeData(nodeId, {
      customPayload: content.trim() || null,
    })
    onOpenChange(false)
  }

  // eslint-disable-next-line security/detect-object-injection -- pluginId is a controlled string from plugin registry
  const examples: ExampleEntry[] = (pluginId ? PLUGIN_EXAMPLES[pluginId] : undefined) ?? []

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Content Editor</DialogTitle>
          <DialogDescription>
            Add JSON payload or descriptive context for{' '}
            <span className="font-medium text-foreground">
              {pluginName || 'this node'}
            </span>
            . This content will be included as additional input when the node executes.
          </DialogDescription>
        </DialogHeader>

        {examples.length > 0 && (
          <Select
            onValueChange={(value) => setContent(value)}
          >
            <SelectTrigger className="w-full text-xs h-8">
              <SelectValue placeholder="Load an example payload…" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectLabel className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70">
                  {pluginName} examples
                </SelectLabel>
                {examples.map((ex) => (
                  <SelectItem key={ex.label} value={ex.value} className="text-xs">
                    {ex.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        )}

        <Textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder={`{\n  "key": "value"\n}`}
          className="min-h-[200px] font-mono text-xs resize-y"
          rows={10}
        />

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleSave}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
