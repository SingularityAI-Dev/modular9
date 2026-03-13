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
// Template definitions — existing (updated with connector output nodes)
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
      specialist('n6', 'github', 'GitHub', '#24292e', 'github', S1 + GAP * 5, Y),
    ],
    edges: [
      edge('t1', 'n1'),
      edge('n1', 'n2'),
      edge('n2', 'n3'),
      edge('n3', 'n4'),
      edge('n4', 'n5', 'Block if OWASP critical findings present'),
      edge('n5', 'n6'),
    ],
  },
}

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
      specialist('n4', 'slack', 'Slack', '#4A154B', 'message-square', S1 + GAP * 3, Y),
    ],
    edges: [
      edge('t1', 'n1'),
      edge('n1', 'n2', 'Skip if severity is LOW'),
      edge('n2', 'n3'),
      edge('n1', 'n3'), // direct path for LOW severity
      edge('n3', 'n4'),
    ],
  },
}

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
      specialist('n4', 'gmail', 'Gmail', '#ea4335', 'mail', S1 + GAP * 3, Y),
    ],
    edges: [
      edge('t1', 'n1'),
      edge('n1', 'n2'),
      edge('n2', 'n3'),
      edge('n3', 'n4'),
    ],
  },
}

const contentToPublishPipeline: WorkflowTemplate = {
  id: 'content-to-publish-pipeline',
  name: 'Content to Publish Pipeline',
  description: 'From brief to publish-ready content, delivered to Notion',
  triggerType: 'chat',
  pluginIds: ['marketing', 'design', 'notion'],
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
      specialist('n4', 'notion', 'Notion', '#374151', 'file-text', S1 + GAP * 3, Y),
    ],
    edges: [
      edge('t1', 'n1'),
      edge('n1', 'n2'),
      edge('n2', 'n3'),
      edge('n3', 'n4'),
    ],
  },
}

const contractIntakeReview: WorkflowTemplate = {
  id: 'contract-intake-review',
  name: 'Contract Intake & Review',
  description: 'Intake contracts, assess legal + compliance risk, alert via Slack',
  triggerType: 'webhook',
  pluginIds: ['legal', 'operations', 'finance', 'slack'],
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
      specialist('n4', 'slack', 'Slack', '#4A154B', 'message-square', S1 + GAP * 3, Y),
    ],
    edges: [
      edge('t1', 'n1'),
      edge('n1', 'n2', 'Only continue if risk score is RED or YELLOW'),
      edge('n2', 'n3'),
      edge('n3', 'n4'),
    ],
  },
}

const productLaunchReadiness: WorkflowTemplate = {
  id: 'product-launch-readiness',
  name: 'Product Launch Readiness',
  description: 'From PRD to launch-ready — technical, design, marketing, delivered to Notion',
  triggerType: 'chat',
  pluginIds: ['product-management', 'engineering', 'design', 'marketing', 'legal', 'notion'],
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
      specialist('n6', 'notion', 'Notion', '#374151', 'file-text', S1 + GAP * 5, Y),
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
// Template definitions — Phase 1 additions
// ---------------------------------------------------------------------------

const adCampaignPipeline: WorkflowTemplate = {
  id: 'ad-campaign-pipeline',
  name: 'Ad Campaign Pipeline',
  description: 'Generate ad copy, refine positioning, review creative, deliver to Mailchimp',
  triggerType: 'chat',
  pluginIds: ['ad-copywriter', 'marketing', 'design', 'mailchimp'],
  canvas: {
    nodes: [
      trigger('t1', 'chat', TX, Y),
      specialist('n1', 'ad-copywriter', 'Ad Copywriter', '#0ea5e9', 'pen-line', S1, Y, {
        systemPrompt: 'Write ad copy variants — headline, body, CTA — for the target audience and platform',
      }),
      specialist('n2', 'marketing', 'Marketing', '#8b5cf6', 'megaphone', S1 + GAP, Y, {
        systemPrompt: 'Refine positioning and messaging — value prop clarity, audience alignment, competitive differentiation',
      }),
      specialist('n3', 'design', 'Design', '#ec4899', 'palette', S1 + GAP * 2, Y, {
        systemPrompt: 'Review creative direction — visual hierarchy, brand consistency, CTA prominence',
      }),
      specialist('n4', 'mailchimp', 'Mailchimp', '#ffe01b', 'send', S1 + GAP * 3, Y),
    ],
    edges: [
      edge('t1', 'n1'),
      edge('n1', 'n2'),
      edge('n2', 'n3'),
      edge('n3', 'n4'),
    ],
  },
}

const newsletterProduction: WorkflowTemplate = {
  id: 'newsletter-production',
  name: 'Newsletter Production',
  description: 'Write, optimize, and send newsletters via SendGrid',
  triggerType: 'chat',
  pluginIds: ['newsletter-writer', 'seo-writer', 'email-copywriter', 'sendgrid'],
  canvas: {
    nodes: [
      trigger('t1', 'chat', TX, Y),
      specialist('n1', 'newsletter-writer', 'Newsletter Writer', '#0ea5e9', 'pen-line', S1, Y, {
        systemPrompt: 'Draft the newsletter body — engaging narrative, key takeaways, audience-appropriate tone',
      }),
      specialist('n2', 'seo-writer', 'SEO Writer', '#0ea5e9', 'pen-line', S1 + GAP, Y, {
        systemPrompt: 'Optimize for web publication — keyword placement, meta description, heading structure',
      }),
      specialist('n3', 'email-copywriter', 'Email Copywriter', '#0ea5e9', 'pen-line', S1 + GAP * 2, Y, {
        systemPrompt: 'Craft subject line, preview text, and CTA — optimise for open rate and click-through',
      }),
      specialist('n4', 'sendgrid', 'SendGrid', '#1a82e2', 'send', S1 + GAP * 3, Y),
    ],
    edges: [
      edge('t1', 'n1'),
      edge('n1', 'n2'),
      edge('n2', 'n3'),
      edge('n3', 'n4'),
    ],
  },
}

const blogToSocialDistribution: WorkflowTemplate = {
  id: 'blog-to-social-distribution',
  name: 'Blog → Social Distribution',
  description: 'Write a blog post, repurpose for Twitter, LinkedIn, and Instagram, deliver via webhook',
  triggerType: 'chat',
  pluginIds: ['blog-writer', 'twitter-copy', 'linkedin-copy', 'instagram-copy', 'webhook'],
  canvas: {
    nodes: [
      trigger('t1', 'chat', TX, Y),
      specialist('n1', 'blog-writer', 'Blog Writer', '#0ea5e9', 'pen-line', S1, Y, {
        systemPrompt: 'Write a complete blog post from the brief — structured with intro, body sections, conclusion',
      }),
      // Fan-out: three social platforms in parallel
      specialist('n2', 'twitter-copy', 'Twitter Copy', '#ec4899', 'share-2', S1 + GAP, Y - 160, {
        systemPrompt: 'Repurpose the blog post into a Twitter thread — hook, key points, CTA',
      }),
      specialist('n3', 'linkedin-copy', 'LinkedIn Copy', '#ec4899', 'share-2', S1 + GAP, Y, {
        systemPrompt: 'Repurpose the blog post into a LinkedIn post — professional tone, insight-led, engagement hook',
      }),
      specialist('n4', 'instagram-copy', 'Instagram Copy', '#ec4899', 'share-2', S1 + GAP, Y + 160, {
        systemPrompt: 'Repurpose the blog post into Instagram carousel copy — short slides, visual-first, hashtags',
      }),
      // Fan-in: webhook collects all outputs
      specialist('n5', 'webhook', 'Webhook', '#888780', 'webhook', S1 + GAP * 2, Y),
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

const pressReleasePipeline: WorkflowTemplate = {
  id: 'press-release-pipeline',
  name: 'Press Release Pipeline',
  description: 'Draft, legal-check, and distribute press releases via Gmail + Slack',
  triggerType: 'webhook',
  pluginIds: ['press-release', 'legal', 'marketing', 'gmail', 'slack'],
  canvas: {
    nodes: [
      trigger('t1', 'webhook', TX, Y, 'PR Brief Webhook'),
      specialist('n1', 'press-release', 'Press Release', '#0ea5e9', 'pen-line', S1, Y, {
        systemPrompt: 'Draft a press release — headline, dateline, body, boilerplate, media contact',
      }),
      specialist('n2', 'legal', 'Legal', '#78716c', 'scale', S1 + GAP, Y, {
        systemPrompt: 'Review press release for legal compliance — claims accuracy, regulatory language, disclaimer requirements',
      }),
      specialist('n3', 'marketing', 'Marketing', '#8b5cf6', 'megaphone', S1 + GAP * 2, Y, {
        systemPrompt: 'Finalise distribution plan — media list, embargo timing, channel selection',
      }),
      // Fan-out: Gmail + Slack in parallel
      specialist('n4', 'gmail', 'Gmail', '#ea4335', 'mail', S1 + GAP * 3, Y - 160),
      specialist('n5', 'slack', 'Slack', '#4A154B', 'message-square', S1 + GAP * 3, Y + 160),
    ],
    edges: [
      edge('t1', 'n1'),
      edge('n1', 'n2'),
      edge('n2', 'n3', 'Block if legal flags unresolved claims'),
      edge('n3', 'n4'),
      edge('n3', 'n5'),
    ],
  },
}

const ecommerceEmailFlows: WorkflowTemplate = {
  id: 'ecommerce-email-flows',
  name: 'E-Commerce Email Flows',
  description: 'Generate e-commerce email copy and distribute to Mailchimp, Klaviyo, SendGrid',
  triggerType: 'webhook',
  pluginIds: ['email-copywriter', 'mailchimp', 'klaviyo', 'sendgrid'],
  canvas: {
    nodes: [
      trigger('t1', 'webhook', TX, Y, 'Order Event Webhook'),
      specialist('n1', 'email-copywriter', 'Email Copywriter', '#0ea5e9', 'pen-line', S1, Y, {
        systemPrompt: 'Write e-commerce email copy — abandoned cart, order confirmation, win-back, or upsell based on event type',
      }),
      // Fan-out: three email platforms in parallel
      specialist('n2', 'mailchimp', 'Mailchimp', '#ffe01b', 'send', S1 + GAP, Y - 160),
      specialist('n3', 'klaviyo', 'Klaviyo', '#1b5e20', 'send', S1 + GAP, Y),
      specialist('n4', 'sendgrid', 'SendGrid', '#1a82e2', 'send', S1 + GAP, Y + 160),
    ],
    edges: [
      edge('t1', 'n1'),
      edge('n1', 'n2'),
      edge('n1', 'n3'),
      edge('n1', 'n4'),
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
