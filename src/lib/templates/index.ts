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
// Template definitions
// ---------------------------------------------------------------------------

const codeReviewPipeline: WorkflowTemplate = {
  id: 'code-review-pipeline',
  name: 'Code Review Pipeline',
  description: 'Review PRs for security issues, generate tests, gate releases',
  triggerType: 'webhook',
  pluginIds: ['engineering', 'code-review', 'pr-review', 'test-writer', 'ship'],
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
    ],
    edges: [
      edge('t1', 'n1'),
      edge('n1', 'n2'),
      edge('n2', 'n3'),
      edge('n3', 'n4'),
      edge('n4', 'n5', 'Block if OWASP critical findings present'),
    ],
  },
}

const supportTriageResponder: WorkflowTemplate = {
  id: 'support-triage-responder',
  name: 'Support Triage & Responder',
  description: 'Triage tickets, check legal exposure, draft responses, log tasks',
  triggerType: 'webhook',
  pluginIds: ['customer-support', 'legal', 'productivity'],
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
      specialist('n4', 'productivity', 'Productivity', '#f59e0b', 'check-square', S1 + GAP * 3, Y, {
        systemPrompt: 'Create a Linear task summarising the ticket and resolution',
      }),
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
  description: 'Daily sales brief — prospect intel, financials, personalised outreach',
  triggerType: 'cron',
  pluginIds: ['sales', 'finance', 'marketing', 'productivity'],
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
      specialist('n4', 'productivity', 'Productivity', '#f59e0b', 'check-square', S1 + GAP * 3, Y, {
        systemPrompt: 'Compile morning briefing document with all prospect research and outreach drafts',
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

const contentToPublishPipeline: WorkflowTemplate = {
  id: 'content-to-publish-pipeline',
  name: 'Content to Publish Pipeline',
  description: 'From brief to publish-ready content with design and SEO review',
  triggerType: 'chat',
  pluginIds: ['marketing', 'design', 'productivity'],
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
      specialist('n4', 'productivity', 'Productivity', '#f59e0b', 'check-square', S1 + GAP * 3, Y, {
        systemPrompt: 'Create a Linear publish task with the final content and review notes',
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

const contractIntakeReview: WorkflowTemplate = {
  id: 'contract-intake-review',
  name: 'Contract Intake & Review',
  description: 'Intake contracts, assess legal + compliance risk, flag financial impact',
  triggerType: 'webhook',
  pluginIds: ['legal', 'operations', 'finance', 'productivity'],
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
      specialist('n4', 'productivity', 'Productivity', '#f59e0b', 'check-square', S1 + GAP * 3, Y, {
        systemPrompt: 'Create a Notion briefing with risk assessment, compliance notes, and budget impact',
      }),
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
  description: 'From PRD to launch-ready — technical, design, marketing, legal',
  triggerType: 'chat',
  pluginIds: ['product-management', 'engineering', 'design', 'marketing', 'legal'],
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
// Registry
// ---------------------------------------------------------------------------

export const WORKFLOW_TEMPLATES: WorkflowTemplate[] = [
  codeReviewPipeline,
  supportTriageResponder,
  salesIntelligenceDaily,
  contentToPublishPipeline,
  contractIntakeReview,
  productLaunchReadiness,
]
