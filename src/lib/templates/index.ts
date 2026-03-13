/**
 * Workflow Templates — pre-wired workflow configs loadable with one click.
 *
 * Each template defines a complete workflow (trigger + specialist nodes + edges)
 * in the same format used by the canvas store and workflow save/load system.
 * To add a new template, append to WORKFLOW_TEMPLATES below.
 */

import type { Node, Edge } from '@xyflow/react'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface WorkflowTemplate {
  /** Unique slug (kebab-case) */
  id: string
  /** Human-readable name */
  name: string
  /** One-line description shown on the template card */
  description: string
  /** Trigger type for the badge */
  triggerType: 'chat' | 'cron' | 'webhook'
  /** Plugin IDs used — drives pack-color badges on the card */
  pluginIds: string[]
  /** Ready-to-load canvas state */
  canvas: {
    nodes: Node[]
    edges: Edge[]
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const DEFAULT_SETTINGS = {
  lookAheadEnabled: false,
  lookAheadInstruction: '',
  temperature: 0.7,
  maxTokens: 4096,
  systemPrompt: '',
}

function trigger(
  id: string,
  type: 'chat' | 'cron' | 'webhook',
  x: number,
  y: number,
  label?: string
): Node {
  const labels = { chat: 'Chat Trigger', cron: 'Cron Schedule', webhook: 'Webhook Entry' }
  return {
    id,
    type: 'trigger',
    position: { x, y },
    data: { type, enabled: true, label: label ?? labels[type] },
  }
}

function specialist(
  id: string,
  pluginId: string,
  pluginName: string,
  pluginColor: string,
  pluginIcon: string,
  x: number,
  y: number,
  overrides?: {
    lookAheadEnabled?: boolean
    lookAheadInstruction?: string
    systemPrompt?: string
  }
): Node {
  return {
    id,
    type: 'specialist',
    position: { x, y },
    data: {
      pluginId,
      pluginName,
      pluginColor,
      pluginIcon,
      skills: [],
      selectedSkill: null,
      selectedModel: null,
      status: 'idle',
      customPayload: null,
      advancedSettings: { ...DEFAULT_SETTINGS, ...overrides },
    },
  }
}

function edge(source: string, target: string, filter?: string): Edge {
  return {
    id: `${source}-${target}`,
    type: 'lookahead',
    source,
    target,
    sourceHandle: 'out',
    targetHandle: 'in',
    data: {
      filterInstruction: filter ?? null,
      filterEnabled: !!filter,
    },
  }
}

// X spacing: trigger at 60, first node at 380, then +320 per node
const TX = 60
const S1 = 380
const GAP = 320
const Y = 200

// ---------------------------------------------------------------------------
// Template 1 — Code Review Pipeline (connector: GitHub)
// ---------------------------------------------------------------------------

const codeReviewPipeline: WorkflowTemplate = {
  id: 'code-review-pipeline',
  name: 'Code Review Pipeline',
  description: 'Review PRs for security issues, generate tests, post results to GitHub',
  triggerType: 'webhook',
  pluginIds: ['engineering', 'code-review', 'pr-review', 'test-writer', 'ship', 'github'],
  canvas: {
    nodes: [
      trigger('t1', 'webhook', TX, Y, 'GitHub PR Webhook'),
      specialist('n1', 'engineering', 'Engineering', '#6366f1', 'wrench', S1, Y),
      specialist('n2', 'code-review', 'Code Review', '#eab308', 'scan-eye', S1 + GAP, Y),
      specialist('n3', 'pr-review', 'PR Review', '#84cc16', 'search-check', S1 + GAP * 2, Y),
      specialist('n4', 'test-writer', 'Test Writer', '#a3e635', 'flask-conical', S1 + GAP * 3, Y),
      specialist('n5', 'ship', 'Ship', '#f97316', 'rocket', S1 + GAP * 4, Y, {
        lookAheadEnabled: true,
        lookAheadInstruction: 'Block release if OWASP critical findings are present in upstream output',
      }),
      specialist('n6', 'github', 'GitHub', '#24292e', 'github', S1 + GAP * 5, Y, {
        systemPrompt: 'Add PR comment with review findings, test results, and ship decision',
      }),
    ],
    edges: [
      edge('t1', 'n1'),
      edge('n1', 'n2'),
      edge('n2', 'n3'),
      edge('n3', 'n4'),
      edge('n4', 'n5', 'Block if OWASP critical findings present'),
      edge('n5', 'n6', 'Only if findings exist'),
    ],
  },
}

// ---------------------------------------------------------------------------
// Template 2 — Support Triage & Responder (connector: Slack)
// ---------------------------------------------------------------------------

const supportTriageResponder: WorkflowTemplate = {
  id: 'support-triage-responder',
  name: 'Support Triage & Responder',
  description: 'Triage tickets, check legal exposure, draft responses, notify Slack',
  triggerType: 'webhook',
  pluginIds: ['customer-support', 'legal', 'slack'],
  canvas: {
    nodes: [
      trigger('t1', 'webhook', TX, Y, 'Support Ticket Webhook'),
      specialist('n1', 'customer-support', 'Customer Support', '#f97316', 'headphones', S1, Y, {
        systemPrompt: 'Triage incoming support ticket by severity: CRITICAL, HIGH, MEDIUM, LOW',
      }),
      specialist('n2', 'legal', 'Legal', '#78716c', 'scale', S1 + GAP, Y),
      specialist('n3', 'customer-support', 'Customer Support', '#f97316', 'headphones', S1 + GAP * 2, Y, {
        systemPrompt: 'Draft a professional response based on triage and legal review',
      }),
      specialist('n4', 'customer-support', 'Customer Support', '#f97316', 'headphones', S1 + GAP * 3, Y, {
        systemPrompt: 'Format response and prepare resolution summary',
      }),
      specialist('n5', 'slack', 'Slack', '#4A154B', 'message-square', S1 + GAP * 4, Y, {
        systemPrompt: 'Post resolution summary to support channel',
      }),
    ],
    edges: [
      edge('t1', 'n1'),
      edge('n1', 'n2', 'Skip if severity is LOW'),
      edge('n2', 'n3'),
      edge('n1', 'n3'), // direct path for LOW severity
      edge('n3', 'n4'),
      edge('n4', 'n5'),
    ],
  },
}

// ---------------------------------------------------------------------------
// Template 3 — Sales Intelligence Daily (connector: Gmail)
// ---------------------------------------------------------------------------

const salesIntelligenceDaily: WorkflowTemplate = {
  id: 'sales-intelligence-daily',
  name: 'Sales Intelligence Daily',
  description: 'Daily sales brief — prospect intel, financials, outreach via Gmail',
  triggerType: 'cron',
  pluginIds: ['sales', 'finance', 'marketing', 'gmail'],
  canvas: {
    nodes: [
      trigger('t1', 'cron', TX, Y, '06:00 Weekdays'),
      specialist('n1', 'sales', 'Sales', '#3b82f6', 'handshake', S1, Y, {
        systemPrompt: 'Research prospects from the target account list — key contacts, recent news, pain points',
      }),
      specialist('n2', 'finance', 'Finance', '#14b8a6', 'calculator', S1 + GAP, Y, {
        systemPrompt: 'Assess financial health of each prospect company — revenue, funding, risk signals',
      }),
      specialist('n3', 'marketing', 'Marketing', '#8b5cf6', 'megaphone', S1 + GAP * 2, Y, {
        systemPrompt: 'Draft personalised outreach emails using prospect intel and financial context',
      }),
      specialist('n4', 'productivity', 'Productivity', '#64748b', 'check-square', S1 + GAP * 3, Y, {
        systemPrompt: 'Compile final daily brief with prospect summaries and outreach drafts',
      }),
      specialist('n5', 'gmail', 'Gmail', '#ea4335', 'mail', S1 + GAP * 4, Y, {
        systemPrompt: 'Email compiled brief to sales team',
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

// ---------------------------------------------------------------------------
// Template 4 — Content to Publish Pipeline (connector: Webhook)
// ---------------------------------------------------------------------------

const contentToPublishPipeline: WorkflowTemplate = {
  id: 'content-to-publish-pipeline',
  name: 'Content to Publish Pipeline',
  description: 'From brief to publish-ready content, delivered via CMS webhook',
  triggerType: 'chat',
  pluginIds: ['marketing', 'design', 'webhook'],
  canvas: {
    nodes: [
      trigger('t1', 'chat', TX, Y),
      specialist('n1', 'marketing', 'Marketing', '#8b5cf6', 'megaphone', S1, Y, {
        systemPrompt: 'Draft content from the brief — blog post, social copy, or landing page',
      }),
      specialist('n2', 'design', 'Design', '#ec4899', 'palette', S1 + GAP, Y, {
        systemPrompt: 'Critique the content for visual hierarchy, readability, and brand alignment',
      }),
      specialist('n3', 'marketing', 'Marketing', '#8b5cf6', 'megaphone', S1 + GAP * 2, Y, {
        systemPrompt: 'SEO audit — keyword density, meta tags, heading structure, readability score',
      }),
      specialist('n4', 'productivity', 'Productivity', '#64748b', 'check-square', S1 + GAP * 3, Y, {
        systemPrompt: 'Final formatting pass — clean markdown, heading levels, link validation',
      }),
      specialist('n5', 'webhook', 'Webhook', '#888780', 'webhook', S1 + GAP * 4, Y, {
        systemPrompt: 'POST final content to CMS webhook',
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

// ---------------------------------------------------------------------------
// Template 5 — Contract Intake & Review (connector: Gmail)
// ---------------------------------------------------------------------------

const contractIntakeReview: WorkflowTemplate = {
  id: 'contract-intake-review',
  name: 'Contract Intake & Review',
  description: 'Intake contracts, assess legal + compliance risk, notify legal team via Gmail',
  triggerType: 'webhook',
  pluginIds: ['legal', 'operations', 'finance', 'gmail'],
  canvas: {
    nodes: [
      trigger('t1', 'webhook', TX, Y, 'Document Upload Webhook'),
      specialist('n1', 'legal', 'Legal', '#78716c', 'scale', S1, Y, {
        systemPrompt: 'Triage contract clauses — NDA, liability caps, IP assignment. Score risk: RED, YELLOW, GREEN',
        lookAheadEnabled: true,
        lookAheadInstruction: 'Only continue if risk score is RED or YELLOW',
      }),
      specialist('n2', 'operations', 'Operations', '#64748b', 'settings-2', S1 + GAP, Y, {
        systemPrompt: 'Check contract against internal compliance policies and regulatory requirements',
      }),
      specialist('n3', 'finance', 'Finance', '#14b8a6', 'calculator', S1 + GAP * 2, Y, {
        systemPrompt: 'Assess budget impact — payment terms, penalties, total contract value',
      }),
      specialist('n4', 'productivity', 'Productivity', '#64748b', 'check-square', S1 + GAP * 3, Y, {
        systemPrompt: 'Compile risk summary with legal, compliance, and budget findings',
      }),
      specialist('n5', 'gmail', 'Gmail', '#ea4335', 'mail', S1 + GAP * 4, Y, {
        systemPrompt: 'Notify legal team with risk summary',
      }),
    ],
    edges: [
      edge('t1', 'n1'),
      edge('n1', 'n2', 'Only continue if risk score is RED or YELLOW'),
      edge('n2', 'n3'),
      edge('n3', 'n4'),
      edge('n4', 'n5', 'Only if risk is RED'),
    ],
  },
}

// ---------------------------------------------------------------------------
// Template 6 — Product Launch Readiness (connector: Slack)
// ---------------------------------------------------------------------------

const productLaunchReadiness: WorkflowTemplate = {
  id: 'product-launch-readiness',
  name: 'Product Launch Readiness',
  description: 'From PRD to launch-ready — technical, design, marketing, notify Slack',
  triggerType: 'chat',
  pluginIds: ['product-management', 'engineering', 'design', 'marketing', 'legal', 'slack'],
  canvas: {
    nodes: [
      trigger('t1', 'chat', TX, Y),
      specialist('n1', 'product-management', 'Product Management', '#e11d48', 'layout-grid', S1, Y, {
        systemPrompt: 'Structure the PRD — user stories, acceptance criteria, success metrics',
      }),
      specialist('n2', 'engineering', 'Engineering', '#6366f1', 'wrench', S1 + GAP, Y, {
        systemPrompt: 'Technical feasibility assessment — architecture, dependencies, effort estimate',
      }),
      specialist('n3', 'design', 'Design', '#ec4899', 'palette', S1 + GAP * 2, Y, {
        systemPrompt: 'UX audit — user flow gaps, accessibility, design system alignment',
      }),
      specialist('n4', 'marketing', 'Marketing', '#8b5cf6', 'megaphone', S1 + GAP * 3, Y, {
        systemPrompt: 'Go-to-market plan — positioning, channels, launch timeline, messaging',
      }),
      specialist('n5', 'legal', 'Legal', '#78716c', 'scale', S1 + GAP * 4, Y, {
        systemPrompt: 'Claims check — marketing claims, regulatory compliance, terms of service',
      }),
      specialist('n6', 'slack', 'Slack', '#4A154B', 'message-square', S1 + GAP * 5, Y, {
        systemPrompt: 'Notify #product channel — launch readiness complete',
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

// ---------------------------------------------------------------------------
// Template 7 — Ad Campaign Pipeline (connector: Gmail)
// ---------------------------------------------------------------------------

const adCampaignPipeline: WorkflowTemplate = {
  id: 'ad-campaign-pipeline',
  name: 'Ad Campaign Pipeline',
  description: 'Generate ad copy variations, build A/B test plan, email to team',
  triggerType: 'chat',
  pluginIds: ['ad-copywriter', 'marketing'],
  canvas: {
    nodes: [
      trigger('t1', 'chat', TX, Y),
      specialist('n1', 'ad-copywriter', 'Ad Copywriter', '#0ea5e9', 'megaphone', S1, Y, {
        systemPrompt: 'Write 3 ad copy variations — headline, body, CTA',
      }),
      specialist('n2', 'marketing', 'Marketing', '#8b5cf6', 'megaphone', S1 + GAP, Y, {
        systemPrompt: 'A/B test plan for the 3 variations — hypothesis, metrics, sample size',
      }),
      specialist('n3', 'gmail', 'Gmail', '#ea4335', 'mail', S1 + GAP * 2, Y, {
        systemPrompt: 'Email copy variations and A/B plan to team',
      }),
    ],
    edges: [
      edge('t1', 'n1'),
      edge('n1', 'n2'),
      edge('n2', 'n3'),
    ],
  },
}

// ---------------------------------------------------------------------------
// Template 8 — Newsletter Production (connector: Mailchimp)
// ---------------------------------------------------------------------------

const newsletterProduction: WorkflowTemplate = {
  id: 'newsletter-production',
  name: 'Newsletter Production',
  description: 'Draft, SEO-audit, and send newsletters via Mailchimp',
  triggerType: 'chat',
  pluginIds: ['newsletter-writer', 'seo-writer', 'marketing'],
  canvas: {
    nodes: [
      trigger('t1', 'chat', TX, Y),
      specialist('n1', 'newsletter-writer', 'Newsletter Writer', '#0ea5e9', 'newspaper', S1, Y, {
        systemPrompt: 'Draft newsletter from the topic/brief',
      }),
      specialist('n2', 'seo-writer', 'SEO Writer', '#0ea5e9', 'search', S1 + GAP, Y, {
        systemPrompt: 'SEO audit — subject line, keywords, readability',
      }),
      specialist('n3', 'marketing', 'Marketing', '#8b5cf6', 'megaphone', S1 + GAP * 2, Y, {
        systemPrompt: 'Final edit — tone, brand voice, CTA check',
      }),
      specialist('n4', 'mailchimp', 'Mailchimp', '#ffe01b', 'send', S1 + GAP * 3, Y, {
        systemPrompt: 'Create Mailchimp campaign with final content',
      }),
    ],
    edges: [
      edge('t1', 'n1'),
      edge('n1', 'n2'),
      edge('n2', 'n3'),
      edge('n3', 'n4'),
    ],
  },
}

// ---------------------------------------------------------------------------
// Template 9 — Blog → Social Distribution (connector: Gmail)
// Fan-out from blog-writer to 3 social specialists, fan-in to Gmail
// ---------------------------------------------------------------------------

const blogToSocialDistribution: WorkflowTemplate = {
  id: 'blog-to-social-distribution',
  name: 'Blog → Social Distribution',
  description: 'Repurpose a blog post for LinkedIn, X/Twitter, and Instagram — email for review',
  triggerType: 'webhook',
  pluginIds: ['blog-writer', 'linkedin-copy', 'twitter-copy', 'instagram-copy'],
  canvas: {
    nodes: [
      trigger('t1', 'webhook', TX, 240, 'New blog post'),
      specialist('n1', 'blog-writer', 'Blog Writer', '#0ea5e9', 'pen-line', S1, 240, {
        systemPrompt: 'Extract key insights, create repurposing brief',
      }),
      specialist('n2', 'linkedin-copy', 'LinkedIn Copy', '#ec4899', 'linkedin', S1 + GAP, 80, {
        systemPrompt: 'Write LinkedIn post from insights brief',
      }),
      specialist('n3', 'twitter-copy', 'Twitter Copy', '#ec4899', 'twitter', S1 + GAP, 240, {
        systemPrompt: 'Write X/Twitter thread from insights brief',
      }),
      specialist('n4', 'instagram-copy', 'Instagram Copy', '#ec4899', 'instagram', S1 + GAP, 400, {
        systemPrompt: 'Write Instagram caption from insights brief',
      }),
      specialist('n5', 'gmail', 'Gmail', '#ea4335', 'mail', S1 + GAP * 2, 240, {
        systemPrompt: 'Email all social copy for review and scheduling',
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

// ---------------------------------------------------------------------------
// Template 10 — Press Release Pipeline (connector: Gmail draft)
// ---------------------------------------------------------------------------

const pressReleasePipeline: WorkflowTemplate = {
  id: 'press-release-pipeline',
  name: 'Press Release Pipeline',
  description: 'Draft press release, pitch emails, score outlets — create Gmail drafts',
  triggerType: 'chat',
  pluginIds: ['press-release', 'marketing', 'sales'],
  canvas: {
    nodes: [
      trigger('t1', 'chat', TX, Y),
      specialist('n1', 'press-release', 'Press Release', '#0ea5e9', 'file-badge', S1, Y, {
        systemPrompt: 'Write press release from story brief',
      }),
      specialist('n2', 'marketing', 'Marketing', '#8b5cf6', 'megaphone', S1 + GAP, Y, {
        systemPrompt: 'Write 3 personalised media pitch emails',
      }),
      specialist('n3', 'sales', 'Sales', '#3b82f6', 'handshake', S1 + GAP * 2, Y, {
        systemPrompt: 'Research and score target journalists/outlets',
      }),
      specialist('n4', 'gmail', 'Gmail', '#ea4335', 'mail', S1 + GAP * 3, Y, {
        systemPrompt: 'Create Gmail drafts for each pitch — do not send',
      }),
    ],
    edges: [
      edge('t1', 'n1'),
      edge('n1', 'n2'),
      edge('n2', 'n3'),
      edge('n3', 'n4', 'Create drafts only — do not auto-send'),
    ],
  },
}

// ---------------------------------------------------------------------------
// Template 11 — E-Commerce Email Flows (connector: Klaviyo)
// Fan-out from welcome sequence to cart + upsell, fan-in to Klaviyo
// ---------------------------------------------------------------------------

const ecommerceEmailFlows: WorkflowTemplate = {
  id: 'ecommerce-email-flows',
  name: 'E-Commerce Email Flows',
  description: 'Welcome, abandoned cart, and upsell sequences — push to Klaviyo',
  triggerType: 'webhook',
  pluginIds: ['email-copywriter', 'marketing'],
  canvas: {
    nodes: [
      trigger('t1', 'webhook', TX, Y, 'New product added'),
      specialist('n1', 'email-copywriter', 'Email Copywriter', '#0ea5e9', 'mail', S1, Y, {
        systemPrompt: 'Write 3-email welcome sequence for new product',
      }),
      specialist('n2', 'marketing', 'Marketing', '#8b5cf6', 'megaphone', S1 + GAP, 80, {
        systemPrompt: 'Write abandoned cart sequence (3 emails) with urgency ladder',
      }),
      specialist('n3', 'email-copywriter', 'Email Copywriter', '#0ea5e9', 'mail', S1 + GAP, 320, {
        systemPrompt: 'Write upsell email for 7 days post-purchase',
      }),
      specialist('n4', 'klaviyo', 'Klaviyo', '#1b5e20', 'send', S1 + GAP * 2, Y, {
        systemPrompt: 'Create Klaviyo campaign with all email sequences',
      }),
    ],
    edges: [
      edge('t1', 'n1'),
      edge('n1', 'n2'),
      edge('n1', 'n3'),
      edge('n2', 'n4'),
      edge('n3', 'n4'),
    ],
  },
}

// ---------------------------------------------------------------------------
// Registry
// ---------------------------------------------------------------------------

export const WORKFLOW_TEMPLATES: WorkflowTemplate[] = [
  codeReviewPipeline,
  supportTriageResponder,
  salesIntelligenceDaily,
  contentToPublishPipeline,
  contractIntakeReview,
  productLaunchReadiness,
  adCampaignPipeline,
  newsletterProduction,
  blogToSocialDistribution,
  pressReleasePipeline,
  ecommerceEmailFlows,
]
