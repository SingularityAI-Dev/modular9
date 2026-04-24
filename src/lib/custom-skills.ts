/**
 * Custom Skill Registry — modifier injection stack for specialist nodes.
 *
 * Custom skills are NOT replacements for base plugin prompts — they are
 * focused behavioral overlays injected in a stack between the base system
 * prompt and incoming node content. Multiple custom skills can be active
 * simultaneously on a single node. Execution order matters and is
 * user-controlled via drag-to-reorder.
 *
 * Prompt composition at execution time:
 *   1. Base plugin system prompt (immutable)
 *   2. For each active custom skill (in user-defined order):
 *      ---SKILL: [Skill Name]---
 *      [Skill modifier text]
 *      ---END SKILL---
 *   3. Incoming node content (previous output or trigger)
 *
 * To add a new skill: append to CUSTOM_SKILLS below.
 *   - Set `category` to group the skill under a header in the picker.
 *   - Omit `category` to render the skill ungrouped (legacy behaviour).
 */

import { PLUGIN_PACKS } from '@/lib/plugins/packs'
import { DESIGN_MD } from './plugins/skills/design-md/generated'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface CustomSkill {
  /** Unique slug (kebab-case) */
  id: string
  /** Human-readable name shown in the selector */
  label: string
  /** One-line description shown on the skill card */
  description: string
  /** Plugin IDs this skill appears for. ['*'] = all plugins. */
  pluginIds: string[]
  /** The modifier prompt injected between base system prompt and content */
  modifierPrompt: string
  /**
   * Jurisdiction codes this skill is relevant for.
   * Empty/absent = universal (always visible regardless of jurisdiction).
   * When set, skill only appears when user's jurisdiction matches one of these codes.
   */
  jurisdictions?: string[]
  /**
   * Optional UI grouping category for the skill picker (e.g. "Design Systems",
   * "Google Stitch"). Skills without a category render ungrouped in the picker
   * (backwards-compatible with all pre-existing skills).
   */
  category?: string
}

// ---------------------------------------------------------------------------
// Programmatic applicability — design-adjacent plugins
// ---------------------------------------------------------------------------

// Word-boundary regex — MUST use \b anchors. Without boundaries, "ui" matches
// inside "build", "builder", "guidance" (37 false positives vs 25 clean matches).
// See .planning/phases/32-design-systems-skill-pack/32-RESEARCH.md Pitfall 3.
const DESIGN_KEYWORD_RE = /\b(design|ui|ux|visual|frontend|media|thumbnail|web)\b/i

/**
 * Returns plugin IDs from PLUGIN_PACKS whose pack id/label OR plugin id matches
 * design-adjacent keywords (design, ui, ux, visual, frontend, media, thumbnail, web).
 * Runs once at module init — pure sync read of PLUGIN_PACKS. Not dynamic per-call.
 *
 * Used by the 31 design-md-* skills and the stitch-ai-sdk-prompt-authoring skill
 * to auto-qualify any new plugin whose id/pack matches these keywords without
 * manual pluginIds maintenance (DSP-D10: "Do NOT hardcode the list").
 */
export function getDesignRelatedPluginIds(): string[] {
  const ids = new Set<string>()
  for (const pack of PLUGIN_PACKS) {
    const packMatches =
      DESIGN_KEYWORD_RE.test(pack.id) || DESIGN_KEYWORD_RE.test(pack.label)
    for (const pluginId of pack.pluginIds) {
      if (packMatches || DESIGN_KEYWORD_RE.test(pluginId)) {
        ids.add(pluginId)
      }
    }
  }
  return Array.from(ids)
}

// Computed once at module init — reused by all design-adjacent skill entries.
const DESIGN_PLUGIN_IDS: string[] = getDesignRelatedPluginIds()

// ---------------------------------------------------------------------------
// Design Systems skill builders
// ---------------------------------------------------------------------------

// Site slug (kebab, dots→hyphens) → user-facing SiteName (dots preserved).
// Used to build labels + descriptions for each design-md-* skill.
const DESIGN_MD_SITE_NAMES: Record<string, string> = {
  'claude': 'Claude',
  'cohere': 'Cohere',
  'minimax': 'MiniMax',
  'mistral-ai': 'Mistral.ai',
  'ollama': 'Ollama',
  'opencode-ai': 'OpenCode.ai',
  'replicate': 'Replicate',
  'runwayml': 'RunwayML',
  'together-ai': 'Together.ai',
  'voltagent': 'VoltAgent',
  'x-ai': 'x.ai',
  'cursor': 'Cursor',
  'expo': 'Expo',
  'linear-app': 'Linear.app',
  'lovable': 'Lovable',
  'mintlify': 'Mintlify',
  'sentry': 'Sentry',
  'supabase': 'Supabase',
  'vercel': 'Vercel',
  'zapier': 'Zapier',
  'clickhouse': 'ClickHouse',
  'composio': 'Composio',
  'hashicorp': 'HashiCorp',
  'sanity': 'Sanity',
  'stripe': 'Stripe',
  'figma': 'Figma',
  'notion': 'Notion',
  'apple': 'Apple',
  'ibm': 'IBM',
  'nvidia': 'NVIDIA',
  'uber': 'Uber',
}

function buildDesignSystemSkills(): CustomSkill[] {
  const out: CustomSkill[] = []
  for (const [slug, siteName] of Object.entries(DESIGN_MD_SITE_NAMES)) {
    const content = DESIGN_MD[slug]
    if (!content) {
      // eslint-disable-next-line no-console
      console.warn(`[custom-skills] design-md-${slug} missing from DESIGN_MD; registering with empty modifier`)
    }
    out.push({
      id: `design-md-${slug}`,
      label: `${siteName} Design System`,
      description: `Apply ${siteName}'s visual and typography conventions to output.`,
      pluginIds: DESIGN_PLUGIN_IDS,
      category: 'Design Systems',
      modifierPrompt: content ?? '',
    })
  }
  return out
}

// Stitch AI SDK prompt authoring guidance.
// Attribution: distilled from Google Stitch documentation (https://stitch.withgoogle.com/docs/sdk/ai-sdk/).
const STITCH_AI_SDK_PROMPT = `Structure your output as Stitch-compatible UI specifications. Follow these rules:

1. SCREEN-BY-SCREEN: Decompose the UI into individual screens or components — describe each separately. Never combine multiple screens in a single spec.

2. COMPONENT REFERENCES: Name each element precisely: "primary CTA button", "hero section heading", "navigation top bar". Avoid vague labels like "the button" or "the header".

3. DESIGN TOKENS: For any colors, typography, or spacing, use the token schema pattern: primary color (#hexvalue, "semantic purpose"), type scale (h1: font/size/weight, body: font/size), and component tokens (button-primary: background, text, border-radius).

4. REACT PROPS: When generating component specs, include: component name (PascalCase), key props (type, onClick, className hints), and variant names for states (default, hover, active, disabled).

5. ONE-TWO CHANGES: Limit each spec to 1-2 visual changes. If the upstream prompt requires many changes, split them into sequential specs labeled Step 1, Step 2, etc.

6. AVOID VERBOSITY: Keep each component spec under 500 words. Stitch ignores excess text and may omit components from very long prompts.

Attribution: guidance derived from Google Stitch documentation (https://stitch.withgoogle.com/docs/sdk/ai-sdk/).`

// ---------------------------------------------------------------------------
// Skill definitions
// ---------------------------------------------------------------------------

export const CUSTOM_SKILLS: CustomSkill[] = [
  // =========================================================================
  // DevPack — Engineering
  // =========================================================================
  {
    id: 'popia-overlay',
    label: 'POPIA Compliance Overlay',
    description: 'Evaluate outputs against South African POPIA requirements',
    pluginIds: ['engineering'],
    jurisdictions: ['ZA'],
    modifierPrompt:
      'Evaluate all outputs against South African POPIA requirements. Flag any data handling, storage, or transmission that may require consent mechanisms or violates data minimisation principles.',
  },
  {
    id: 'graphql-validator',
    label: 'GraphQL Schema Validator',
    description: 'Apply GraphQL schema best practices to code review/generation',
    pluginIds: ['engineering'],
    modifierPrompt:
      'When reviewing or generating code, apply GraphQL schema best practices: strong typing, nullable vs non-null discipline, pagination patterns, N+1 query awareness.',
  },
  {
    id: 'event-driven',
    label: 'Event-Driven Patterns',
    description: 'Apply event-driven architecture thinking',
    pluginIds: ['engineering'],
    modifierPrompt:
      'Apply event-driven architecture thinking. Favour async messaging, domain events, and eventual consistency over synchronous coupling.',
  },

  // =========================================================================
  // DevPack — Code Review
  // =========================================================================
  {
    id: 'owasp-deep',
    label: 'OWASP Top 10 Deep Focus',
    description: 'Security review exclusively through the OWASP Top 10 lens',
    pluginIds: ['code-review'],
    modifierPrompt:
      'Conduct security review exclusively through the OWASP Top 10 lens. For each finding, cite the specific OWASP category, severity, and remediation pattern.',
  },
  {
    id: 'perf-first',
    label: 'Performance-First Lens',
    description: 'Prioritise performance implications above all other concerns',
    pluginIds: ['code-review'],
    modifierPrompt:
      'Prioritise performance implications above all other concerns. Flag O(n²) complexity, unnecessary re-renders, missing indexes, and memory leaks first.',
  },
  {
    id: 'db-query',
    label: 'Database Query Optimizer',
    description: 'Analyse all database interactions for performance issues',
    pluginIds: ['code-review'],
    modifierPrompt:
      'Analyse all database interactions. Flag missing indexes, N+1 patterns, unparameterised queries, and suggest query rewrites with expected performance delta.',
  },

  // =========================================================================
  // DevPack — PR Review
  // =========================================================================
  {
    id: 'breaking-change',
    label: 'Breaking Change Detector',
    description: 'Identify changes that break backwards compatibility',
    pluginIds: ['pr-review'],
    modifierPrompt:
      'Specifically identify any changes that break backwards compatibility: API contract changes, removed fields, behaviour changes in existing endpoints, schema migrations.',
  },
  {
    id: 'conventional-commits',
    label: 'Conventional Commits Enforcer',
    description: 'Evaluate commit messages against Conventional Commits spec',
    pluginIds: ['pr-review'],
    modifierPrompt:
      'Evaluate all commit messages against the Conventional Commits specification. Flag non-conforming messages and suggest corrected versions.',
  },

  // =========================================================================
  // DevPack — Test Writer
  // =========================================================================
  {
    id: 'bdd-gherkin',
    label: 'BDD/Gherkin Format',
    description: 'Write all tests in Gherkin syntax (Given/When/Then)',
    pluginIds: ['test-writer'],
    modifierPrompt:
      'Write all tests in Gherkin syntax (Given/When/Then). Structure scenarios around user behaviour and business rules, not implementation details.',
  },
  {
    id: 'edge-case',
    label: 'Edge Case Focus',
    description: 'Prioritise boundary conditions and failure modes',
    pluginIds: ['test-writer'],
    modifierPrompt:
      'Prioritise boundary conditions, null inputs, empty states, concurrent access, and failure modes over happy path coverage.',
  },

  // =========================================================================
  // DevPack — Security Guidance
  // =========================================================================
  {
    id: 'popia-sec',
    label: 'POPIA Compliance (SA)',
    description: 'Apply POPIA framework to security assessments',
    pluginIds: ['security-guidance'],
    jurisdictions: ['ZA'],
    modifierPrompt:
      'Apply South African POPIA framework to all security assessments. Flag personal information handling, breach notification requirements, and operator/responsible party obligations.',
  },
  {
    id: 'zero-trust',
    label: 'Zero-Trust Architecture',
    description: 'Evaluate systems through zero-trust principles',
    pluginIds: ['security-guidance'],
    modifierPrompt:
      'Evaluate all systems through zero-trust principles: never trust, always verify, least privilege, assume breach.',
  },

  // =========================================================================
  // DevPack — Backend Architect
  // =========================================================================
  {
    id: 'cqrs',
    label: 'CQRS / Event Sourcing',
    description: 'Apply CQRS and Event Sourcing patterns',
    pluginIds: ['backend-architect'],
    modifierPrompt:
      'Apply Command Query Responsibility Segregation and Event Sourcing patterns. Separate read/write models, design for event replay, and optimise projections.',
  },
  {
    id: 'multitenant',
    label: 'Multi-Tenant SaaS Patterns',
    description: 'Design for multi-tenancy from the ground up',
    pluginIds: ['backend-architect'],
    modifierPrompt:
      'Design for multi-tenancy from the ground up: tenant isolation strategies, shared vs dedicated infrastructure, tenant-aware data models, and per-tenant rate limiting.',
  },

  // =========================================================================
  // GrowthPack — Marketing
  // =========================================================================
  {
    id: 'b2b-saas-copy',
    label: 'B2B SaaS Copy Mode',
    description: 'Write content for B2B SaaS audiences with ROI framing',
    pluginIds: ['marketing'],
    modifierPrompt:
      'Write all content for B2B SaaS audiences. Lead with outcomes over features. Use ROI framing, social proof structures, and friction-reduction language.',
  },
  {
    id: 'sa-market-tone',
    label: 'South African Market Tone',
    description: 'Adapt copy for South African audiences',
    pluginIds: ['marketing'],
    jurisdictions: ['ZA'],
    modifierPrompt:
      'Adapt all copy for South African audiences. Reflect local business culture, avoid Americanisms, acknowledge SADC market dynamics where relevant.',
  },
  {
    id: 'linkedin-thought',
    label: 'LinkedIn Thought Leadership',
    description: 'Format content for LinkedIn authority building',
    pluginIds: ['marketing'],
    modifierPrompt:
      'Format content for LinkedIn authority building. Short punchy opener, structured insight, contrarian or counter-intuitive angle, clear CTA without being salesy.',
  },

  // =========================================================================
  // GrowthPack — Sales
  // =========================================================================
  {
    id: 'sadc-prospecting',
    label: 'SADC Market Prospecting',
    description: 'Focus prospect research on SADC region companies',
    pluginIds: ['sales'],
    jurisdictions: ['ZA'],
    modifierPrompt:
      'Focus prospect research on SADC region companies. Consider BEE status, local regulatory environment, ZAR budget cycles, and regional procurement patterns.',
  },
  {
    id: 'objection-handler',
    label: 'Objection Handler Mode',
    description: 'Pre-empt likely objections with subtle counter-narratives',
    pluginIds: ['sales'],
    modifierPrompt:
      'For each piece of outreach or sales content, pre-empt the 3 most likely objections and embed subtle counter-narratives without being defensive.',
  },
  {
    id: 'bant',
    label: 'BANT Qualifier',
    description: 'Structure content around Budget, Authority, Need, Timeline',
    pluginIds: ['sales'],
    modifierPrompt:
      'Structure all discovery and qualification content around Budget, Authority, Need, Timeline. Surface qualifying questions naturally within the copy.',
  },

  // =========================================================================
  // GrowthPack — Customer Support
  // =========================================================================
  {
    id: 'empathy-first',
    label: 'Empathy-First Tone',
    description: 'Lead every response with acknowledgement before solution',
    pluginIds: ['customer-support'],
    modifierPrompt:
      "Lead every response with acknowledgement before solution. Mirror the customer's emotional state, validate their frustration, then resolve. Never open with a solution.",
  },
  {
    id: 'technical-user',
    label: 'Technical User Mode',
    description: 'Adjust response depth for technically sophisticated users',
    pluginIds: ['customer-support'],
    modifierPrompt:
      'Detect technical sophistication in the ticket and adjust response depth accordingly. Skip basic explanations, use correct technical terminology, offer root cause not just resolution.',
  },

  // =========================================================================
  // GrowthPack — Product Management
  // =========================================================================
  {
    id: 'jtbd',
    label: 'Jobs-To-Be-Done Framework',
    description: 'Reframe product thinking through JTBD',
    pluginIds: ['product-management'],
    modifierPrompt:
      'Reframe all product thinking through JTBD. Identify the functional, emotional, and social jobs the user is hiring the product to do. Strip feature language, replace with outcome language.',
  },
  {
    id: 'ab-designer',
    label: 'A/B Test Designer',
    description: 'Design structured A/B tests for product decisions',
    pluginIds: ['product-management'],
    modifierPrompt:
      'For any product decision or hypothesis, design a structured A/B test: control vs variant definition, success metric, minimum sample size, and decision criteria.',
  },

  // =========================================================================
  // OpsPack — Human Resources
  // =========================================================================
  {
    id: 'sa-labour-law',
    label: 'SA Labour Law Overlay',
    description: 'Apply South African labour legislation to HR processes',
    pluginIds: ['human-resources'],
    jurisdictions: ['ZA'],
    modifierPrompt:
      'Apply South African Labour Relations Act, BCEA, and EEA requirements to all HR processes. Flag non-compliant procedures, notice periods, disciplinary requirements.',
  },
  {
    id: 'remote-policy',
    label: 'Remote Team Policy Mode',
    description: 'Frame HR outputs for distributed/remote-first teams',
    pluginIds: ['human-resources'],
    modifierPrompt:
      'Frame all HR outputs for distributed/remote-first teams. Address async communication norms, timezone fairness, digital-first documentation requirements.',
  },

  // =========================================================================
  // OpsPack — Legal
  // =========================================================================
  {
    id: 'popia-legal',
    label: 'POPIA Checker',
    description: 'Review documents and processes against POPIA requirements',
    pluginIds: ['legal'],
    jurisdictions: ['ZA'],
    modifierPrompt:
      'Review all documents and processes against POPIA requirements. Flag personal information definitions, processing grounds, data subject rights obligations, and cross-border transfer restrictions.',
  },
  {
    id: 'nda-redflags',
    label: 'NDA Red-Flag Highlighter',
    description: 'Scan NDAs for unfavourable clauses',
    pluginIds: ['legal'],
    modifierPrompt:
      'Scan NDAs specifically for: overly broad definitions of confidential information, unilateral vs mutual obligations, perpetual terms, and injunctive relief clauses that disadvantage your client.',
  },

  // =========================================================================
  // OpsPack — Finance
  // =========================================================================
  {
    id: 'sars-overlay',
    label: 'SARS Compliance Overlay',
    description: 'Apply SARS requirements to financial analysis',
    pluginIds: ['finance'],
    jurisdictions: ['ZA'],
    modifierPrompt:
      'Apply South African Revenue Service requirements to all financial analysis. Flag VAT treatment, provisional tax obligations, and deductibility questions.',
  },
  {
    id: 'cashflow',
    label: 'Cash Flow Forecasting Mode',
    description: 'Reframe financial analysis through a cash flow lens',
    pluginIds: ['finance'],
    modifierPrompt:
      'Reframe all financial analysis through a cash flow lens. Prioritise timing of actual cash movements over accrual accounting treatments.',
  },

  // =========================================================================
  // OpsPack — Operations
  // =========================================================================
  {
    id: 'soc2-readiness',
    label: 'SOC 2 Readiness',
    description: 'Evaluate processes against SOC 2 Trust Service Criteria',
    pluginIds: ['operations'],
    modifierPrompt:
      'Evaluate all operational processes against SOC 2 Trust Service Criteria: Security, Availability, Processing Integrity, Confidentiality, Privacy.',
  },
  {
    id: 'vendor-scorecard',
    label: 'Vendor Scorecard Mode',
    description: 'Structure vendor analysis as a weighted scorecard',
    pluginIds: ['operations'],
    modifierPrompt:
      'Structure all vendor analysis as a weighted scorecard covering: capability, financial stability, compliance posture, integration complexity, and total cost of ownership.',
  },

  // =========================================================================
  // BuildPack — Frontend Design / Senior Frontend / Frontend Developer
  // =========================================================================
  {
    id: 'tailwind-gen',
    label: 'Tailwind Component Generator',
    description: 'Output all UI code using Tailwind utility classes only',
    pluginIds: ['frontend-design', 'senior-frontend', 'frontend-developer'],
    modifierPrompt:
      'Output all UI code using Tailwind utility classes only. No custom CSS. Follow component composition patterns with variants via cva or class-variance-authority.',
  },
  {
    id: 'dark-mode',
    label: 'Dark Mode Converter',
    description: 'Audit or generate UI for dark mode compatibility',
    pluginIds: ['frontend-design', 'senior-frontend', 'frontend-developer'],
    modifierPrompt:
      'Audit or generate all UI for dark mode compatibility. Apply Tailwind dark: variants, check contrast ratios for both themes, flag hardcoded colour values.',
  },
  {
    id: 'wcag-aa',
    label: 'WCAG AA Enforcer',
    description: 'Evaluate UI against WCAG 2.1 AA criteria',
    pluginIds: ['frontend-design', 'senior-frontend', 'frontend-developer'],
    modifierPrompt:
      'Evaluate all UI against WCAG 2.1 AA criteria. Check contrast ratios, keyboard navigation, ARIA roles, focus management, and screen reader compatibility.',
  },

  // =========================================================================
  // BuildPack — Theme Factory / Canvas Design
  // =========================================================================
  {
    id: 'brand-extract',
    label: 'Brand Color Extractor',
    description: 'Extract complete design token sets from brand assets',
    pluginIds: ['theme-factory', 'canvas-design'],
    modifierPrompt:
      'Given brand assets or descriptions, extract a complete design token set: primary, secondary, accent, neutral scales, semantic tokens (success, warning, error, info).',
  },
  {
    id: 'typography-pairer',
    label: 'Typography Pairer',
    description: 'Recommend and configure type pairings',
    pluginIds: ['theme-factory', 'canvas-design'],
    modifierPrompt:
      'Recommend and configure type pairings: display font for headings, body font for copy, mono font for code. Justify choices against brand personality and readability requirements.',
  },

  // =========================================================================
  // ContentPack — Copywriting & Content
  // =========================================================================
  {
    id: 'aida-framework',
    label: 'AIDA Framework',
    description: 'Structure copy using Attention, Interest, Desire, Action',
    pluginIds: ['ad-copywriter', 'landing-page-copy', 'email-copywriter'],
    modifierPrompt:
      'Structure all copy using the AIDA framework: Attention (hook), Interest (problem/context), Desire (benefit/outcome), Action (clear CTA). Never skip a stage.',
  },
  {
    id: 'pas-framework',
    label: 'PAS Framework',
    description: 'Problem, Agitate, Solve structure for persuasive copy',
    pluginIds: ['ad-copywriter', 'email-copywriter', 'landing-page-copy'],
    modifierPrompt:
      'Use Problem-Agitate-Solve structure. Open with the pain point, deepen the emotional cost of inaction, then position the solution as the obvious answer.',
  },
  {
    id: 'seo-optimize',
    label: 'SEO Optimizer',
    description: 'Embed keyword strategy into content naturally',
    pluginIds: ['blog-writer', 'article-writer', 'seo-writer', 'landing-page-copy'],
    modifierPrompt:
      'Embed primary keyword in H1, first 100 words, and meta description. Use semantic variants throughout. Maintain natural readability — never keyword stuff.',
  },
  {
    id: 'brand-voice-lock',
    label: 'Brand Voice Lock',
    description: 'Maintain consistent tone and voice across all output',
    pluginIds: ['*'],
    modifierPrompt:
      'Treat the first piece of content or brief provided as the brand voice reference. Match its tone, vocabulary level, sentence rhythm, and personality in all subsequent output.',
  },

  // =========================================================================
  // SocialPack — Social Media & Short-Form
  // =========================================================================
  {
    id: 'short-form',
    label: 'Short Form Mode',
    description: 'Optimise all output for short-form consumption',
    pluginIds: ['instagram-copy', 'twitter-copy', 'tiktok-scripts', 'ad-copywriter'],
    modifierPrompt:
      'Ruthlessly edit for brevity. Max 3 sentences per idea. Front-load value. Cut every word that does not earn its place.',
  },
  {
    id: 'hook-first',
    label: 'Hook-First Writing',
    description: 'Open every piece with a scroll-stopping hook',
    pluginIds: ['instagram-copy', 'linkedin-copy', 'twitter-copy', 'youtube-copy', 'tiktok-scripts', 'blog-writer'],
    modifierPrompt:
      'The first line must stop the scroll. Use one of: a bold claim, a counter-intuitive fact, a direct question, or a micro-story opener. Never start with "I" or a pleasantry.',
  },
  {
    id: 'repurpose-engine',
    label: 'Repurpose Engine',
    description: 'Transform one piece of content into multiple formats',
    pluginIds: ['content-calendar', 'blog-writer', 'article-writer'],
    modifierPrompt:
      'For each piece of content provided, generate: a LinkedIn post, a Twitter thread opener, an Instagram caption, and an email subject line — all adapted for their platform.',
  },
  {
    id: 'newsletter-narrative',
    label: 'Newsletter Narrative',
    description: 'Write newsletters that feel personal, not broadcast',
    pluginIds: ['newsletter-writer', 'email-copywriter'],
    modifierPrompt:
      'Write as if emailing one specific person. Use second-person singular ("you"), conversational asides, and a clear personal point of view. Avoid "we are excited to announce".',
  },

  // =========================================================================
  // AgencyPack — Client & Campaign
  // =========================================================================
  {
    id: 'client-first-framing',
    label: 'Client-First Framing',
    description: 'Reframe every deliverable through the client\'s strategic objectives',
    pluginIds: ['client-report-writer', 'pitch-deck-writer', 'campaign-planner'],
    modifierPrompt:
      'Before producing any output, identify the client\'s top 3 strategic objectives. Frame every deliverable as a direct contribution to those objectives. Remove agency jargon — speak in the client\'s language.',
  },
  {
    id: 'campaign-measurement',
    label: 'Campaign Measurement',
    description: 'Attach measurable KPIs and attribution models to every campaign element',
    pluginIds: ['campaign-planner', 'media-buyer', 'brief-interpreter'],
    modifierPrompt:
      'Attach measurable KPIs to every campaign element. Define primary and secondary metrics, attribution model (first-touch, last-touch, multi-touch), and measurement cadence before any creative discussion.',
  },
  {
    id: 'brand-guardian',
    label: 'Brand Guardian',
    description: 'Enforce brand guidelines across all creative output',
    pluginIds: ['brand-strategist', 'brand-voice-keeper', 'creative-director'],
    modifierPrompt:
      'Act as brand guardian. Check every output against: voice and tone guidelines, visual identity rules, messaging hierarchy, and competitive differentiation. Flag any deviation before approving.',
  },
  {
    id: 'media-mix-optimizer',
    label: 'Media Mix Optimizer',
    description: 'Optimise channel allocation based on reach, frequency, and cost',
    pluginIds: ['media-buyer', 'campaign-planner'],
    modifierPrompt:
      'Optimise media mix allocation. For each channel, provide: estimated reach, frequency cap, CPM/CPC benchmark, and diminishing returns threshold. Recommend reallocation when spend-to-performance ratio exceeds 1.5x category average.',
  },

  // =========================================================================
  // MediaPack — Editorial & Publishing
  // =========================================================================
  {
    id: 'inverted-pyramid',
    label: 'Inverted Pyramid',
    description: 'Structure all editorial content with the most newsworthy facts first',
    pluginIds: ['magazine-editor', 'headline-writer', 'subeditor', 'article-writer'],
    modifierPrompt:
      'Structure all editorial content using the inverted pyramid: lead with the most newsworthy fact, follow with supporting details, end with background context. Every paragraph should be deletable from the bottom without losing the core story.',
  },
  {
    id: 'headline-formula',
    label: 'Headline Formula',
    description: 'Apply proven headline formulas for maximum click-through',
    pluginIds: ['headline-writer', 'magazine-editor', 'blog-writer', 'seo-writer'],
    modifierPrompt:
      'Generate 5 headline variants using proven formulas: (1) Number + Adjective + Noun + Promise, (2) How to + Desired Outcome, (3) Question that implies the answer, (4) Negative framing (mistakes/avoid), (5) Curiosity gap. Rank by expected CTR.',
  },
  {
    id: 'fact-check-protocol',
    label: 'Fact-Check Protocol',
    description: 'Flag all claims that require independent verification',
    pluginIds: ['fact-checker', 'magazine-editor', 'subeditor', 'article-writer'],
    modifierPrompt:
      'Flag every factual claim, statistic, quote, and date in the content. For each, indicate: verification status (verified/unverified/unable), suggested source, and confidence level. Never let an unverified claim pass without a [NEEDS VERIFICATION] tag.',
  },

  // =========================================================================
  // CreatorPack — Video & Audio
  // =========================================================================
  {
    id: 'retention-hooks',
    label: 'Retention Hooks',
    description: 'Embed retention hooks at strategic intervals in scripts',
    pluginIds: ['youtube-scripts', 'tiktok-scripts', 'video-hook-writer', 'podcast-show-notes'],
    modifierPrompt:
      'Embed retention hooks every 30-60 seconds in all scripts: pattern interrupts, open loops, "but here\'s the thing" pivots, visual change cues, and direct viewer questions. Mark each hook with [HOOK] in the script.',
  },
  {
    id: 'platform-algorithm',
    label: 'Platform Algorithm',
    description: 'Optimise content structure for platform recommendation algorithms',
    pluginIds: ['youtube-scripts', 'youtube-copy', 'channel-strategy', 'content-calendar'],
    modifierPrompt:
      'Optimise all content for platform algorithms. For YouTube: front-load watch time, target 8+ minute sweet spot, suggest end-screen timing. For social: align posting cadence with peak engagement windows. Include estimated algorithmic impact for each recommendation.',
  },
  {
    id: 'monetisation-layer',
    label: 'Monetisation Layer',
    description: 'Integrate revenue opportunities naturally into creator content',
    pluginIds: ['sponsorship-pitch', 'channel-strategy', 'merch-copy'],
    modifierPrompt:
      'Layer monetisation opportunities into all content naturally. For each piece: identify sponsor integration points, affiliate mention windows, and merch callout moments. Ensure commercial elements feel native, not interruptive.',
  },

  // =========================================================================
  // Universal Skills (all plugins)
  // =========================================================================
  {
    id: 'bullet-output',
    label: 'Structured Bullet Output',
    description: 'Format all responses as structured bullet points',
    pluginIds: ['*'],
    modifierPrompt:
      'Format all responses as structured bullet points with clear hierarchy. No prose paragraphs.',
  },
  {
    id: 'executive-summary',
    label: 'Executive Summary Mode',
    description: 'Lead every response with a 3-sentence executive summary',
    pluginIds: ['*'],
    modifierPrompt:
      'Lead every response with a 3-sentence executive summary before any detail. Structure for a time-poor senior stakeholder.',
  },
  {
    id: 'south-african-context',
    label: 'South African Context',
    description: 'Apply SA business, regulatory, and market context',
    pluginIds: ['*'],
    jurisdictions: ['ZA'],
    modifierPrompt:
      'Apply South African business, regulatory, and market context to all outputs. Reference local frameworks (POPIA, B-BBEE, SARS, OHSA) where relevant.',
  },

  // =========================================================================
  // Design Systems — 31 DESIGN.md skills sourced from getdesign npm package.
  // Vendored content in src/lib/plugins/skills/design-md/generated.ts.
  // Applicability via getDesignRelatedPluginIds() — any plugin matching
  // /\b(design|ui|ux|visual|frontend|media|thumbnail|web)\b/i auto-qualifies.
  // =========================================================================
  ...buildDesignSystemSkills(),

  // =========================================================================
  // Google Stitch — AI SDK prompt authoring guidance
  // =========================================================================
  {
    id: 'stitch-ai-sdk-prompt-authoring',
    label: 'Stitch AI SDK Prompt Authoring',
    description: 'Produce component specs Stitch can consume downstream (structure, tokens, framework hints).',
    pluginIds: DESIGN_PLUGIN_IDS,
    category: 'Google Stitch',
    modifierPrompt: STITCH_AI_SDK_PROMPT,
  },
]

// ---------------------------------------------------------------------------
// Lookup helpers
// ---------------------------------------------------------------------------

/** Quick lookup: skillId → CustomSkill */
export const SKILL_BY_ID: Record<string, CustomSkill> = {}
for (const skill of CUSTOM_SKILLS) {
  SKILL_BY_ID[skill.id] = skill
}

/**
 * Returns custom skills available for a given pluginId and jurisdiction.
 * - Skills without jurisdictions are always shown (universal).
 * - Skills with jurisdictions are only shown when the user's jurisdiction matches.
 * - No jurisdiction set (null) = only universal skills visible.
 */
export function getSkillsForPlugin(pluginId: string | null, jurisdiction?: string | null): CustomSkill[] {
  if (!pluginId) return []
  return CUSTOM_SKILLS.filter((s) => {
    // Plugin filter
    const pluginMatch = s.pluginIds.includes('*') || s.pluginIds.includes(pluginId)
    if (!pluginMatch) return false

    // Jurisdiction filter
    if (!s.jurisdictions || s.jurisdictions.length === 0) return true // universal skill
    if (!jurisdiction) return false // no jurisdiction set, hide jurisdiction-tagged skills
    return s.jurisdictions.includes(jurisdiction)
  })
}

/**
 * Assembles the modifier injection block for active custom skills.
 * Returns the complete modifier text to insert between system prompt and content.
 * Returns empty string if no active skills.
 */
export function assembleSkillModifiers(activeSkillIds: string[]): string {
  if (activeSkillIds.length === 0) return ''

  const blocks: string[] = []
  for (const skillId of activeSkillIds) {
    const skill = SKILL_BY_ID[skillId]
    if (!skill) continue
    blocks.push(
      `---SKILL: ${skill.label}---\n${skill.modifierPrompt}\n---END SKILL---`
    )
  }

  return blocks.length > 0 ? '\n\n' + blocks.join('\n\n') : ''
}
