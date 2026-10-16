/**
 * Workflow Templates — pre-wired workflow configs loadable with one click.
 *
 * Each template defines a complete workflow (trigger + specialist nodes + edges)
 * in the same format used by the canvas store and workflow save/load system.
 * To add a new template, append to WORKFLOW_TEMPLATES below.
 */

import type { Node, Edge } from '@xyflow/react'
import type { LogicSpec } from '@logic-md/core'
import type { KBRetrievalConfig } from '@/lib/knowledge-base/retriever'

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
    logicConfig?: LogicSpec
  }
): Node {
  const { logicConfig, ...settingsOverrides } = overrides ?? {}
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
      advancedSettings: { ...DEFAULT_SETTINGS, ...settingsOverrides },
      ...(logicConfig ? { logicConfig } : {}),
    },
  }
}

// ---------------------------------------------------------------------------
// Logic presets — reusable logicConfig fragments for template nodes
// ---------------------------------------------------------------------------

function logic(
  strategy: 'cot' | 'react' | 'tot' | 'got' | 'plan-execute',
  opts?: {
    maxIterations?: number
    inputs?: Array<{ name: string; type: string; required?: boolean; description?: string }>
    outputs?: Array<{ name: string; type: string; required?: boolean; description?: string; items?: Record<string, unknown> }>
    gates?: Array<{ name: string; check: string; severity?: 'error' | 'warning' | 'info'; on_fail?: 'retry' | 'escalate' | 'skip' | 'abort' | 'revise' }>
  }
): LogicSpec {
  const spec: LogicSpec = {
    spec_version: '1.0',
    name: `template-${strategy}`,
    reasoning: { strategy, max_iterations: opts?.maxIterations ?? 5 },
  }
  if (opts?.inputs || opts?.outputs) {
    spec.contracts = {}
    if (opts.inputs) spec.contracts.inputs = opts.inputs
    if (opts.outputs) spec.contracts.outputs = opts.outputs
  }
  if (opts?.gates) {
    spec.quality_gates = { pre_output: opts.gates }
  }
  return spec
}

/**
 * Phase 29 D-03 — produces a Node of type 'knowledgeBase' with a Phase-28-compatible
 * kbConfig data shape. Used only by the two KB templates (knowledge-qa-assistant,
 * research-with-memory). Default contextPosition = 'before' per Phase 28 D-04.
 *
 * RESEARCH Pitfall 1: contextPosition is REQUIRED in KBRetrievalConfig — must default it.
 */
function knowledgeBaseNode(
  id: string,
  x: number,
  y: number,
  kbConfigOverrides?: Partial<KBRetrievalConfig>,
): Node {
  return {
    id,
    type: 'knowledgeBase',
    position: { x, y },
    data: {
      pluginId: 'knowledge-base',
      pluginName: 'Knowledge Base',
      pluginColor: '#06b6d4',
      pluginIcon: 'database',
      status: 'idle',
      selectedKbName: null,
      kbConfig: {
        knowledgeBaseId: '',
        topK: 5,
        similarityThreshold: 0.7,
        contextPosition: 'before' as const,
        queryOverride: '',
        ...kbConfigOverrides,
      },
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
      specialist('n1', 'engineering', 'Engineering', '#6366f1', 'wrench', S1, Y, {
        logicConfig: logic('cot', {
          outputs: [{ name: 'analysis', type: 'string', required: true, description: 'Code analysis summary' }],
        }),
      }),
      specialist('n2', 'code-review', 'Code Review', '#eab308', 'scan-eye', S1 + GAP, Y, {
        logicConfig: logic('cot', {
          outputs: [
            { name: 'findings', type: 'array', required: true, description: 'List of code review findings' },
            { name: 'severity', type: 'string', required: true, description: 'Overall severity: critical, high, medium, low' },
          ],
          gates: [{ name: 'has-findings', check: '{{ output.findings.length > 0 }}', severity: 'warning', on_fail: 'skip' }],
        }),
      }),
      specialist('n3', 'pr-review', 'PR Review', '#84cc16', 'search-check', S1 + GAP * 2, Y, {
        logicConfig: logic('cot', {
          outputs: [{ name: 'recommendation', type: 'string', required: true, description: 'approve, request-changes, or reject' }],
        }),
      }),
      specialist('n4', 'test-writer', 'Test Writer', '#a3e635', 'flask-conical', S1 + GAP * 3, Y, {
        logicConfig: logic('plan-execute', {
          outputs: [{ name: 'tests', type: 'array', required: true, description: 'Generated test cases' }],
          gates: [{ name: 'tests-generated', check: '{{ output.tests.length > 0 }}', severity: 'error', on_fail: 'retry' }],
        }),
      }),
      specialist('n5', 'ship', 'Ship', '#f97316', 'rocket', S1 + GAP * 4, Y, {
        lookAheadEnabled: true,
        lookAheadInstruction: 'Block release if OWASP critical findings are present in upstream output',
        logicConfig: logic('cot', {
          outputs: [{ name: 'decision', type: 'string', required: true, description: 'ship or block' }],
          gates: [{ name: 'no-critical', check: '{{ output.decision !== "block" }}', severity: 'error', on_fail: 'escalate' }],
        }),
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
        logicConfig: logic('cot', {
          outputs: [
            { name: 'severity', type: 'string', required: true, description: 'CRITICAL, HIGH, MEDIUM, or LOW' },
            { name: 'category', type: 'string', required: true, description: 'Issue category' },
          ],
          gates: [{ name: 'valid-severity', check: '{{ ["CRITICAL","HIGH","MEDIUM","LOW"].includes(output.severity) }}', severity: 'error', on_fail: 'retry' }],
        }),
      }),
      specialist('n2', 'legal', 'Legal', '#78716c', 'scale', S1 + GAP, Y, {
        logicConfig: logic('cot', {
          outputs: [{ name: 'legal_exposure', type: 'string', required: true, description: 'Legal risk assessment' }],
        }),
      }),
      specialist('n3', 'customer-support', 'Customer Support', '#f97316', 'headphones', S1 + GAP * 2, Y, {
        systemPrompt: 'Draft a professional response based on triage and legal review',
        logicConfig: logic('cot', {
          outputs: [{ name: 'response', type: 'string', required: true, description: 'Customer-facing response' }],
          gates: [{ name: 'response-length', check: '{{ output.response.length > 50 }}', severity: 'warning', on_fail: 'retry' }],
        }),
      }),
      specialist('n4', 'customer-support', 'Customer Support', '#f97316', 'headphones', S1 + GAP * 3, Y, {
        systemPrompt: 'Format response and prepare resolution summary',
        logicConfig: logic('cot'),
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
        logicConfig: logic('react', {
          outputs: [{ name: 'prospects', type: 'array', required: true, description: 'Researched prospect profiles' }],
          gates: [{ name: 'has-prospects', check: '{{ output.prospects.length > 0 }}', severity: 'error', on_fail: 'retry' }],
        }),
      }),
      specialist('n2', 'finance', 'Finance', '#14b8a6', 'calculator', S1 + GAP, Y, {
        systemPrompt: 'Assess financial health of each prospect company — revenue, funding, risk signals',
        logicConfig: logic('cot', {
          outputs: [{ name: 'assessments', type: 'array', required: true, description: 'Financial health assessments per prospect' }],
        }),
      }),
      specialist('n3', 'marketing', 'Marketing', '#8b5cf6', 'megaphone', S1 + GAP * 2, Y, {
        systemPrompt: 'Draft personalised outreach emails using prospect intel and financial context',
        logicConfig: logic('cot', {
          outputs: [{ name: 'emails', type: 'array', required: true, description: 'Personalised outreach email drafts' }],
          gates: [{ name: 'email-quality', check: '{{ output.emails.length > 0 }}', severity: 'error', on_fail: 'retry' }],
        }),
      }),
      specialist('n4', 'productivity', 'Productivity', '#64748b', 'check-square', S1 + GAP * 3, Y, {
        systemPrompt: 'Compile final daily brief with prospect summaries and outreach drafts',
        logicConfig: logic('cot'),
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
        logicConfig: logic('cot', {
          outputs: [{ name: 'content', type: 'string', required: true, description: 'Draft content' }],
          gates: [{ name: 'min-length', check: '{{ output.content.length > 200 }}', severity: 'warning', on_fail: 'retry' }],
        }),
      }),
      specialist('n2', 'design', 'Design', '#ec4899', 'palette', S1 + GAP, Y, {
        systemPrompt: 'Critique the content for visual hierarchy, readability, and brand alignment',
        logicConfig: logic('cot', {
          outputs: [
            { name: 'critique', type: 'string', required: true, description: 'Design critique' },
            { name: 'score', type: 'number', required: true, description: 'Quality score 1-10' },
          ],
          gates: [{ name: 'quality-bar', check: '{{ output.score >= 6 }}', severity: 'warning', on_fail: 'retry' }],
        }),
      }),
      specialist('n3', 'marketing', 'Marketing', '#8b5cf6', 'megaphone', S1 + GAP * 2, Y, {
        systemPrompt: 'SEO audit — keyword density, meta tags, heading structure, readability score',
        logicConfig: logic('cot', {
          outputs: [
            { name: 'seo_score', type: 'number', required: true, description: 'SEO score 0-100' },
            { name: 'recommendations', type: 'array', required: true, description: 'SEO improvement suggestions' },
          ],
        }),
      }),
      specialist('n4', 'productivity', 'Productivity', '#64748b', 'check-square', S1 + GAP * 3, Y, {
        systemPrompt: 'Final formatting pass — clean markdown, heading levels, link validation',
        logicConfig: logic('cot'),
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
        logicConfig: logic('cot', {
          outputs: [
            { name: 'risk_score', type: 'string', required: true, description: 'RED, YELLOW, or GREEN' },
            { name: 'clauses', type: 'array', required: true, description: 'Flagged contract clauses' },
          ],
          gates: [{ name: 'valid-risk', check: '{{ ["RED","YELLOW","GREEN"].includes(output.risk_score) }}', severity: 'error', on_fail: 'retry' }],
        }),
      }),
      specialist('n2', 'operations', 'Operations', '#64748b', 'settings-2', S1 + GAP, Y, {
        systemPrompt: 'Check contract against internal compliance policies and regulatory requirements',
        logicConfig: logic('cot', {
          outputs: [{ name: 'compliance_issues', type: 'array', required: true, description: 'Compliance gaps found' }],
        }),
      }),
      specialist('n3', 'finance', 'Finance', '#14b8a6', 'calculator', S1 + GAP * 2, Y, {
        systemPrompt: 'Assess budget impact — payment terms, penalties, total contract value',
        logicConfig: logic('cot', {
          outputs: [
            { name: 'total_value', type: 'number', required: true, description: 'Total contract value' },
            { name: 'risk_factors', type: 'array', required: true, description: 'Financial risk factors' },
          ],
        }),
      }),
      specialist('n4', 'productivity', 'Productivity', '#64748b', 'check-square', S1 + GAP * 3, Y, {
        systemPrompt: 'Compile risk summary with legal, compliance, and budget findings',
        logicConfig: logic('cot'),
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
        logicConfig: logic('plan-execute', {
          outputs: [
            { name: 'user_stories', type: 'array', required: true, description: 'User stories with acceptance criteria' },
            { name: 'success_metrics', type: 'array', required: true, description: 'Measurable success metrics' },
          ],
        }),
      }),
      specialist('n2', 'engineering', 'Engineering', '#6366f1', 'wrench', S1 + GAP, Y, {
        systemPrompt: 'Technical feasibility assessment — architecture, dependencies, effort estimate',
        logicConfig: logic('cot', {
          outputs: [
            { name: 'feasibility', type: 'string', required: true, description: 'go, conditional, or no-go' },
            { name: 'effort_days', type: 'number', required: true, description: 'Estimated effort in days' },
          ],
        }),
      }),
      specialist('n3', 'design', 'Design', '#ec4899', 'palette', S1 + GAP * 2, Y, {
        systemPrompt: 'UX audit — user flow gaps, accessibility, design system alignment',
        logicConfig: logic('cot', {
          outputs: [{ name: 'ux_issues', type: 'array', required: true, description: 'UX gaps and recommendations' }],
        }),
      }),
      specialist('n4', 'marketing', 'Marketing', '#8b5cf6', 'megaphone', S1 + GAP * 3, Y, {
        systemPrompt: 'Go-to-market plan — positioning, channels, launch timeline, messaging',
        logicConfig: logic('plan-execute', {
          outputs: [
            { name: 'positioning', type: 'string', required: true, description: 'Product positioning statement' },
            { name: 'channels', type: 'array', required: true, description: 'Launch channels' },
            { name: 'timeline', type: 'array', required: true, description: 'Launch timeline milestones' },
          ],
        }),
      }),
      specialist('n5', 'legal', 'Legal', '#78716c', 'scale', S1 + GAP * 4, Y, {
        systemPrompt: 'Claims check — marketing claims, regulatory compliance, terms of service',
        logicConfig: logic('cot', {
          outputs: [{ name: 'flagged_claims', type: 'array', required: true, description: 'Claims needing revision' }],
          gates: [{ name: 'no-violations', check: '{{ output.flagged_claims.length === 0 }}', severity: 'warning', on_fail: 'escalate' }],
        }),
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
        logicConfig: logic('tot', {
          maxIterations: 3,
          outputs: [{ name: 'variations', type: 'array', required: true, description: '3 ad copy variations' }],
          gates: [{ name: 'three-variations', check: '{{ output.variations.length >= 3 }}', severity: 'error', on_fail: 'retry' }],
        }),
      }),
      specialist('n2', 'marketing', 'Marketing', '#8b5cf6', 'megaphone', S1 + GAP, Y, {
        systemPrompt: 'A/B test plan for the 3 variations — hypothesis, metrics, sample size',
        logicConfig: logic('cot', {
          outputs: [{ name: 'test_plan', type: 'object', required: true, description: 'A/B test plan with hypothesis and metrics' }],
        }),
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
        logicConfig: logic('cot', {
          outputs: [
            { name: 'subject_line', type: 'string', required: true, description: 'Email subject line' },
            { name: 'body', type: 'string', required: true, description: 'Newsletter body content' },
          ],
        }),
      }),
      specialist('n2', 'seo-writer', 'SEO Writer', '#0ea5e9', 'search', S1 + GAP, Y, {
        systemPrompt: 'SEO audit — subject line, keywords, readability',
        logicConfig: logic('cot', {
          outputs: [{ name: 'seo_score', type: 'number', required: true, description: 'SEO score 0-100' }],
          gates: [{ name: 'seo-pass', check: '{{ output.seo_score >= 60 }}', severity: 'warning', on_fail: 'retry' }],
        }),
      }),
      specialist('n3', 'marketing', 'Marketing', '#8b5cf6', 'megaphone', S1 + GAP * 2, Y, {
        systemPrompt: 'Final edit — tone, brand voice, CTA check',
        logicConfig: logic('cot'),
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
        logicConfig: logic('cot', {
          outputs: [
            { name: 'insights', type: 'array', required: true, description: 'Key insights from blog post' },
            { name: 'brief', type: 'string', required: true, description: 'Repurposing brief for social channels' },
          ],
        }),
      }),
      specialist('n2', 'linkedin-copy', 'LinkedIn Copy', '#ec4899', 'linkedin', S1 + GAP, 80, {
        systemPrompt: 'Write LinkedIn post from insights brief',
        logicConfig: logic('cot', {
          outputs: [{ name: 'post', type: 'string', required: true, description: 'LinkedIn post' }],
          gates: [{ name: 'length-check', check: '{{ output.post.length <= 3000 }}', severity: 'warning', on_fail: 'retry' }],
        }),
      }),
      specialist('n3', 'twitter-copy', 'Twitter Copy', '#ec4899', 'twitter', S1 + GAP, 240, {
        systemPrompt: 'Write X/Twitter thread from insights brief',
        logicConfig: logic('cot', {
          outputs: [{ name: 'thread', type: 'array', required: true, description: 'Twitter thread tweets' }],
          gates: [{ name: 'tweet-length', check: '{{ output.thread.every(t => t.length <= 280) }}', severity: 'error', on_fail: 'retry' }],
        }),
      }),
      specialist('n4', 'instagram-copy', 'Instagram Copy', '#ec4899', 'instagram', S1 + GAP, 400, {
        systemPrompt: 'Write Instagram caption from insights brief',
        logicConfig: logic('cot', {
          outputs: [
            { name: 'caption', type: 'string', required: true, description: 'Instagram caption' },
            { name: 'hashtags', type: 'array', required: true, description: 'Relevant hashtags' },
          ],
        }),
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
        logicConfig: logic('cot', {
          outputs: [{ name: 'press_release', type: 'string', required: true, description: 'Formatted press release' }],
          gates: [{ name: 'min-length', check: '{{ output.press_release.length > 500 }}', severity: 'warning', on_fail: 'retry' }],
        }),
      }),
      specialist('n2', 'marketing', 'Marketing', '#8b5cf6', 'megaphone', S1 + GAP, Y, {
        systemPrompt: 'Write 3 personalised media pitch emails',
        logicConfig: logic('tot', {
          maxIterations: 3,
          outputs: [{ name: 'pitches', type: 'array', required: true, description: 'Personalised pitch emails' }],
          gates: [{ name: 'three-pitches', check: '{{ output.pitches.length >= 3 }}', severity: 'error', on_fail: 'retry' }],
        }),
      }),
      specialist('n3', 'sales', 'Sales', '#3b82f6', 'handshake', S1 + GAP * 2, Y, {
        systemPrompt: 'Research and score target journalists/outlets',
        logicConfig: logic('react', {
          outputs: [{ name: 'targets', type: 'array', required: true, description: 'Scored journalist/outlet targets' }],
        }),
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
        logicConfig: logic('plan-execute', {
          outputs: [{ name: 'sequence', type: 'array', required: true, description: '3-email welcome sequence' }],
          gates: [{ name: 'three-emails', check: '{{ output.sequence.length >= 3 }}', severity: 'error', on_fail: 'retry' }],
        }),
      }),
      specialist('n2', 'marketing', 'Marketing', '#8b5cf6', 'megaphone', S1 + GAP, 80, {
        systemPrompt: 'Write abandoned cart sequence (3 emails) with urgency ladder',
        logicConfig: logic('plan-execute', {
          outputs: [{ name: 'cart_sequence', type: 'array', required: true, description: 'Abandoned cart email sequence' }],
          gates: [{ name: 'urgency-ladder', check: '{{ output.cart_sequence.length >= 3 }}', severity: 'error', on_fail: 'retry' }],
        }),
      }),
      specialist('n3', 'email-copywriter', 'Email Copywriter', '#0ea5e9', 'mail', S1 + GAP, 320, {
        systemPrompt: 'Write upsell email for 7 days post-purchase',
        logicConfig: logic('cot', {
          outputs: [{ name: 'upsell_email', type: 'string', required: true, description: 'Upsell email content' }],
        }),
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
// Template 12 — Security Audit Pipeline (SecurityPack)
// Full-chain: scan code → scan deps → detect secrets → threat model → notify
// ---------------------------------------------------------------------------

const securityAuditPipeline: WorkflowTemplate = {
  id: 'security-audit-pipeline',
  name: 'Security Audit Pipeline',
  description: 'Full security scan — code audit, dependency check, secret detection, threat model, Slack alert',
  triggerType: 'webhook',
  pluginIds: ['security-auditor', 'dependency-scanner', 'secrets-detector', 'threat-modeler', 'slack'],
  canvas: {
    nodes: [
      trigger('t1', 'webhook', TX, Y, 'CI/CD Pipeline Hook'),
      specialist('n1', 'security-auditor', 'Security Auditor', '#ef4444', 'shield-check', S1, Y, {
        systemPrompt: 'Perform OWASP Top 10 code review — map all findings to CWE IDs',
        logicConfig: logic('cot', {
          outputs: [
            { name: 'findings', type: 'array', required: true, description: 'OWASP findings with CWE IDs' },
            { name: 'critical_count', type: 'number', required: true, description: 'Number of critical findings' },
          ],
          gates: [{ name: 'audit-complete', check: '{{ output.findings.length >= 0 }}', severity: 'error', on_fail: 'retry' }],
        }),
      }),
      specialist('n2', 'dependency-scanner', 'Dependency Scanner', '#f97316', 'search-check', S1 + GAP, Y, {
        systemPrompt: 'Scan all dependencies for known CVEs — flag critical and high severity',
        logicConfig: logic('cot', {
          outputs: [
            { name: 'vulnerabilities', type: 'array', required: true, description: 'CVEs found in dependencies' },
            { name: 'critical_cves', type: 'number', required: true, description: 'Count of critical CVEs' },
          ],
        }),
      }),
      specialist('n3', 'secrets-detector', 'Secrets Detector', '#eab308', 'scan-eye', S1 + GAP * 2, Y, {
        systemPrompt: 'Scan for leaked API keys, tokens, passwords, and private keys in codebase',
        lookAheadEnabled: true,
        lookAheadInstruction: 'Block pipeline if any high-entropy secrets detected',
        logicConfig: logic('cot', {
          outputs: [
            { name: 'secrets_found', type: 'array', required: true, description: 'Detected secrets (redacted)' },
            { name: 'blocked', type: 'boolean', required: true, description: 'Whether pipeline should be blocked' },
          ],
          gates: [{ name: 'no-secrets', check: '{{ output.secrets_found.length === 0 }}', severity: 'error', on_fail: 'escalate' }],
        }),
      }),
      specialist('n4', 'threat-modeler', 'Threat Modeler', '#8b5cf6', 'shield-alert', S1 + GAP * 3, Y, {
        systemPrompt: 'Build STRIDE threat model from audit findings — prioritise by exploitability',
        logicConfig: logic('got', {
          outputs: [{ name: 'threat_model', type: 'object', required: true, description: 'STRIDE threat model' }],
        }),
      }),
      specialist('n5', 'slack', 'Slack', '#4A154B', 'message-square', S1 + GAP * 4, Y, {
        systemPrompt: 'Post security summary to #security channel — include severity counts and top 3 risks',
      }),
    ],
    edges: [
      edge('t1', 'n1'),
      edge('n1', 'n2'),
      edge('n2', 'n3', 'Block if critical CVE found'),
      edge('n3', 'n4'),
      edge('n4', 'n5'),
    ],
  },
}

// ---------------------------------------------------------------------------
// Template 13 — Data Pipeline Builder (DataPack)
// Design → Build → Debug → Validate
// ---------------------------------------------------------------------------

const dataPipelineBuilder: WorkflowTemplate = {
  id: 'data-pipeline-builder',
  name: 'Data Pipeline Builder',
  description: 'Design ETL pipeline, build transformations, debug issues, validate quality',
  triggerType: 'chat',
  pluginIds: ['data-engineer', 'data-pipeline-debugger', 'analytics-engineer', 'dataset-curator'],
  canvas: {
    nodes: [
      trigger('t1', 'chat', TX, Y),
      specialist('n1', 'data-engineer', 'Data Engineer', '#06b6d4', 'database', S1, Y, {
        systemPrompt: 'Design the ETL pipeline — define sources, transformations, destination, and SLA',
        logicConfig: logic('plan-execute', {
          outputs: [
            { name: 'pipeline_spec', type: 'object', required: true, description: 'ETL pipeline specification' },
            { name: 'sla', type: 'object', required: true, description: 'SLA definitions' },
          ],
        }),
      }),
      specialist('n2', 'data-pipeline-debugger', 'Pipeline Debugger', '#06b6d4', 'bug-off', S1 + GAP, Y, {
        systemPrompt: 'Review pipeline design for failure modes — missing error handling, schema drift, idempotency gaps',
        logicConfig: logic('cot', {
          outputs: [{ name: 'failure_modes', type: 'array', required: true, description: 'Identified failure modes' }],
          gates: [{ name: 'review-complete', check: '{{ output.failure_modes.length >= 0 }}', severity: 'error', on_fail: 'retry' }],
        }),
      }),
      specialist('n3', 'analytics-engineer', 'Analytics Engineer', '#06b6d4', 'bar-chart-3', S1 + GAP * 2, Y, {
        systemPrompt: 'Define downstream analytics models — dimensions, metrics, grain, freshness SLA',
        logicConfig: logic('cot', {
          outputs: [{ name: 'models', type: 'array', required: true, description: 'Analytics model definitions' }],
        }),
      }),
      specialist('n4', 'dataset-curator', 'Dataset Curator', '#06b6d4', 'layout-grid', S1 + GAP * 3, Y, {
        systemPrompt: 'Create data quality rules — completeness, uniqueness, referential integrity checks',
        logicConfig: logic('cot', {
          outputs: [{ name: 'quality_rules', type: 'array', required: true, description: 'Data quality validation rules' }],
          gates: [{ name: 'has-rules', check: '{{ output.quality_rules.length > 0 }}', severity: 'error', on_fail: 'retry' }],
        }),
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
// Template 14 — ML Model Review (DataPack + SecurityPack)
// Cross-pack: ML design → security review → compliance check
// ---------------------------------------------------------------------------

const mlModelReview: WorkflowTemplate = {
  id: 'ml-model-review',
  name: 'ML Model Review',
  description: 'Review ML model for bias, security, compliance — before deployment',
  triggerType: 'chat',
  pluginIds: ['ml-engineer', 'security-auditor', 'compliance-checker', 'slack'],
  canvas: {
    nodes: [
      trigger('t1', 'chat', TX, Y),
      specialist('n1', 'ml-engineer', 'ML Engineer', '#06b6d4', 'flask-conical', S1, Y, {
        systemPrompt: 'Review model architecture — training data quality, bias risks, performance metrics, interpretability',
        logicConfig: logic('cot', {
          outputs: [
            { name: 'bias_risks', type: 'array', required: true, description: 'Identified bias risks' },
            { name: 'performance_score', type: 'number', required: true, description: 'Model performance score 0-100' },
          ],
        }),
      }),
      specialist('n2', 'security-auditor', 'Security Auditor', '#ef4444', 'shield-check', S1 + GAP, Y, {
        systemPrompt: 'Assess model security — adversarial attack surface, data poisoning risk, inference API safety',
        logicConfig: logic('cot', {
          outputs: [{ name: 'security_risks', type: 'array', required: true, description: 'Model security risks' }],
          gates: [{ name: 'no-critical-risks', check: '{{ output.security_risks.filter(r => r.severity === "critical").length === 0 }}', severity: 'error', on_fail: 'escalate' }],
        }),
      }),
      specialist('n3', 'compliance-checker', 'Compliance Checker', '#f59e0b', 'clipboard-list', S1 + GAP * 2, Y, {
        systemPrompt: 'Check AI/ML regulatory compliance — EU AI Act risk level, GDPR data processing, bias audit requirements',
        logicConfig: logic('cot', {
          outputs: [
            { name: 'risk_level', type: 'string', required: true, description: 'EU AI Act risk classification' },
            { name: 'compliance_gaps', type: 'array', required: true, description: 'Regulatory compliance gaps' },
          ],
          gates: [{ name: 'compliance-clear', check: '{{ output.compliance_gaps.length === 0 }}', severity: 'warning', on_fail: 'escalate' }],
        }),
      }),
      specialist('n4', 'slack', 'Slack', '#4A154B', 'message-square', S1 + GAP * 3, Y, {
        systemPrompt: 'Post model review summary to #ml-ops — include go/no-go recommendation',
      }),
    ],
    edges: [
      edge('t1', 'n1'),
      edge('n1', 'n2'),
      edge('n2', 'n3'),
      edge('n3', 'n4', 'Only notify if compliance issues found'),
    ],
  },
}

// ---------------------------------------------------------------------------
// Template 15 — API Design & Ship (DevPack)
// Design → Architect → Document → Review → Ship
// ---------------------------------------------------------------------------

const apiDesignAndShip: WorkflowTemplate = {
  id: 'api-design-and-ship',
  name: 'API Design & Ship',
  description: 'Design API contract, architect backend, generate docs, review, and ship',
  triggerType: 'chat',
  pluginIds: ['api-designer', 'backend-architect', 'documentation-generator', 'code-review', 'ship'],
  canvas: {
    nodes: [
      trigger('t1', 'chat', TX, Y),
      specialist('n1', 'api-designer', 'API Designer', '#22c55e', 'plug', S1, Y, {
        systemPrompt: 'Design REST/GraphQL API — endpoints, request/response schemas, auth, rate limits, versioning',
        logicConfig: logic('plan-execute', {
          outputs: [
            { name: 'endpoints', type: 'array', required: true, description: 'API endpoint definitions' },
            { name: 'auth_scheme', type: 'string', required: true, description: 'Authentication scheme' },
          ],
        }),
      }),
      specialist('n2', 'backend-architect', 'Backend Architect', '#22c55e', 'server', S1 + GAP, Y, {
        systemPrompt: 'Architecture plan — service boundaries, database schema, caching strategy, error handling',
        logicConfig: logic('got', {
          outputs: [{ name: 'architecture', type: 'object', required: true, description: 'Architecture plan' }],
        }),
      }),
      specialist('n3', 'documentation-generator', 'Docs Generator', '#22c55e', 'book-open', S1 + GAP * 2, Y, {
        systemPrompt: 'Generate OpenAPI spec and developer documentation from the API design',
        logicConfig: logic('cot', {
          outputs: [{ name: 'openapi_spec', type: 'object', required: true, description: 'OpenAPI specification' }],
        }),
      }),
      specialist('n4', 'code-review', 'Code Review', '#eab308', 'scan-eye', S1 + GAP * 3, Y, {
        systemPrompt: 'Review API design for breaking changes, security gaps, and consistency issues',
        logicConfig: logic('cot', {
          outputs: [
            { name: 'breaking_changes', type: 'array', required: true, description: 'Breaking changes found' },
            { name: 'security_gaps', type: 'array', required: true, description: 'Security gaps found' },
          ],
          gates: [{ name: 'no-breaking', check: '{{ output.breaking_changes.length === 0 }}', severity: 'error', on_fail: 'escalate' }],
        }),
      }),
      specialist('n5', 'ship', 'Ship', '#f97316', 'rocket', S1 + GAP * 4, Y, {
        lookAheadEnabled: true,
        lookAheadInstruction: 'Block if breaking changes or critical security gaps found',
        logicConfig: logic('cot', {
          outputs: [{ name: 'decision', type: 'string', required: true, description: 'ship or block' }],
          gates: [{ name: 'ship-clear', check: '{{ output.decision === "ship" }}', severity: 'error', on_fail: 'escalate' }],
        }),
      }),
    ],
    edges: [
      edge('t1', 'n1'),
      edge('n1', 'n2'),
      edge('n2', 'n3'),
      edge('n3', 'n4'),
      edge('n4', 'n5', 'Block ship if breaking changes found'),
    ],
  },
}

// ---------------------------------------------------------------------------
// Template 16 — Cloud Infrastructure Review (BuildPack + SecurityPack)
// Architecture → Security → Cost → Notify (fan-out/fan-in)
// ---------------------------------------------------------------------------

const cloudInfraReview: WorkflowTemplate = {
  id: 'cloud-infra-review',
  name: 'Cloud Infrastructure Review',
  description: 'Review cloud architecture for security, cost, and reliability — alert on issues',
  triggerType: 'cron',
  pluginIds: ['cloud-architect', 'database-architect', 'security-auditor', 'devops-engineer', 'slack'],
  canvas: {
    nodes: [
      trigger('t1', 'cron', TX, Y, 'Weekly Monday 09:00'),
      specialist('n1', 'cloud-architect', 'Cloud Architect', '#ec4899', 'globe', S1, Y, {
        systemPrompt: 'Review cloud architecture — availability zones, auto-scaling, disaster recovery, network topology',
        logicConfig: logic('cot', {
          outputs: [{ name: 'architecture_issues', type: 'array', required: true, description: 'Architecture gaps and recommendations' }],
        }),
      }),
      specialist('n2', 'database-architect', 'Database Architect', '#ec4899', 'database', S1 + GAP, 80, {
        systemPrompt: 'Audit database layer — indexing, replication, backup strategy, connection pooling, query performance',
        logicConfig: logic('cot', {
          outputs: [{ name: 'db_findings', type: 'array', required: true, description: 'Database audit findings' }],
        }),
      }),
      specialist('n3', 'security-auditor', 'Security Auditor', '#ef4444', 'shield-check', S1 + GAP, 360, {
        systemPrompt: 'Security posture review — IAM policies, network ACLs, encryption at rest/transit, secrets management',
        logicConfig: logic('cot', {
          outputs: [
            { name: 'posture_score', type: 'number', required: true, description: 'Security posture score 0-100' },
            { name: 'critical_findings', type: 'array', required: true, description: 'Critical security findings' },
          ],
          gates: [{ name: 'posture-check', check: '{{ output.posture_score >= 50 }}', severity: 'warning', on_fail: 'escalate' }],
        }),
      }),
      specialist('n4', 'devops-engineer', 'DevOps Engineer', '#ec4899', 'server', S1 + GAP * 2, Y, {
        systemPrompt: 'Compile infrastructure health report — uptime, cost trends, capacity forecast, action items',
        logicConfig: logic('cot', {
          outputs: [{ name: 'health_report', type: 'object', required: true, description: 'Infrastructure health report' }],
        }),
      }),
      specialist('n5', 'slack', 'Slack', '#4A154B', 'message-square', S1 + GAP * 3, Y, {
        systemPrompt: 'Post weekly infra review to #platform-eng with priority action items',
      }),
    ],
    edges: [
      edge('t1', 'n1'),
      edge('n1', 'n2'),
      edge('n1', 'n3'),
      edge('n2', 'n4'),
      edge('n3', 'n4'),
      edge('n4', 'n5'),
    ],
  },
}

// ---------------------------------------------------------------------------
// Template 17 — SEO Content Machine (GrowthPack + ContentPack)
// Research → Write → Optimize → Distribute (fan-out)
// ---------------------------------------------------------------------------

const seoContentMachine: WorkflowTemplate = {
  id: 'seo-content-machine',
  name: 'SEO Content Machine',
  description: 'Keyword research, article writing, SEO optimization, and social distribution',
  triggerType: 'chat',
  pluginIds: ['seo-strategist', 'blog-writer', 'seo-writer', 'linkedin-copy', 'twitter-copy'],
  canvas: {
    nodes: [
      trigger('t1', 'chat', TX, 240),
      specialist('n1', 'seo-strategist', 'SEO Strategist', '#8b5cf6', 'search', S1, 240, {
        systemPrompt: 'Keyword research — find high-intent, low-competition keywords. Provide topic cluster and content brief',
        logicConfig: logic('react', {
          outputs: [
            { name: 'keywords', type: 'array', required: true, description: 'Target keywords with search volume and difficulty' },
            { name: 'content_brief', type: 'string', required: true, description: 'Content brief for article' },
          ],
          gates: [{ name: 'has-keywords', check: '{{ output.keywords.length > 0 }}', severity: 'error', on_fail: 'retry' }],
        }),
      }),
      specialist('n2', 'blog-writer', 'Blog Writer', '#0ea5e9', 'pen-line', S1 + GAP, 240, {
        systemPrompt: 'Write SEO-optimized article from brief — headings, internal link suggestions, meta description',
        logicConfig: logic('cot', {
          outputs: [
            { name: 'article', type: 'string', required: true, description: 'SEO-optimized article' },
            { name: 'meta_description', type: 'string', required: true, description: 'Meta description under 160 chars' },
          ],
          gates: [{ name: 'meta-length', check: '{{ output.meta_description.length <= 160 }}', severity: 'warning', on_fail: 'retry' }],
        }),
      }),
      specialist('n3', 'seo-writer', 'SEO Writer', '#0ea5e9', 'search', S1 + GAP * 2, 240, {
        systemPrompt: 'Final SEO pass — keyword density, heading structure, schema markup, readability score',
        logicConfig: logic('cot', {
          outputs: [{ name: 'seo_score', type: 'number', required: true, description: 'Final SEO score 0-100' }],
          gates: [{ name: 'seo-pass', check: '{{ output.seo_score >= 70 }}', severity: 'warning', on_fail: 'retry' }],
        }),
      }),
      specialist('n4', 'linkedin-copy', 'LinkedIn Copy', '#ec4899', 'linkedin', S1 + GAP * 3, 120, {
        systemPrompt: 'Write LinkedIn post promoting the article — hook, key insight, CTA to read',
        logicConfig: logic('cot', {
          outputs: [{ name: 'post', type: 'string', required: true, description: 'LinkedIn promotional post' }],
        }),
      }),
      specialist('n5', 'twitter-copy', 'Twitter Copy', '#ec4899', 'twitter', S1 + GAP * 3, 360, {
        systemPrompt: 'Write X/Twitter thread summarizing key points — 5 tweets with hook and CTA',
        logicConfig: logic('cot', {
          outputs: [{ name: 'thread', type: 'array', required: true, description: 'Twitter thread tweets' }],
          gates: [{ name: 'tweet-length', check: '{{ output.thread.every(t => t.length <= 280) }}', severity: 'error', on_fail: 'retry' }],
        }),
      }),
    ],
    edges: [
      edge('t1', 'n1'),
      edge('n1', 'n2'),
      edge('n2', 'n3'),
      edge('n3', 'n4'),
      edge('n3', 'n5'),
    ],
  },
}

// ---------------------------------------------------------------------------
// WebDevPack Templates
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// Registry
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Template — Knowledge Q&A Assistant (Phase 29 D-01, KB-LAUNCH-01)
// chat trigger → Knowledge Base → Enterprise Search specialist
// ---------------------------------------------------------------------------

const knowledgeQAAssistant: WorkflowTemplate = {
  id: 'knowledge-qa-assistant',
  name: 'Knowledge Q&A Assistant',
  description: 'Ask questions and get answers grounded in your uploaded documents.',
  triggerType: 'chat',
  pluginIds: ['knowledge-base', 'enterprise-search'],
  canvas: {
    nodes: [
      trigger('t1', 'chat', TX, Y),
      knowledgeBaseNode('kb1', S1, Y),
      specialist(
        's1',
        'enterprise-search',
        'Enterprise Search',
        '#f59e0b',
        'search',
        S1 + GAP,
        Y,
        {
          systemPrompt:
            "Answer the user’s question using only the provided knowledge context. Cite source chunks by their position in the context block. If the context does not cover the question, say so plainly rather than inventing facts.",
        },
      ),
    ],
    edges: [
      edge('t1', 'kb1'),
      edge('kb1', 's1'),
    ],
  },
}

// ---------------------------------------------------------------------------
// Template — Research with Memory (Phase 29 D-01, KB-LAUNCH-02)
// chat trigger → Firecrawl → Knowledge Base → Enterprise Search specialist
// Firecrawl output becomes the KB retrieval query (D-06: KB read-only, no auto-ingest)
// ---------------------------------------------------------------------------

const researchWithMemory: WorkflowTemplate = {
  id: 'research-with-memory',
  name: 'Research with Memory',
  description: 'Scrape a URL, then check what your knowledge base already knows about it.',
  triggerType: 'chat',
  pluginIds: ['firecrawl', 'knowledge-base', 'enterprise-search'],
  canvas: {
    nodes: [
      trigger('t1', 'chat', TX, Y),
      specialist('fc1', 'firecrawl', 'Firecrawl', '#FF6B35', 'flame', S1, Y, {
        systemPrompt: 'Scrape the provided URL and return the cleaned page content.',
      }),
      knowledgeBaseNode('kb1', S1 + GAP, Y),
      specialist(
        's1',
        'enterprise-search',
        'Enterprise Search',
        '#f59e0b',
        'search',
        S1 + GAP * 2,
        Y,
        {
          systemPrompt:
            'Synthesize a brief based on the scraped source and the prior knowledge context. Distinguish what came from the new source vs. what came from memory. Keep it under 200 words unless the user asks for more.',
        },
      ),
    ],
    edges: [
      edge('t1', 'fc1'),
      edge('fc1', 'kb1'),
      edge('kb1', 's1'),
    ],
  },
}

// ---------------------------------------------------------------------------
// Template — KB Q&A + Verify (Brief 005)
// chat trigger → Knowledge Base → draft answer → kb-verifier
// The verifier fans in BOTH the retrieved evidence (kb1 → v1) and the drafted
// answer (s1 → v1); edge-id-keyed fan-in (58aba60) delivers each distinctly.
// Closes the "KB only retrieves, never verifies the answer" gap.
// ---------------------------------------------------------------------------

const kbQAVerify: WorkflowTemplate = {
  id: 'kb-qa-verify',
  name: 'KB Q&A + Verify',
  description:
    'Answer from your knowledge base, then verify every claim against the retrieved evidence before it ships.',
  triggerType: 'chat',
  pluginIds: ['knowledge-base', 'enterprise-search', 'kb-verifier'],
  canvas: {
    nodes: [
      trigger('t1', 'chat', TX, Y),
      knowledgeBaseNode('kb1', S1, Y),
      specialist(
        's1',
        'enterprise-search',
        'Enterprise Search',
        '#f59e0b',
        'search',
        S1 + GAP,
        Y,
        {
          systemPrompt:
            "Answer the user's question using only the provided knowledge context. Cite source chunks by their position in the context block. If the context does not cover the question, say so plainly rather than inventing facts.",
        },
      ),
      specialist(
        'v1',
        'kb-verifier',
        'Knowledge Base Verifier',
        '#6366f1',
        'book-check',
        S1 + GAP * 2,
        Y,
        {
          logicConfig: logic('cot', {
            gates: [
              {
                name: 'evidence-grounded',
                check: 'Every claim in the final answer is backed by a retrieved passage, or explicitly flagged as unsupported',
                severity: 'error',
                on_fail: 'revise',
              },
            ],
          }),
        },
      ),
    ],
    edges: [
      edge('t1', 'kb1'),
      edge('kb1', 's1'),
      edge('s1', 'v1'),
      edge('kb1', 'v1'),
    ],
  },
}

// ---------------------------------------------------------------------------
// Template 23 — Adversarial Verification (code domain)
// Fan-out / fan-in: one worker proposes, three independent critics attack it
// from orthogonal angles (correctness, security, performance), one synthesizer
// merges the critiques into a single consolidated verdict. The synthesizer's
// three incoming edges fan in keyed by edge id (per 58aba60), so every critic's
// output reaches it distinctly instead of clobbering one another.
// ---------------------------------------------------------------------------

const adversarialVerification: WorkflowTemplate = {
  id: 'adversarial-verification',
  name: 'Adversarial Verification',
  description: 'One worker proposes an implementation; three independent critics attack it in parallel; a synthesizer merges them into one verdict.',
  triggerType: 'chat',
  pluginIds: ['feature-architect', 'code-review', 'security-auditor', 'performance-auditor', 'critique-synthesizer'],
  canvas: {
    nodes: [
      trigger('t1', 'chat', TX, 320, 'Describe the change to build'),
      specialist('n1', 'feature-architect', 'Feature Architect', '#3b82f6', 'rocket', S1, 320, {
        systemPrompt: 'Propose a concrete implementation for the requested change — produce the actual design and code, not a description of your approach.',
        logicConfig: logic('plan-execute', {
          outputs: [
            { name: 'proposal', type: 'string', required: true, description: 'The concrete implementation proposal under review' },
          ],
        }),
      }),
      specialist('c1', 'code-review', 'Code Review', '#22c55e', 'search-code', S1 + GAP, 120, {
        systemPrompt: 'Review the proposal for correctness, edge cases, and maintainability. Critique only — do not rewrite it.',
        logicConfig: logic('cot', {
          outputs: [{ name: 'findings', type: 'array', required: true, description: 'Correctness and maintainability findings' }],
        }),
      }),
      specialist('c2', 'security-auditor', 'Security Auditor', '#ef4444', 'shield-check', S1 + GAP, 320, {
        systemPrompt: 'Attack the proposal from a security angle — map issues to CWE where possible. Critique only.',
        logicConfig: logic('cot', {
          outputs: [{ name: 'findings', type: 'array', required: true, description: 'Security findings with CWE references' }],
        }),
      }),
      specialist('c3', 'performance-auditor', 'Performance Auditor', '#f97316', 'gauge', S1 + GAP, 520, {
        systemPrompt: 'Attack the proposal from a performance and scalability angle — hot paths, allocations, N+1s, complexity. Critique only.',
        logicConfig: logic('cot', {
          outputs: [{ name: 'findings', type: 'array', required: true, description: 'Performance and scalability findings' }],
        }),
      }),
      specialist('s1', 'critique-synthesizer', 'Critique Synthesizer', '#14b8a6', 'layers', S1 + GAP * 2, 320, {
        systemPrompt: 'Merge the three independent critiques into one consolidated, deduplicated, severity-ordered verdict with a final APPROVE / APPROVE WITH CHANGES / REJECT call.',
        logicConfig: logic('got', {
          outputs: [{ name: 'verdict', type: 'object', required: true, description: 'Consolidated verdict and prioritized fixes' }],
        }),
      }),
    ],
    edges: [
      edge('t1', 'n1'),
      edge('n1', 'c1'),
      edge('n1', 'c2'),
      edge('n1', 'c3'),
      edge('c1', 's1'),
      edge('c2', 's1'),
      edge('c3', 's1'),
    ],
  },
}

// ---------------------------------------------------------------------------
// Template 24 — Tournament Bracket (content domain)
// Acyclic single-elimination bracket. Four distinct creative plugins each
// produce an independent candidate from the same brief; two first-round judges
// each pick the better of their pair and pass the winner's text through
// verbatim; a final judge picks the champion. No conditional routing and no
// cycle: each judge's single outgoing edge carries the winner's content, so
// there is no branch to route. Candidates are four DIFFERENT plugins (not four
// copies of one) because per-node overrides are display-only at runtime —
// distinct plugin identities are what guarantee diverse candidates.
// ---------------------------------------------------------------------------

const tournamentBracket: WorkflowTemplate = {
  id: 'tournament-bracket',
  name: 'Tournament Bracket',
  description: 'Four creative specialists each draft a candidate; an acyclic bracket of judges advances the best one verbatim to a champion.',
  triggerType: 'chat',
  pluginIds: ['ad-copywriter', 'caption-writer', 'creative-director', 'brand-voice-keeper', 'tournament-judge'],
  canvas: {
    nodes: [
      trigger('t1', 'chat', TX, 440, 'Give the brief (e.g. a tagline for X)'),
      specialist('c1', 'ad-copywriter', 'Ad Copywriter', '#0ea5e9', 'megaphone', S1, 80, {
        systemPrompt: 'Write one bold, punchy candidate for the brief. Output only the final copy — no rationale, no preamble.',
      }),
      specialist('c2', 'caption-writer', 'Caption Writer', '#f59e0b', 'image', S1, 320, {
        systemPrompt: 'Write one tight, minimal candidate for the brief. Output only the final copy — no rationale, no preamble.',
      }),
      specialist('c3', 'creative-director', 'Creative Director', '#a855f7', 'paintbrush', S1, 560, {
        systemPrompt: 'Write one premium, aspirational candidate for the brief. Output only the final copy — no rationale, no preamble.',
      }),
      specialist('c4', 'brand-voice-keeper', 'Brand Voice Keeper', '#a855f7', 'shield-check', S1, 800, {
        systemPrompt: 'Write one warm, on-brand candidate for the brief. Output only the final copy — no rationale, no preamble.',
      }),
      specialist('ja', 'tournament-judge', 'Tournament Judge', '#eab308', 'scale', S1 + GAP, 200, {
        systemPrompt: 'Round 1, bracket A. Compare the two candidates and output the better one verbatim — no edits, no commentary.',
      }),
      specialist('jb', 'tournament-judge', 'Tournament Judge', '#eab308', 'scale', S1 + GAP, 680, {
        systemPrompt: 'Round 1, bracket B. Compare the two candidates and output the better one verbatim — no edits, no commentary.',
      }),
      specialist('jf', 'tournament-judge', 'Tournament Judge', '#eab308', 'scale', S1 + GAP * 2, 440, {
        systemPrompt: 'Final round. Compare the two bracket winners and output the champion verbatim — no edits, no commentary.',
      }),
    ],
    edges: [
      edge('t1', 'c1'),
      edge('t1', 'c2'),
      edge('t1', 'c3'),
      edge('t1', 'c4'),
      edge('c1', 'ja'),
      edge('c2', 'ja'),
      edge('c3', 'jb'),
      edge('c4', 'jb'),
      edge('ja', 'jf'),
      edge('jb', 'jf'),
    ],
  },
}

// ---------------------------------------------------------------------------
// Template 26 - Video Pre-production (content domain)
// Turns a narration script plus a brief (source facts, rules, visual
// direction) into a reviewed shot manifest a renderer can consume. The brief
// reaches every reviewer directly (trigger -> critic edges), so each critic
// judges the shot plan against the source, not against the designer's
// paraphrase of it. Critics and the synthesizer are joins, so they receive
// source-labeled input and can attribute each point. The manifest is a
// declared contract with a per-shot item schema, so a renderer can rely on
// its shape.
// ---------------------------------------------------------------------------

const SHOT_ITEM_SCHEMA = {
  type: 'object',
  properties: {
    id: { type: 'string', description: 'Stable shot id, e.g. s01' },
    section: { type: 'string', description: 'Script section the shot belongs to' },
    duration_seconds: { type: 'number' },
    narration: { type: 'string', description: 'The exact narration line(s) over this shot' },
    on_screen_text: { type: 'string', description: 'Text shown on screen, empty if none' },
    visual: { type: 'string', description: 'What the frame shows, and how it adds to the line rather than repeating it' },
    image_prompt: { type: 'string', description: 'Prompt for generating the source still' },
    motion: { type: 'string', description: 'Camera move, animation or transition' },
    claims: { type: 'array', items: { type: 'string' }, description: 'Factual claims made in this shot, each with its source reference' },
    needs_approval: { type: 'array', items: { type: 'string' }, description: 'Anything that needs a named person to approve before release' },
  },
  required: ['id', 'duration_seconds', 'narration', 'visual'],
}

const videoPreproduction: WorkflowTemplate = {
  id: 'video-preproduction',
  name: 'Video Pre-production',
  description: 'A script and brief become a shot list; a visual critic and a claims checker review it against the brief; a synthesizer emits a render-ready shot manifest.',
  triggerType: 'chat',
  pluginIds: ['script-writer', 'creative-director', 'fact-checker', 'critique-synthesizer'],
  canvas: {
    nodes: [
      trigger('t1', 'chat', TX, 320, 'Paste the script and the brief (source facts, rules, visual direction)'),
      specialist('n1', 'script-writer', 'Shot Designer', '#0ea5e9', 'clapperboard', S1, 320, {
        systemPrompt: 'Break the script into a shot list. Keep the narration verbatim. For each shot, choose a visual that adds meaning the words cannot carry alone, follow the brief\'s visual direction, and estimate duration from the narration length. List every factual claim the shot makes and anything that needs approval under the brief\'s rules.',
        logicConfig: logic('plan-execute', {
          outputs: [
            { name: 'shots', type: 'array', required: true, description: 'The proposed shot list', items: SHOT_ITEM_SCHEMA },
            { name: 'total_seconds', type: 'number', required: true, description: 'Sum of shot durations' },
          ],
        }),
      }),
      specialist('c1', 'creative-director', 'Visual Critic', '#a855f7', 'paintbrush', S1 + GAP, 140, {
        systemPrompt: 'Review the shot list against the brief\'s visual direction. Flag visuals that merely depict what the narration already says, breaks in visual consistency, pacing that does not fit the durations, and shots that cannot be produced from a still image plus motion. Critique only; cite shot ids.',
        logicConfig: logic('cot', {
          outputs: [{ name: 'findings', type: 'array', required: true, description: 'Visual findings, each citing a shot id and a fix' }],
        }),
      }),
      specialist('c2', 'fact-checker', 'Claims Checker', '#f59e0b', 'search-check', S1 + GAP, 500, {
        systemPrompt: 'Check every narration line and on-screen text against the source facts and rules in the brief. Flag claims the source does not support, figures stated without their scope, invented examples not marked as illustrative, adapted words from named contributors that need their approval, and links or references the brief says must be verified. Critique only; cite shot ids and the brief.',
        logicConfig: logic('cot', {
          outputs: [{ name: 'findings', type: 'array', required: true, description: 'Claims findings, each citing a shot id, the brief, and a fix' }],
        }),
      }),
      specialist('s1', 'critique-synthesizer', 'Manifest Synthesizer', '#14b8a6', 'layers', S1 + GAP * 2, 320, {
        systemPrompt: 'Apply the critics\' findings to the shot list and emit the final manifest. Keep the narration verbatim unless a claims finding requires a change, and say so in open_issues. Anything unresolved goes in open_issues; anything needing a person\'s sign-off goes in approvals_needed.',
        logicConfig: logic('got', {
          outputs: [
            { name: 'shots', type: 'array', required: true, description: 'The render-ready shot manifest', items: SHOT_ITEM_SCHEMA },
            { name: 'open_issues', type: 'array', required: true, description: 'Findings not resolved in the manifest' },
            { name: 'approvals_needed', type: 'array', required: true, description: 'Items that need a named person to approve before release' },
          ],
        }),
      }),
    ],
    edges: [
      edge('t1', 'n1'),
      edge('t1', 'c1'),
      edge('t1', 'c2'),
      edge('n1', 'c1'),
      edge('n1', 'c2'),
      edge('t1', 's1'),
      edge('n1', 's1'),
      edge('c1', 's1'),
      edge('c2', 's1'),
    ],
  },
}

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
  securityAuditPipeline,
  dataPipelineBuilder,
  mlModelReview,
  apiDesignAndShip,
  cloudInfraReview,
  seoContentMachine,
  personalBrandSite,
  seoRescue,
  componentLibraryGenerator,
  knowledgeQAAssistant,
  researchWithMemory,
  kbQAVerify,
  adversarialVerification,
  tournamentBracket,
  videoPreproduction,
]

/**
 * Phase 29 D-17.4 — feature-flag filter for templates registry.
 * NOTE: getEnabledTemplates() lives in `./server.ts` so this index module
 * stays client-safe (template-list.tsx imports WORKFLOW_TEMPLATES directly).
 * Server consumers must import { getEnabledTemplates } from '@/lib/templates/server'.
 */
